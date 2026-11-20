import re
from datetime import datetime, timezone
from io import BytesIO

# Tiny real image bytes (magic headers valid; minimal payloads)
PNG_1X1 = bytes(
    [
        0x89,
        0x50,
        0x4E,
        0x47,
        0x0D,
        0x0A,
        0x1A,
        0x0A,
        0x00,
        0x00,
        0x00,
        0x0D,
        0x49,
        0x48,
        0x44,
        0x52,
        0x00,
        0x00,
        0x00,
        0x01,
        0x00,
        0x00,
        0x00,
        0x01,
        0x08,
        0x02,
        0x00,
        0x00,
        0x00,
        0x90,
        0x77,
        0x53,
        0xDE,
        0x00,
        0x00,
        0x00,
        0x0C,
        0x49,
        0x44,
        0x41,
        0x54,
        0x08,
        0xD7,
        0x63,
        0xF8,
        0xCF,
        0xC0,
        0x00,
        0x00,
        0x03,
        0x01,
        0x01,
        0x00,
        0x18,
        0xDD,
        0x8D,
        0xB4,
        0x00,
        0x00,
        0x00,
        0x00,
        0x49,
        0x45,
        0x4E,
        0x44,
        0xAE,
        0x42,
        0x60,
        0x82,
    ]
)

# Minimal JPEG (SOI + APP0 + SOF0 + SOS + EOI)
JPEG_1X1 = bytes(
    [
        0xFF,
        0xD8,
        0xFF,
        0xE0,
        0x00,
        0x10,
        0x4A,
        0x46,
        0x49,
        0x46,
        0x00,
        0x01,
        0x01,
        0x00,
        0x00,
        0x01,
        0x00,
        0x01,
        0x00,
        0x00,
        0xFF,
        0xDB,
        0x00,
        0x43,
        0x00,
        *([0x08] * 64),
        0xFF,
        0xC0,
        0x00,
        0x0B,
        0x08,
        0x00,
        0x01,
        0x00,
        0x01,
        0x01,
        0x01,
        0x11,
        0x00,
        0xFF,
        0xC4,
        0x00,
        0x14,
        0x00,
        0x01,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x03,
        0xFF,
        0xC4,
        0x00,
        0x14,
        0x10,
        0x01,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0x00,
        0xFF,
        0xDA,
        0x00,
        0x08,
        0x01,
        0x01,
        0x00,
        0x00,
        0x3F,
        0x00,
        0x7F,
        0xFF,
        0xD9,
    ]
)

GIF89A_1X1 = (
    b"GIF89a"
    b"\x01\x00\x01\x00\x00\x00\x00"
    b"\x21\xf9\x04\x01\x00\x00\x00\x00"
    b"\x2c\x00\x00\x00\x00\x01\x00\x01\x00\x00"
    b"\x02\x02\x44\x01\x00"
    b";"
)

# RIFF....WEBP (VP8L 1x1 lossless)
WEBP_1X1 = (
    b"RIFF"
    b"\x1a\x00\x00\x00"
    b"WEBP"
    b"VP8L"
    b"\x0d\x00\x00\x00"
    b"\x2f\x00\x00\x00\x00\x07\x10\xfd\x8f\xfe\x07"
)

SVG_BYTES = b'<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>'

URL_RE = re.compile(r"^/files/(\d{4})/(\d{2})/([0-9a-f]{32})\.(png|jpg|gif|webp)$")


def _login(client, user):
    r = client.post("/api/auth/login", json={"username": user.username, "password": "secret123"})
    assert r.status_code == 204


def _upload(client, data: bytes, filename: str, content_type: str = "application/octet-stream"):
    return client.post(
        "/api/files",
        files={"file": (filename, BytesIO(data), content_type)},
    )


def test_upload_requires_auth(client):
    r = _upload(client, PNG_1X1, "a.png", "image/png")
    assert r.status_code == 401


def test_upload_png(client, user, settings):
    _login(client, user)
    r = _upload(client, PNG_1X1, "shot.png", "image/png")
    assert r.status_code == 200
    body = r.json()
    m = URL_RE.match(body["url"])
    assert m, body["url"]
    year, month, name, ext = m.groups()
    assert ext == "png"
    now = datetime.now(timezone.utc)
    assert year == f"{now.year:04d}"
    assert month == f"{now.month:02d}"
    path = settings.upload_dir / year / month / f"{name}.{ext}"
    assert path.is_file()
    assert path.read_bytes() == PNG_1X1


def test_upload_jpeg(client, user, settings):
    _login(client, user)
    r = _upload(client, JPEG_1X1, "photo.jpg", "image/jpeg")
    assert r.status_code == 200
    url = r.json()["url"]
    m = URL_RE.match(url)
    assert m and m.group(4) == "jpg"
    rel = url.removeprefix("/files/")
    assert (settings.upload_dir / rel).read_bytes() == JPEG_1X1


def test_upload_gif_and_webp(client, user):
    _login(client, user)
    gif = _upload(client, GIF89A_1X1, "a.gif", "image/gif")
    assert gif.status_code == 200
    assert gif.json()["url"].endswith(".gif")
    webp = _upload(client, WEBP_1X1, "a.webp", "image/webp")
    assert webp.status_code == 200
    assert webp.json()["url"].endswith(".webp")


def test_reject_svg(client, user):
    _login(client, user)
    r = _upload(client, SVG_BYTES, "evil.svg", "image/svg+xml")
    assert r.status_code == 400


def test_reject_non_image(client, user):
    _login(client, user)
    r = _upload(client, b"not an image", "x.bin", "application/octet-stream")
    assert r.status_code == 400


def test_reject_oversized_413(client, user):
    _login(client, user)
    # Valid PNG header + padding over 10MB
    big = PNG_1X1 + b"\x00" * (10 * 1024 * 1024)
    r = _upload(client, big, "big.png", "image/png")
    assert r.status_code == 413


def test_sniff_ignores_declared_type(client, user):
    """SVG renamed as .png must still be rejected by magic bytes."""
    _login(client, user)
    r = _upload(client, SVG_BYTES, "fake.png", "image/png")
    assert r.status_code == 400


def test_upload_then_get_same_bytes(client, user):
    _login(client, user)
    up = _upload(client, PNG_1X1, "shot.png", "image/png")
    assert up.status_code == 200
    url = up.json()["url"]
    assert URL_RE.match(url)
    got = client.get(url)
    assert got.status_code == 200
    assert got.content == PNG_1X1
