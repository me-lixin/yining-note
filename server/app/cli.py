import argparse
import sys

from app.db import SessionLocal
from app.models import User
from app.security import hash_password


def create_user(username: str, password: str, nickname: str = "") -> None:
    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.username == username).first()
        if existing is not None:
            print(f"User already exists: {username}", file=sys.stderr)
            sys.exit(1)
        user = User(
            username=username,
            password_hash=hash_password(password),
            nickname=nickname or username,
        )
        db.add(user)
        db.commit()
        print(f"Created user: {username}")
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(prog="yining")
    sub = parser.add_subparsers(dest="command", required=True)

    create = sub.add_parser("create-user", help="Create a user account")
    create.add_argument("username")
    create.add_argument("password")
    create.add_argument("--nickname", default="", help="Display nickname")

    args = parser.parse_args()
    if args.command == "create-user":
        create_user(args.username, args.password, args.nickname)
