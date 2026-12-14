from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import and_, func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Book, Category
from ..schemas import CategoryOut
from ..serializers import serialize_category

router = APIRouter(prefix="/api/categories", tags=["categories"])


def category_rows(db: Session, published_only: bool) -> list[dict]:
    cond = Book.category_id == Category.id
    if published_only:
        cond = and_(cond, Book.is_published.is_(True))
    rows = db.execute(
        select(Category, func.count(Book.id)).outerjoin(Book, cond).group_by(Category.id).order_by(Category.name)
    ).all()
    return [serialize_category(c, n) for c, n in rows]


@router.get("", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return category_rows(db, published_only=True)
