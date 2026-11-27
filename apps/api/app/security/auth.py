"""Auth: argon2 password hashing + short-lived JWT; signed share links; rate limiting."""
from __future__ import annotations

import hashlib
import hmac
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import settings
from app.db import User, get_db

_ph = PasswordHasher()
_bearer = HTTPBearer(auto_error=False)


def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(pw: str, h: str) -> bool:
    try:
        return _ph.verify(h, pw)
    except VerifyMismatchError:
        return False


def make_token(user_id: int) -> str:
    exp = datetime.now(timezone.utc) + timedelta(minutes=settings().jwt_expire_minutes)
    return jwt.encode({"sub": str(user_id), "exp": exp}, settings().jwt_secret, algorithm="HS256")


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(_bearer), db: Session = Depends(get_db)) -> User:
    if cred is None:
        raise HTTPException(401, "Please sign in.")
    try:
        payload = jwt.decode(cred.credentials, settings().jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Your session has expired — please sign in again.") from None
    user = db.get(User, int(payload["sub"]))
    if user is None:
        raise HTTPException(401, "Account not found.")
    return user


def sign_share(share_id: str, expires_ts: int) -> str:
    msg = f"{share_id}.{expires_ts}".encode()
    return hmac.new(settings().share_secret.encode(), msg, hashlib.sha256).hexdigest()[:32]


def verify_share(share_id: str, expires_ts: int, sig: str) -> bool:
    return hmac.compare_digest(sign_share(share_id, expires_ts), sig) and expires_ts > int(time.time())


# Simple in-memory sliding-window rate limiter (per IP + route group).
_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(limit: int = 60, window_s: int = 60):
    def dep(request: Request) -> None:
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else "?").split(",")[0].strip()
        key = f"{ip}:{request.url.path.split('/')[2] if request.url.path.count('/') > 1 else ''}"
        q = _hits[key]
        nowt = time.time()
        while q and q[0] < nowt - window_s:
            q.popleft()
        if len(q) >= limit:
            raise HTTPException(429, "Too many requests — please wait a minute.")
        q.append(nowt)
    return dep
