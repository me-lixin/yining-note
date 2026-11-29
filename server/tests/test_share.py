def _login(client, username: str, password: str = "secret123"):
    r = client.post("/api/auth/login", json={"username": username, "password": password})
    assert r.status_code == 204


def _make_note(client, title="Shared", content="Hello share"):
    note = client.post("/api/notes", json={}).json()
    r = client.put(
        f"/api/notes/{note['id']}",
        json={"title": title, "content": content, "base_version": 1},
    )
    assert r.status_code == 200
    return r.json()


def test_share_enable_public_read_and_live_sync(client, user):
    _login(client, user.username)
    note = _make_note(client)

    st = client.get(f"/api/notes/{note['id']}/share").json()
    assert st["enabled"] is False
    assert st["url"] is None

    enabled = client.post(f"/api/notes/{note['id']}/share").json()
    assert enabled["enabled"] is True
    assert enabled["url"].startswith("/s/")
    token = enabled["url"].rsplit("/", 1)[-1]

    # Public without cookie
    client.cookies.clear()
    pub = client.get(f"/api/public/shares/{token}")
    assert pub.status_code == 200
    assert pub.json()["title"] == "Shared"
    assert pub.json()["content"] == "Hello share"

    # Live sync: update while shared
    _login(client, user.username)
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Shared", "content": "Updated body", "base_version": 2},
    )
    client.cookies.clear()
    assert client.get(f"/api/public/shares/{token}").json()["content"] == "Updated body"


def test_share_disable_and_reuse_token(client, user):
    _login(client, user.username)
    note = _make_note(client)
    first = client.post(f"/api/notes/{note['id']}/share").json()
    token = first["url"].rsplit("/", 1)[-1]

    disabled = client.delete(f"/api/notes/{note['id']}/share").json()
    assert disabled["enabled"] is False
    assert disabled["url"] == first["url"]

    client.cookies.clear()
    assert client.get(f"/api/public/shares/{token}").status_code == 404

    _login(client, user.username)
    again = client.post(f"/api/notes/{note['id']}/share").json()
    assert again["url"] == first["url"]
    client.cookies.clear()
    assert client.get(f"/api/public/shares/{token}").status_code == 200


def test_share_trash_blocks_public_restore_reopens(client, user):
    _login(client, user.username)
    note = _make_note(client)
    url = client.post(f"/api/notes/{note['id']}/share").json()["url"]
    token = url.rsplit("/", 1)[-1]

    assert client.delete(f"/api/notes/{note['id']}").status_code == 204
    client.cookies.clear()
    assert client.get(f"/api/public/shares/{token}").status_code == 404

    _login(client, user.username)
    assert client.post(f"/api/notes/{note['id']}/restore").status_code == 200
    client.cookies.clear()
    assert client.get(f"/api/public/shares/{token}").status_code == 200


def test_share_unknown_token_404(client):
    assert client.get("/api/public/shares/no-such-token").status_code == 404


def test_share_other_users_note_404(client, user, db_session):
    from app.security import hash_password
    from app.models import User

    bob = User(username="bobshare", password_hash=hash_password("secret123"), nickname="Bob")
    db_session.add(bob)
    db_session.commit()
    db_session.refresh(bob)

    _login(client, user.username)
    note = _make_note(client)

    client.post("/api/auth/logout")
    _login(client, bob.username)
    assert client.get(f"/api/notes/{note['id']}/share").status_code == 404
    assert client.post(f"/api/notes/{note['id']}/share").status_code == 404
