#!/usr/bin/env python3
"""One-shot migration: old MySQL note DB → new SQLite yining-note.

Requires: pymysql (install with `uv run --with pymysql python scripts/migrate_legacy.py ...`)

Example:
  cd /home/yining-note/server
  export DATABASE_URL=sqlite:////home/yining-note/data/app.db
  export UPLOAD_DIR=/home/yining-note/data/uploads
  export DATA_DIR=/home/yining-note/data
  uv run --with pymysql python ../scripts/migrate_legacy.py \\
    --mysql-host 127.0.0.1 --mysql-user root --mysql-password '***' \\
    --mysql-db note --legacy-username lixin --new-password '123456'
"""

from __future__ import annotations

import argparse
import re
import shutil
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Allow running from repo root or server checkout.
_SERVER = Path(__file__).resolve().parents[1] / "server"
if _SERVER.is_dir():
    sys.path.insert(0, str(_SERVER))

from app.db import SessionLocal, engine  # noqa: E402
from app.models import Base, Folder, Note, User  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.services.notes import make_excerpt  # noqa: E402

# Only rewrite root-relative /img/... (not https://.../img/... hosted elsewhere).
_IMG_RE = re.compile(r"(?<![A-Za-z0-9:/])(/img/)([A-Za-z0-9._\-]+)")


def _aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def main() -> None:
    try:
        import pymysql
    except ImportError:
        print("Need pymysql. Run with: uv run --with pymysql python scripts/migrate_legacy.py ...", file=sys.stderr)
        sys.exit(1)

    p = argparse.ArgumentParser(description="Migrate legacy MySQL notes into yining-note")
    p.add_argument("--mysql-host", default="127.0.0.1")
    p.add_argument("--mysql-port", type=int, default=3306)
    p.add_argument("--mysql-user", required=True)
    p.add_argument("--mysql-password", required=True)
    p.add_argument("--mysql-db", default="note")
    p.add_argument("--legacy-username", default="lixin", help="Old MySQL username to migrate")
    p.add_argument("--new-password", required=True, help="Password for the new account (hashes are incompatible)")
    p.add_argument("--img-dir", type=Path, default=Path("/home/java/note-service/img"))
    p.add_argument("--upload-dir", type=Path, default=None, help="Defaults to settings.upload_dir")
    args = p.parse_args()

    from app.config import get_settings

    settings = get_settings()
    upload_dir = args.upload_dir or settings.upload_dir
    legacy_upload = upload_dir / "legacy"
    legacy_upload.mkdir(parents=True, exist_ok=True)
    settings.data_dir.mkdir(parents=True, exist_ok=True)

    Base.metadata.create_all(bind=engine)

    conn = pymysql.connect(
        host=args.mysql_host,
        port=args.mysql_port,
        user=args.mysql_user,
        password=args.mysql_password,
        database=args.mysql_db,
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
    )

    missing_imgs: list[str] = []
    copied_imgs = 0

    with conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, username, nickname FROM user WHERE username=%s",
                (args.legacy_username,),
            )
            old_user = cur.fetchone()
            if not old_user:
                print(f"Legacy user not found: {args.legacy_username}", file=sys.stderr)
                sys.exit(1)
            old_uid = old_user["id"]

            cur.execute(
                "SELECT id, parent_id, level, name, create_time, update_time "
                "FROM note_category WHERE user_id=%s ORDER BY level ASC, id ASC",
                (old_uid,),
            )
            categories = list(cur.fetchall())

            cur.execute(
                "SELECT id, category_id, title, content, summary, version, create_time, update_time "
                "FROM note WHERE user_id=%s ORDER BY id ASC",
                (old_uid,),
            )
            notes = list(cur.fetchall())

    db = SessionLocal()
    try:
        if db.query(Note).count() > 0 or db.query(Folder).count() > 0:
            print("Target DB already has notes/folders. Refusing to migrate into non-empty tree.", file=sys.stderr)
            sys.exit(1)

        existing = db.query(User).filter(User.username == args.legacy_username).first()
        if existing:
            user = existing
            user.password_hash = hash_password(args.new_password)
            user.nickname = old_user.get("nickname") or args.legacy_username
        else:
            user = User(
                id=str(uuid.uuid4()),
                username=args.legacy_username,
                password_hash=hash_password(args.new_password),
                nickname=old_user.get("nickname") or args.legacy_username,
            )
            db.add(user)
            db.flush()

        cat_map: dict[int, str] = {}  # old category id → new folder id
        for cat in categories:
            old_parent = cat["parent_id"]
            parent_id = None if not old_parent or old_parent == 0 else cat_map.get(old_parent)
            if old_parent and old_parent != 0 and parent_id is None:
                print(f"Warning: category {cat['id']} parent {old_parent} missing; attaching to root")
            folder = Folder(
                id=str(uuid.uuid4()),
                user_id=user.id,
                parent_id=parent_id,
                name=cat["name"],
                created_at=_aware(cat["create_time"]) or datetime.now(timezone.utc),
                updated_at=_aware(cat["update_time"]) or datetime.now(timezone.utc),
            )
            db.add(folder)
            db.flush()
            cat_map[cat["id"]] = folder.id

        def rewrite_content(content: str) -> str:
            nonlocal copied_imgs

            def repl(m: re.Match[str]) -> str:
                nonlocal copied_imgs
                name = m.group(2)
                src = args.img_dir / name
                if not src.is_file():
                    missing_imgs.append(name)
                    return m.group(0)
                dest = legacy_upload / name
                if not dest.exists():
                    shutil.copy2(src, dest)
                    copied_imgs += 1
                return f"/files/legacy/{name}"

            return _IMG_RE.sub(repl, content or "")

        for n in notes:
            content = rewrite_content(n["content"] or "")
            folder_id = cat_map.get(n["category_id"]) if n["category_id"] else None
            note = Note(
                id=str(uuid.uuid4()),
                user_id=user.id,
                folder_id=folder_id,
                title=n["title"] or "",
                content=content,
                excerpt=(n.get("summary") or "")[:200] or make_excerpt(content),
                version=max(1, int(n["version"] or 1)),
                created_at=_aware(n["create_time"]) or datetime.now(timezone.utc),
                updated_at=_aware(n["update_time"]) or datetime.now(timezone.utc),
                deleted_at=None,
            )
            db.add(note)

        db.commit()
    finally:
        db.close()

    print("Migration OK")
    print(f"  user: {args.legacy_username}")
    print(f"  folders: {len(categories)}")
    print(f"  notes: {len(notes)}")
    print(f"  images copied: {copied_imgs}")
    print(f"  images missing: {len(missing_imgs)}")
    if missing_imgs:
        for name in missing_imgs[:30]:
            print(f"    missing: {name}")
        if len(missing_imgs) > 30:
            print(f"    ... and {len(missing_imgs) - 30} more")


if __name__ == "__main__":
    main()
