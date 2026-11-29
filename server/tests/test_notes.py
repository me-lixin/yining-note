from datetime import datetime, timezone

from app.models import Folder, Note, User
from app.security import hash_password
from app.services.notes import make_excerpt


def _login(client, username: str, password: str = "secret123"):
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 204


def _make_user(db_session, username: str, nickname: str | None = None) -> User:
    u = User(
        username=username,
        password_hash=hash_password("secret123"),
        nickname=nickname or username.title(),
    )
    db_session.add(u)
    db_session.commit()
    db_session.refresh(u)
    return u


# --- make_excerpt unit tests ---


def test_make_excerpt_strips_fenced_code_and_markers():
    md = "# Hello **world**\n\n```python\nprint(1)\n```\n\nMore _text_ and `code`."
    excerpt = make_excerpt(md)
    assert "print" not in excerpt
    assert "#" not in excerpt
    assert "**" not in excerpt
    assert "_" not in excerpt
    assert "`" not in excerpt
    assert "Hello" in excerpt
    assert "world" in excerpt
    assert "More" in excerpt
    assert "text" in excerpt


def test_make_excerpt_limits_to_120_non_whitespace():
    body = ("word " * 80).strip()  # many non-whitespace chars
    excerpt = make_excerpt(body)
    non_ws = [c for c in excerpt if not c.isspace()]
    assert len(non_ws) == 120


def test_make_excerpt_strips_link_markup():
    assert "link" in make_excerpt("See [link](https://example.com) here")
    assert "https://" not in make_excerpt("See [link](https://example.com) here")
    assert "[" not in make_excerpt("See [link](https://example.com) here")


def test_make_excerpt_caps_at_200_chars_for_sparse_text():
    # 120 single letters separated by spaces → ~239 chars before cap
    sparse = " ".join(["x"] * 120)
    uncapped_len = len(sparse)  # 239
    assert uncapped_len > 200
    excerpt = make_excerpt(sparse)
    assert len(excerpt) <= 200
    assert len([c for c in excerpt if not c.isspace()]) <= 120


# --- API auth ---


def test_list_notes_requires_auth(client):
    assert client.get("/api/notes").status_code == 401


def test_create_empty_note(client, user):
    _login(client, user.username)
    r = client.post("/api/notes", json={})
    assert r.status_code == 201
    body = r.json()
    assert body["title"] == ""
    assert body["content"] == ""
    assert body["version"] == 1
    assert body["folder_id"] is None
    assert body["excerpt"] == ""
    assert "id" in body
    assert "created_at" in body
    assert "updated_at" in body


def test_create_note_in_folder(client, user):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "Work"}).json()
    r = client.post("/api/notes", json={"folder_id": folder["id"]})
    assert r.status_code == 201
    assert r.json()["folder_id"] == folder["id"]


def test_create_note_invalid_folder_404(client, user):
    _login(client, user.username)
    r = client.post("/api/notes", json={"folder_id": "missing"})
    assert r.status_code == 404
    assert r.json()["code"] == "not_found"


def test_get_note(client, user):
    _login(client, user.username)
    created = client.post("/api/notes", json={}).json()
    r = client.get(f"/api/notes/{created['id']}")
    assert r.status_code == 200
    assert r.json()["id"] == created["id"]
    assert "content" in r.json()


def test_list_notes_excludes_content_and_deleted(client, user, db_session):
    _login(client, user.username)
    alive = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{alive['id']}",
        json={"title": "Alive", "content": "full body text", "base_version": 1},
    )

    soft = Note(
        user_id=user.id,
        title="Gone",
        content="x",
        deleted_at=datetime.now(timezone.utc),
    )
    db_session.add(soft)
    db_session.commit()

    r = client.get("/api/notes?folder=all")
    assert r.status_code == 200
    items = r.json()
    assert len(items) == 1
    assert items[0]["id"] == alive["id"]
    assert "content" not in items[0]
    assert items[0]["title"] == "Alive"
    assert "excerpt" in items[0]


def test_list_notes_folder_filters(client, user):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "F"}).json()
    in_folder = client.post("/api/notes", json={"folder_id": folder["id"]}).json()
    unfiled = client.post("/api/notes", json={}).json()

    all_ids = {n["id"] for n in client.get("/api/notes?folder=all").json()}
    assert in_folder["id"] in all_ids
    assert unfiled["id"] in all_ids

    folder_ids = {n["id"] for n in client.get(f"/api/notes?folder={folder['id']}").json()}
    assert folder_ids == {in_folder["id"]}

    unfiled_ids = {n["id"] for n in client.get("/api/notes?folder=unfiled").json()}
    assert unfiled_ids == {unfiled["id"]}


def test_list_notes_pagination(client, user, db_session):
    _login(client, user.username)
    for i in range(105):
        db_session.add(Note(user_id=user.id, title=f"n{i}", content=""))
    db_session.commit()

    page0 = client.get("/api/notes?folder=all&offset=0").json()
    page1 = client.get("/api/notes?folder=all&offset=100").json()
    assert len(page0) == 100
    assert len(page1) == 5


def test_put_saves_and_bumps_version(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    r = client.put(
        f"/api/notes/{note['id']}",
        json={"title": "T", "content": "# Hello **world**", "base_version": 1},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["version"] == 2
    assert body["title"] == "T"
    assert body["content"] == "# Hello **world**"
    assert "Hello" in body["excerpt"]
    assert "**" not in body["excerpt"]


def test_put_version_conflict_409(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Server", "content": "server body", "base_version": 1},
    )
    r = client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Stale", "content": "stale", "base_version": 1},
    )
    assert r.status_code == 409
    body = r.json()
    assert body["code"] == "version_conflict"
    assert "message" in body
    assert body["note"]["version"] == 2
    assert body["note"]["title"] == "Server"
    assert body["note"]["content"] == "server body"


def test_put_deleted_note_409(client, user, db_session):
    _login(client, user.username)
    note = Note(
        user_id=user.id,
        title="Soft",
        content="c",
        version=3,
        deleted_at=datetime.now(timezone.utc),
    )
    db_session.add(note)
    db_session.commit()
    db_session.refresh(note)

    r = client.put(
        f"/api/notes/{note.id}",
        json={"title": "X", "content": "y", "base_version": 3},
    )
    assert r.status_code == 409
    body = r.json()
    assert body["code"] == "version_conflict"
    assert body["note"]["id"] == note.id
    assert body["note"]["version"] == 3


def test_put_content_too_large_413(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    huge = "x" * (5 * 1024 * 1024 + 1)
    r = client.put(
        f"/api/notes/{note['id']}",
        json={"title": "T", "content": huge, "base_version": 1},
    )
    assert r.status_code == 413
    assert r.json()["code"] == "payload_too_large"


def test_patch_move_does_not_bump_updated_at(client, user, db_session):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "Dest"}).json()
    note = client.post("/api/notes", json={}).json()
    note_id = note["id"]

    fixed = datetime(2020, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
    row = db_session.get(Note, note_id)
    row.updated_at = fixed
    db_session.commit()

    r = client.patch(f"/api/notes/{note_id}", json={"folder_id": folder["id"]})
    assert r.status_code == 200
    body = r.json()
    assert body["folder_id"] == folder["id"]

    db_session.refresh(row)
    got = row.updated_at
    if got.tzinfo is None:
        got = got.replace(tzinfo=timezone.utc)
    assert got == fixed


def test_patch_move_to_unfiled(client, user):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "F"}).json()
    note = client.post("/api/notes", json={"folder_id": folder["id"]}).json()
    r = client.patch(f"/api/notes/{note['id']}", json={"folder_id": None})
    assert r.status_code == 200
    assert r.json()["folder_id"] is None


def test_patch_invalid_folder_404(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    r = client.patch(f"/api/notes/{note['id']}", json={"folder_id": "missing"})
    assert r.status_code == 404


def test_delete_soft_to_trash(client, user, db_session):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Keep", "content": "body", "base_version": 1},
    )
    r = client.delete(f"/api/notes/{note['id']}")
    assert r.status_code == 204
    db_note = db_session.get(Note, note["id"])
    assert db_note is not None
    assert db_note.deleted_at is not None
    assert client.get(f"/api/notes/{note['id']}").status_code == 404


def test_delete_empty_note_goes_to_trash(client, user, db_session):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    r = client.delete(f"/api/notes/{note['id']}")
    assert r.status_code == 204
    db_note = db_session.get(Note, note["id"])
    assert db_note is not None
    assert db_note.deleted_at is not None
    trash = client.get("/api/trash").json()
    assert any(item["id"] == note["id"] for item in trash)


def test_other_user_note_is_404(client, user, db_session):
    note = Note(user_id=user.id, title="Alice", content="secret", version=1)
    db_session.add(note)
    db_session.commit()
    db_session.refresh(note)

    _make_user(db_session, "bob")
    _login(client, "bob")

    assert client.get(f"/api/notes/{note.id}").status_code == 404
    assert (
        client.put(
            f"/api/notes/{note.id}",
            json={"title": "H", "content": "x", "base_version": 1},
        ).status_code
        == 404
    )
    assert client.patch(f"/api/notes/{note.id}", json={"folder_id": None}).status_code == 404
    assert client.delete(f"/api/notes/{note.id}").status_code == 404
    assert all(n["id"] != note.id for n in client.get("/api/notes?folder=all").json())
