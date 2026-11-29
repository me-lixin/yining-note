def _login(client, username: str, password: str = "secret123"):
    assert client.post("/api/auth/login", json={"username": username, "password": password}).status_code == 204


def test_save_creates_version_snapshot(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "v1", "content": "first", "base_version": 1},
    )
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "v2", "content": "second", "base_version": 2},
    )

    versions = client.get(f"/api/notes/{note['id']}/versions").json()
    assert len(versions) >= 1
    # After second save, previous title should appear in history
    assert any(v["title"] == "v1" for v in versions)
    detail = client.get(f"/api/notes/{note['id']}/versions/{versions[0]['id']}").json()
    assert "content" in detail


def test_get_and_restore_version(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "A", "content": "alpha", "base_version": 1},
    )
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "B", "content": "beta", "base_version": 2},
    )
    versions = client.get(f"/api/notes/{note['id']}/versions").json()
    vid = next(v["id"] for v in versions if v["title"] == "A")

    detail = client.get(f"/api/notes/{note['id']}/versions/{vid}").json()
    assert detail["content"] == "alpha"

    restored = client.post(f"/api/notes/{note['id']}/versions/{vid}/restore").json()
    assert restored["title"] == "A"
    assert restored["content"] == "alpha"
    assert restored["version"] == 4  # create=1, put→2, put→3, restore→4


def test_versions_404_other_user(client, user, db_session):
    from app.models import User
    from app.security import hash_password

    other = User(username="eve", password_hash=hash_password("secret123"), nickname="Eve")
    db_session.add(other)
    db_session.commit()

    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "x", "content": "y", "base_version": 1},
    )
    client.post("/api/auth/logout")
    _login(client, "eve")
    assert client.get(f"/api/notes/{note['id']}/versions").status_code == 404
