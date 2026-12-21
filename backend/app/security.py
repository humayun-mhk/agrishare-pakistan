import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from .config import settings
from .repository import get_repository

bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310_000)
    return f"pbkdf2_sha256${salt.hex()}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, salt, expected = encoded.split("$", 2)
        if scheme != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 310_000).hex()
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def make_token(user: dict, token_type="access", days=None) -> str:
    now = datetime.now(timezone.utc)
    expiry = now + (timedelta(days=days) if days else timedelta(minutes=settings.access_token_minutes))
    return jwt.encode({"sub": user["id"], "role": user["role"], "ver": int(user.get("tokenVersion", 0)), "type": token_type, "iat": now, "exp": expiry, "jti": secrets.token_urlsafe(18)}, settings.jwt_secret, algorithm="HS256")


def decode_token(token: str, expected_type="access") -> dict:
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        if payload.get("type") != expected_type:
            raise ValueError("Wrong token type")
        return payload
    except (jwt.PyJWTError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc


async def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    payload = decode_token(credentials.credentials)
    user = get_repository().get("users", payload["sub"])
    if not user or user.get("disabled") or int(payload.get("ver", 0)) != int(user.get("tokenVersion", 0)):
        raise HTTPException(status_code=401, detail="Account unavailable")
    return user


async def optional_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict | None:
    """Return the signed-in user, or None for anonymous visitors.

    An invalid or expired token is ignored here so public pages keep working
    for a visitor whose stored session has gone stale; endpoints that require
    authentication still use current_user and reject such tokens.
    """
    if credentials is None:
        return None
    try:
        return await current_user(credentials)
    except HTTPException:
        return None


def require_role(*roles):
    async def dependency(user=Depends(current_user)):
        if user.get("role") not in roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user
    return dependency


def public_user(user: dict) -> dict:
    return {key: value for key, value in user.items() if key not in {"passwordHash", "refreshTokenHash", "tokenVersion", "disabled"}}
