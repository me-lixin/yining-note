def _login(client, username: str, password: str = "secret123"):
    assert client.post("/api/auth/login", json={"username": username, "password": password}).status_code == 204


def test_search_title_and_content(client, user):
    _login(client, user.username)
    a = client.post("/api/notes", json={}).json()
    b = client.post("/api/notes", json={}).json()
    client.put(f"/api/notes/{a['id']}", json={"title": "RocketMQ", "content": "retry", "base_version": 1})
    client.put(f"/api/notes/{b['id']}", json={"title": "Other", "content": "rocketmq broker", "base_version": 1})

    r = client.get("/api/search", params={"q": "rocket"})
    assert r.status_code == 200
    ids = {n["id"] for n in r.json()}
    assert a["id"] in ids
    assert b["id"] in ids


def test_search_excludes_trash(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Gone", "content": "secretword", "base_version": 1},
    )
    client.delete(f"/api/notes/{note['id']}")
    r = client.get("/api/search", params={"q": "secretword"})
    assert r.json() == []


def test_search_empty_q(client, user):
    _login(client, user.username)
    assert client.get("/api/search", params={"q": "  "}).json() == []
