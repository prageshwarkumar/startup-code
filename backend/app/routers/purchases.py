from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_current_user
from ..models import Book, Purchase, User
from ..serializers import serialize_book

router = APIRouter(prefix="/api/purchases", tags=["purchases"])


@router.get("/library")
def my_library(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Purchase).where(Purchase.user_id == user.id)
        .options(selectinload(Purchase.book).selectinload(Book.category))
        .order_by(Purchase.created_at.desc())
    ).all()
    return [{"book": serialize_book(p.book, owned=True), "purchased_at": p.created_at} for p in rows]
