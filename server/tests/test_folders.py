from datetime import datetime, timezone

from app.models import Folder, Note, User
from app.security import hash_password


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


def test_list_folders_requires_auth(client):
    assert client.get("/api/folders").status_code == 401


def test_create_and_list_folders(client, user):
    _login(client, user.username)
    r = client.post("/api/folders", json={"name": "Work"})
    assert r.status_code == 201
    body = r.json()
    assert body["name"] == "Work"
    assert body["parent_id"] is None
    assert body["note_count"] == 0
    assert "id" in body
    assert "created_at" in body
    assert "updated_at" in body

    listed = client.get("/api/folders")
    assert listed.status_code == 200
    items = listed.json()
    assert len(items) == 1
    assert items[0]["id"] == body["id"]
    assert items[0]["note_count"] == 0


def test_create_with_parent(client, user):
    _login(client, user.username)
    parent = client.post("/api/folders", json={"name": "Parent"}).json()
    child = client.post("/api/folders", json={"name": "Child", "parent_id": parent["id"]})
    assert child.status_code == 201
    assert child.json()["parent_id"] == parent["id"]


def test_note_count_excludes_deleted(client, user, db_session):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "Inbox"}).json()

    db_session.add(
        Note(user_id=user.id, folder_id=folder["id"], title="alive", content="x")
    )
    db_session.add(
        Note(
            user_id=user.id,
            folder_id=folder["id"],
            title="gone",
            content="y",
            deleted_at=datetime.now(timezone.utc),
        )
    )
    db_session.commit()

    items = client.get("/api/folders").json()
    assert len(items) == 1
    assert items[0]["note_count"] == 1


def test_duplicate_name_same_parent_409(client, user):
    _login(client, user.username)
    assert client.post("/api/folders", json={"name": "Dup"}).status_code == 201
    r = client.post("/api/folders", json={"name": "Dup"})
    assert r.status_code == 409
    assert r.json()["code"]


def test_duplicate_name_under_same_non_null_parent_409(client, user):
    _login(client, user.username)
    parent = client.post("/api/folders", json={"name": "P"}).json()
    assert (
        client.post("/api/folders", json={"name": "C", "parent_id": parent["id"]}).status_code
        == 201
    )
    r = client.post("/api/folders", json={"name": "C", "parent_id": parent["id"]})
    assert r.status_code == 409


def test_invalid_parent_404(client, user):
    _login(client, user.username)
    r = client.post("/api/folders", json={"name": "X", "parent_id": "missing-id"})
    assert r.status_code == 404


def test_patch_rename_and_move(client, user):
    _login(client, user.username)
    a = client.post("/api/folders", json={"name": "A"}).json()
    b = client.post("/api/folders", json={"name": "B"}).json()
    r = client.patch(f"/api/folders/{a['id']}", json={"name": "A2", "parent_id": b["id"]})
    assert r.status_code == 200
    assert r.json()["name"] == "A2"
    assert r.json()["parent_id"] == b["id"]


def test_patch_duplicate_name_409(client, user):
    _login(client, user.username)
    client.post("/api/folders", json={"name": "One"})
    other = client.post("/api/folders", json={"name": "Two"}).json()
    r = client.patch(f"/api/folders/{other['id']}", json={"name": "One"})
    assert r.status_code == 409


def test_patch_cycle_409(client, user):
    _login(client, user.username)
    root = client.post("/api/folders", json={"name": "Root"}).json()
    child = client.post("/api/folders", json={"name": "Child", "parent_id": root["id"]}).json()
    r = client.patch(f"/api/folders/{root['id']}", json={"parent_id": child["id"]})
    assert r.status_code == 409


def test_delete_empty_204(client, user):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "Temp"}).json()
    r = client.delete(f"/api/folders/{folder['id']}")
    assert r.status_code == 204
    assert client.get("/api/folders").json() == []


def test_delete_with_child_folder_409(client, user):
    _login(client, user.username)
    parent = client.post("/api/folders", json={"name": "P"}).json()
    client.post("/api/folders", json={"name": "C", "parent_id": parent["id"]})
    r = client.delete(f"/api/folders/{parent['id']}")
    assert r.status_code == 409


def test_delete_with_note_409(client, user, db_session):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "HasNote"}).json()
    db_session.add(Note(user_id=user.id, folder_id=folder["id"], title="n", content="c"))
    db_session.commit()
    r = client.delete(f"/api/folders/{folder['id']}")
    assert r.status_code == 409


def test_delete_allows_when_only_soft_deleted_notes(client, user, db_session):
    _login(client, user.username)
    folder = client.post("/api/folders", json={"name": "Soft"}).json()
    db_session.add(
        Note(
            user_id=user.id,
            folder_id=folder["id"],
            title="gone",
            content="c",
            deleted_at=datetime.now(timezone.utc),
        )
    )
    db_session.commit()
    r = client.delete(f"/api/folders/{folder['id']}")
    assert r.status_code == 204


def test_other_user_folder_is_404(client, user, db_session):
    bob = _make_user(db_session, "bob")
    folder = Folder(user_id=user.id, name="AliceOnly")
    db_session.add(folder)
    db_session.commit()
    db_session.refresh(folder)

    _login(client, bob.username)
    assert client.get("/api/folders").json() == []
    assert client.patch(f"/api/folders/{folder.id}", json={"name": "Hacked"}).status_code == 404
    assert client.delete(f"/api/folders/{folder.id}").status_code == 404
    assert (
        client.post("/api/folders", json={"name": "X", "parent_id": folder.id}).status_code == 404
    )


def test_list_only_current_user(client, user, db_session):
    bob = _make_user(db_session, "bob2")
    db_session.add(Folder(user_id=user.id, name="A"))
    db_session.add(Folder(user_id=bob.id, name="B"))
    db_session.commit()

    _login(client, user.username)
    names = {f["name"] for f in client.get("/api/folders").json()}
    assert names == {"A"}
