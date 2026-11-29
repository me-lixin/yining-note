import io
import zipfile


def _login(client, username: str, password: str = "secret123"):
    assert client.post("/api/auth/login", json={"username": username, "password": password}).status_code == 204


def test_export_zip(client, user):
    _login(client, user.username)
    note = client.post("/api/notes", json={}).json()
    client.put(
        f"/api/notes/{note['id']}",
        json={"title": "Hello", "content": "# Hi\n\nbody", "base_version": 1},
    )
    r = client.get("/api/export")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/zip")
    zf = zipfile.ZipFile(io.BytesIO(r.content))
    names = zf.namelist()
    assert any(n.endswith(".md") for n in names)
    text = zf.read(names[0]).decode("utf-8")
    assert "body" in text
