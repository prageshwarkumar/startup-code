from __future__ import annotations

import jwt
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Book, DownloadLog, Purchase, User
from ..ratelimit import client_ip, download_limiter
from ..security import create_download_token, decode_token
from ..storage import private_file

router = APIRouter(prefix="/api/downloads", tags=["downloads"])


def _owns(db: Session, user_id: int, book_id: int) -> bool:
    return bool(db.scalar(select(Purchase.id).where(Purchase.user_id == user_id, Purchase.book_id == book_id)))


@router.post("/{book_id}/link")
def create_link(
    book_id: int, user: User = Depends(get_current_user),
    db: Session = Depends(get_db), _: None = Depends(download_limiter),
):
    """Purchase check happens here AND again when the file is fetched."""
    if not _owns(db, user.id, book_id):
        raise HTTPException(403, "You have not purchased this eBook")
    token = create_download_token(user.id, book_id)
    return {"url": f"/api/downloads/file?token={token}", "expires_in": settings.download_link_ttl_seconds}


@router.get("/file")
def download_file(request: Request, token: str = Query(..., max_length=2000), db: Session = Depends(get_db)):
    try:
        payload = decode_token(token, "download")
        user_id, book_id = int(payload["sub"]), int(payload["bid"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(401, "Download link is invalid or has expired")
    user = db.get(User, user_id)
    if not user or not user.is_active or not _owns(db, user_id, book_id):
        raise HTTPException(403, "You have not purchased this eBook")
    book = db.get(Book, book_id)
    if not book or not book.pdf_path:
        raise HTTPException(404, "File not available")
    path = private_file(book.pdf_path)
    if not path.is_file():
        raise HTTPException(404, "File not available")
    db.add(DownloadLog(
        user_id=user_id, book_id=book_id, ip_address=client_ip(request),
        user_agent=(request.headers.get("user-agent") or "")[:300] or None,
    ))
    db.commit()
    return FileResponse(
        path, media_type="application/pdf", filename=f"{book.slug}.pdf",
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )
