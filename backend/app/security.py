import hashlib
import hmac
import secrets
import threading
import time
from dataclasses import dataclass

from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError

PASSWORD_HASHER = PasswordHash.recommended()


def validate_password(password: str) -> str:
    if not password.strip():
        raise ValueError("Password must not be blank")
    if len(password) < 15:
        raise ValueError("Password must be at least 15 characters")
    if len(password) > 128:
        raise ValueError("Password must not exceed 128 characters")
    return password


def hash_password(password: str) -> str:
    return PASSWORD_HASHER.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return PASSWORD_HASHER.verify(password, password_hash)
    except (UnknownHashError, ValueError):
        return False


def generate_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def constant_time_equal(left: str, right: str) -> bool:
    return hmac.compare_digest(left, right)


class RateLimitExceeded(Exception):
    pass


@dataclass
class _AttemptWindow:
    count: int
    reset_at: float


class LoginRateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._attempts: dict[tuple[str, str], _AttemptWindow] = {}
        self._lock = threading.Lock()

    def check_and_record(self, email: str, client_ip: str) -> None:
        now = time.monotonic()
        key = (email, client_ip)
        with self._lock:
            window = self._attempts.get(key)
            if window is None or now >= window.reset_at:
                self._attempts[key] = _AttemptWindow(
                    count=1,
                    reset_at=now + self.window_seconds,
                )
                return
            if window.count >= self.max_attempts:
                raise RateLimitExceeded
            window.count += 1

    def reset(self, email: str, client_ip: str) -> None:
        with self._lock:
            self._attempts.pop((email, client_ip), None)

    def clear(self) -> None:
        with self._lock:
            self._attempts.clear()
