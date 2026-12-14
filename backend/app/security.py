from __future__ import annotations

from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from .config import settings

_DUMMY_HASH = bcrypt.hashpw(b"timing-equaliser", bcrypt.gensalt()).decode()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


def burn_password_check(password: str) -> None:
    """Spend the same time as a real check when the email is unknown (timing safety)."""
    verify_password(password, _DUMMY_HASH)


def _encode(claims: dict, ttl: timedelta, typ: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {**claims, "typ": typ, "iat": now, "exp": now + ttl},
        settings.secret_key,
        algorithm=settings.jwt_algorithm,
    )


def create_access_token(user) -> str:
    return _encode(
        {"sub": str(user.id), "tv": user.token_version},
        timedelta(minutes=settings.access_token_minutes),
        "access",
    )


def create_download_token(user_id: int, book_id: int) -> str:
    return _encode(
        {"sub": str(user_id), "bid": book_id},
        timedelta(seconds=settings.download_link_ttl_seconds),
        "download",
    )


def decode_token(token: str, typ: str) -> dict:
    payload = jwt.decode(
        token, settings.secret_key, algorithms=[settings.jwt_algorithm],
        options={"require": ["exp", "sub"]},
    )
    if payload.get("typ") != typ:
        raise jwt.InvalidTokenError("wrong token type")
    return payload
