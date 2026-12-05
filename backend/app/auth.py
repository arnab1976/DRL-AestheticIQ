"""Optional API-key gate for report persistence endpoints (Phase D).

Set AESTHETICIQ_API_KEY in the environment to require X-API-Key on /reports/*.
When unset, all routes remain open (POC default).
"""
from __future__ import annotations
import os

from fastapi import Header, HTTPException, Request

API_KEY = (os.getenv("AESTHETICIQ_API_KEY") or "").strip()


def auth_required() -> bool:
    return bool(API_KEY)


async def require_api_key(
    request: Request,
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
):
    if not API_KEY:
        return True
    # Allow CORS preflight
    if request.method == "OPTIONS":
        return True
    provided = (x_api_key or "").strip()
    if provided != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing X-API-Key")
    return True
