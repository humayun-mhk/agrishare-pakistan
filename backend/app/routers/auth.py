import hashlib
import secrets
from datetime import datetime, timezone
from uuid import uuid4
from fastapi import APIRouter, Depends, HTTPException, Response, Cookie
from ..config import settings
from ..dependencies import repo
from ..schemas import RegisterIn, LoginIn, ProfilePatch, PasswordChange
from ..security import current_user, hash_password, verify_password, make_token, decode_token, public_user
from ..repository import DuplicateRecord

router = APIRouter(prefix="/auth", tags=["Authentication"])

def _tokens(user):
    access = make_token(user)
    refresh = make_token(user, "refresh", settings.refresh_token_days)
    repo().put("users", user["id"], {**user, "refreshTokenHash": hashlib.sha256(refresh.encode()).hexdigest()})
    return access, refresh

@router.post("/register", status_code=201)
def register(body: RegisterIn, response: Response):
    database = repo(); email = str(body.email).lower()
    reservation_key = "email#" + email
    try: database.put("users", reservation_key, {"id": reservation_key, "emailKey": email}, if_absent=True)
    except DuplicateRecord as exc: raise HTTPException(409, "An account with this email already exists") from exc
    user = {"id": "usr_" + uuid4().hex, **body.model_dump(exclude={"password"}), "email": email, "passwordHash": hash_password(body.password), "createdAt": datetime.now(timezone.utc).isoformat(), "updatedAt": datetime.now(timezone.utc).isoformat()}
    try: database.put("users", user["id"], user, if_absent=True)
    except Exception:
        database.delete("users", reservation_key)
        raise
    access, refresh = _tokens(user)
    response.set_cookie("agrishare_refresh", refresh, httponly=True, secure=settings.app_env == "production", samesite="lax", max_age=settings.refresh_token_days * 86400, path="/api/v1/auth")
    return {"user": public_user(user), "accessToken": access}

@router.post("/login")
def login(body: LoginIn, response: Response):
    email = str(body.email).lower()
    user = next((u for u in repo().list("users") if u.get("email") == email), None)
    if not user or not verify_password(body.password, user.get("passwordHash", "")):
        raise HTTPException(401, "Email or password is incorrect")
    access, refresh = _tokens(user)
    response.set_cookie("agrishare_refresh", refresh, httponly=True, secure=settings.app_env == "production", samesite="lax", max_age=settings.refresh_token_days * 86400, path="/api/v1/auth")
    return {"user": public_user(user), "accessToken": access}

@router.post("/refresh")
def refresh(response: Response, agrishare_refresh: str | None = Cookie(default=None)):
    if not agrishare_refresh: raise HTTPException(401, "Refresh session expired")
    payload = decode_token(agrishare_refresh, "refresh")
    user = repo().get("users", payload["sub"])
    digest = hashlib.sha256(agrishare_refresh.encode()).hexdigest()
    if not user or not secrets.compare_digest(digest, user.get("refreshTokenHash", "")):
        raise HTTPException(401, "Refresh session expired")
    access, new_refresh = _tokens(user)
    response.set_cookie("agrishare_refresh", new_refresh, httponly=True, secure=settings.app_env == "production", samesite="lax", max_age=settings.refresh_token_days * 86400, path="/api/v1/auth")
    return {"accessToken": access}

@router.post("/logout", status_code=204)
def logout(response: Response, agrishare_refresh: str | None = Cookie(default=None)):
    if agrishare_refresh:
        try:
            payload = decode_token(agrishare_refresh, "refresh"); latest = repo().get("users", payload["sub"])
            if latest and secrets.compare_digest(hashlib.sha256(agrishare_refresh.encode()).hexdigest(), latest.get("refreshTokenHash", "")):
                latest.pop("refreshTokenHash", None); latest["tokenVersion"] = int(latest.get("tokenVersion", 0)) + 1; repo().put("users", latest["id"], latest)
        except HTTPException: pass
    response.delete_cookie("agrishare_refresh", path="/api/v1/auth")

@router.get("/session")
def session(user=Depends(current_user)): return {"user": public_user(user)}

@router.get("/me")
def me(user=Depends(current_user)): return {"user": public_user(user)}

@router.patch("/me")
def update_profile(body: ProfilePatch, user=Depends(current_user)):
    updated = {**user, **body.model_dump(), "updatedAt": datetime.now(timezone.utc).isoformat()}
    repo().put("users", user["id"], updated)
    return {"user": public_user(updated)}

@router.post("/password")
def change_password(body: PasswordChange, response: Response, user=Depends(current_user)):
    if not verify_password(body.currentPassword, user.get("passwordHash", "")): raise HTTPException(400, "Current password is incorrect")
    user["passwordHash"] = hash_password(body.newPassword); user["tokenVersion"] = int(user.get("tokenVersion", 0)) + 1
    repo().put("users", user["id"], user)
    access, refresh = _tokens(user)
    response.set_cookie("agrishare_refresh", refresh, httponly=True, secure=settings.app_env == "production", samesite="lax", max_age=settings.refresh_token_days * 86400, path="/api/v1/auth")
    return {"message": "Password changed. Other sessions must sign in again.", "accessToken": access}
