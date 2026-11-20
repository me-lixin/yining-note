import hashlib
import secrets
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

_ph = PasswordHasher()

# username -> (failure_count, locked_until | None)
_login_attempts: dict[str, tuple[int, datetime | None]] = {}

LOCKOUT_THRESHOLD = 5
LOCKOUT_MINUTES = 15


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _ph.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def is_locked(username: str) -> bool:
    entry = _login_attempts.get(username)
    if not entry:
        return False
    _, locked_until = entry
    if locked_until is None:
        return False
    if datetime.now(timezone.utc) >= locked_until:
        _login_attempts.pop(username, None)
        return False
    return True


def record_login_failure(username: str) -> None:
    now = datetime.now(timezone.utc)
    failures, locked_until = _login_attempts.get(username, (0, None))
    if locked_until and now < locked_until:
        return
    failures += 1
    if failures >= LOCKOUT_THRESHOLD:
        _login_attempts[username] = (failures, now + timedelta(minutes=LOCKOUT_MINUTES))
    else:
        _login_attempts[username] = (failures, None)


def clear_login_failures(username: str) -> None:
    _login_attempts.pop(username, None)
