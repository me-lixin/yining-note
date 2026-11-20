def test_login_and_me(client, user):
    r = client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    assert r.status_code == 204
    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["username"] == user.username


def test_login_wrong_password(client, user):
    r = client.post("/api/auth/login", json={"username": user.username, "password": "nope"})
    assert r.status_code == 401


def test_me_requires_auth(client):
    assert client.get("/api/auth/me").status_code == 401


def test_lockout_after_five_failures(client, user):
    for _ in range(5):
        client.post("/api/auth/login", json={"username": user.username, "password": "nope"})
    r = client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    assert r.status_code == 429


def test_logout(client, user):
    client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    r = client.post("/api/auth/logout")
    assert r.status_code == 204
    assert client.get("/api/auth/me").status_code == 401


def test_logout_clears_secure_cookie(client, user, settings):
    settings.cookie_secure = True
    client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    r = client.post("/api/auth/logout")
    assert r.status_code == 204
    set_cookie = "; ".join(r.headers.get_list("set-cookie"))
    assert "yn_session=" in set_cookie
    assert "Secure" in set_cookie
    assert "HttpOnly" in set_cookie
    assert "SameSite=lax" in set_cookie or "SameSite=Lax" in set_cookie


def test_me_accepts_bearer(client, user):
    r = client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    assert r.status_code == 204
    token = r.cookies.get("yn_session")
    assert token
    # Clear cookie jar and use Bearer only
    client.cookies.clear()
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["username"] == user.username
