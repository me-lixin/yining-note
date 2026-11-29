from datetime import datetime, timedelta, timezone

from app.models import Note


def _login(client, username: str, password: str = "secret123"):
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 204


def test_delete_moves_to_trash(client, user, db_session):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Keep", "content": "body", "base_version": 1},
    )
    r = client.delete(f"/api/notes/{note['id']}")
    assert r.status_code == 204

    assert client.get(f"/api/notes/{note['id']}").status_code == 404
    assert client.get("/api/notes").json() == []

    trash = client.get("/api/trash").json()
    assert len(trash) == 1
    assert trash[0]["id"] == note["id"]
    assert trash[0]["title"] == "Keep"
    assert trash[0]["deleted_at"] is not None

    db_note = db_session.get(Note, note["id"])
    assert db_note is not None
    assert db_note.deleted_at is not None


def test_empty_note_delete_goes_to_trash(client, user, db_session):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    assert client.delete(f"/api/notes/{note['id']}").status_code == 204
    db_note = db_session.get(Note, note["id"])
    assert db_note is not None
    assert db_note.deleted_at is not None
    trash = client.get("/api/trash").json()
    assert len(trash) == 1
    assert trash[0]["id"] == note["id"]


def test_restore_from_trash(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "A", "content": "b", "base_version": 1},
    )
    client.delete(f"/api/notes/{note['id']}")
    r = client.post(f"/api/notes/{note['id']}/restore")
    assert r.status_code == 200
    body = r.json()
    assert body["id"] == note["id"]
    assert body["title"] == "A"
    assert client.get("/api/trash").json() == []
    assert client.get(f"/api/notes/{note['id']}").status_code == 200


def test_purge_and_empty_trash(client, user, db_session):
    _login(client, user.username)
    n1 = client.post("/api/notes", json={}).json()
    n2 = client.post("/api/notes", json={}).json()
    for n in (n1, n2):
        client.put(
            f"/api/notes/{n['id']}",
            json={"title": n["id"][:4], "content": "x", "base_version": 1},
        )
        client.delete(f"/api/notes/{n['id']}")

    assert client.delete(f"/api/trash/{n1['id']}").status_code == 204
    assert db_session.get(Note, n1["id"]) is None
    assert len(client.get("/api/trash").json()) == 1

    assert client.delete("/api/trash").status_code == 204
    assert client.get("/api/trash").json() == []
    assert db_session.get(Note, n2["id"]) is None


def test_trash_isolation(client, user, db_session):
    from app.security import hash_password
    from app.models import User

    other = User(username="bob", password_hash=hash_password("secret123"), nickname="Bob")
    db_session.add(other)
    db_session.commit()

    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "priv", "content": "x", "base_version": 1},
    )
    client.delete(f"/api/notes/{note['id']}")

    client.post("/api/auth/logout")
    _login(client, "bob")
    assert client.get("/api/trash").json() == []
    assert client.post(f"/api/notes/{note['id']}/restore").status_code == 404
    assert client.delete(f"/api/trash/{note['id']}").status_code == 404


def test_cleanup_expired_trash(client, user, db_session):
    from app.services.cleanup import purge_expired_trash

    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "old", "content": "x", "base_version": 1},
    )
    client.delete(f"/api/notes/{note['id']}")
    db_note = db_session.get(Note, note["id"])
    assert db_note is not None
    db_note.deleted_at = datetime.now(timezone.utc) - timedelta(days=31)
    db_session.commit()

    n = purge_expired_trash(db_session, older_than_days=30)
    assert n == 1
    assert db_session.get(Note, note["id"]) is None
