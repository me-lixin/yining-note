import asyncio

from app.services.events import EventHub, publish_note


def test_hub_publish_subscribe():
    hub = EventHub()
    q = hub.subscribe("u1")
    hub.publish("u1", {"type": "tree"})
    assert q.get_nowait()["type"] == "tree"
    hub.unsubscribe("u1", q)


def test_publish_note_helper():
    from app.services import events as ev

    q = ev.hub.subscribe("user-x")
    publish_note("user-x", "nid", 3, "cid")
    msg = q.get_nowait()
    assert msg == {"type": "note", "note_id": "nid", "version": 3, "client_id": "cid"}
    ev.hub.unsubscribe("user-x", q)


def test_events_requires_auth(client):
    assert client.get("/api/events").status_code == 401


def test_events_ready(client, user):
    assert (
        client.post("/api/auth/login", json={"username": user.username, "password": "secret123"}).status_code
        == 204
    )

    async def read_first():
        # Use httpx via TestClient stream carefully: only read ready event
        with client.stream("GET", "/api/events") as resp:
            assert resp.status_code == 200
            assert "text/event-stream" in resp.headers["content-type"]
            lines = []
            for line in resp.iter_lines():
                lines.append(line)
                if line.startswith("data:"):
                    break
            assert any(l.startswith("event: ready") or l.startswith("data:") for l in lines)

    asyncio.get_event_loop().run_until_complete(read_first()) if False else None
    with client.stream("GET", "/api/events") as resp:
        assert resp.status_code == 200
        got_ready = False
        for line in resp.iter_lines():
            if line.startswith("event: ready") or line == "data: {}":
                got_ready = True
                break
        assert got_ready
