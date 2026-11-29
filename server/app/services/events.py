import asyncio
from collections import defaultdict
from typing import Any


class EventHub:
    def __init__(self) -> None:
        self._subs: dict[str, set[asyncio.Queue[dict[str, Any]]]] = defaultdict(set)

    def subscribe(self, user_id: str) -> asyncio.Queue[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        self._subs[user_id].add(q)
        return q

    def unsubscribe(self, user_id: str, q: asyncio.Queue[dict[str, Any]]) -> None:
        subs = self._subs.get(user_id)
        if not subs:
            return
        subs.discard(q)
        if not subs:
            self._subs.pop(user_id, None)

    def publish(self, user_id: str, event: dict[str, Any]) -> None:
        for q in list(self._subs.get(user_id, ())):
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                pass


hub = EventHub()


def publish_note(user_id: str, note_id: str, version: int, client_id: str | None) -> None:
    hub.publish(
        user_id,
        {"type": "note", "note_id": note_id, "version": version, "client_id": client_id},
    )


def publish_tree(user_id: str, client_id: str | None) -> None:
    hub.publish(user_id, {"type": "tree", "client_id": client_id})
