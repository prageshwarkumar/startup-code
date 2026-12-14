from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import get_optional_user
from ..models import Book, Category, Purchase, User
from ..schemas import BookList, BookOut
from ..serializers import serialize_book

router = APIRouter(prefix="/api/books", tags=["books"])


def _like(q: str) -> str:
    return "%" + q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


def _owned_ids(db: Session, user: User | None) -> set[int]:
    if not user:
        return set()
    return set(db.scalars(select(Purchase.book_id).where(Purchase.user_id == user.id)))


@router.get("", response_model=BookList, response_model_exclude_none=True)
def list_books(
    q: str | None = Query(None, max_length=100, description="Search title / author"),
    category: str | None = Query(None, description="Category slug"),
    featured: bool | None = None,
    sort: Literal["newest", "price_asc", "price_desc"] = "newest",
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=48),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    stmt = select(Book).where(Book.is_published.is_(True))
    if q and q.strip():
        pat = _like(q.strip())
        stmt = stmt.where(or_(Book.title.ilike(pat, escape="\\"), Book.author.ilike(pat, escape="\\")))
    if category:
        stmt = stmt.join(Category, Category.id == Book.category_id).where(Category.slug == category)
    if featured is not None:
        stmt = stmt.where(Book.is_featured.is_(featured))

    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery())) or 0
    order = {
        "newest": (Book.created_at.desc(), Book.id.desc()),
        "price_asc": (Book.price_paise.asc(), Book.id.desc()),
        "price_desc": (Book.price_paise.desc(), Book.id.desc()),
    }[sort]
    books = db.scalars(
        stmt.options(selectinload(Book.category)).order_by(*order).offset((page - 1) * page_size).limit(page_size)
    ).all()
    owned = _owned_ids(db, user) if user else None
    return {
        "items": [serialize_book(b, owned=(b.id in owned) if owned is not None else None) for b in books],
        "total": total, "page": page, "page_size": page_size,
    }


@router.get("/{slug}", response_model=BookOut, response_model_exclude_none=True)
def get_book(slug: str, db: Session = Depends(get_db), user: User | None = Depends(get_optional_user)):
    book = db.scalar(
        select(Book).where(Book.slug == slug, Book.is_published.is_(True)).options(selectinload(Book.category))
    )
    if not book:
        raise HTTPException(404, "Book not found")
    owned = (book.id in _owned_ids(db, user)) if user else None
    return serialize_book(book, owned=owned)
