from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..deps import require_admin
from ..models import Book, Category, ContactMessage, DownloadLog, Order, Payment, Purchase, User
from ..schemas import (
    BookCreate, BookOut, BookUpdate, CategoryIn, CategoryOut, CategoryUpdate, UserActiveUpdate,
)
from ..serializers import serialize_book, serialize_category, to_paise
from ..storage import delete_private, delete_public, save_image, save_pdf, slugify
from .categories import category_rows

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])
MAX_PREVIEWS = 6


def _unique_slug(db: Session, model, base: str, exclude_id: int | None = None) -> str:
    slug, n = base, 2
    while True:
        stmt = select(model.id).where(model.slug == slug)
        if exclude_id:
            stmt = stmt.where(model.id != exclude_id)
        if not db.scalar(stmt):
            return slug
        slug, n = f"{base}-{n}", n + 1


def _book(db: Session, book_id: int) -> Book:
    book = db.scalar(select(Book).where(Book.id == book_id).options(selectinload(Book.category)))
    if not book:
        raise HTTPException(404, "Book not found")
    return book


# ---------------------------------------------------------------- categories
@router.get("/categories", response_model=list[CategoryOut])
def admin_categories(db: Session = Depends(get_db)):
    return category_rows(db, published_only=False)


@router.post("/categories", response_model=CategoryOut, status_code=201)
def create_category(payload: CategoryIn, db: Session = Depends(get_db)):
    name = payload.name.strip()
    if db.scalar(select(Category.id).where(func.lower(Category.name) == name.lower())):
        raise HTTPException(409, "Category already exists")
    cat = Category(name=name, slug=_unique_slug(db, Category, slugify(name)), description=payload.description)
    db.add(cat)
    db.commit()
    return serialize_category(cat)


@router.patch("/categories/{category_id}", response_model=CategoryOut)
def update_category(category_id: int, payload: CategoryUpdate, db: Session = Depends(get_db)):
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(404, "Category not found")
    data = payload.model_dump(exclude_unset=True)
    if data.get("name"):
        name = data["name"].strip()
        dup = db.scalar(select(Category.id).where(func.lower(Category.name) == name.lower(), Category.id != cat.id))
        if dup:
            raise HTTPException(409, "Category already exists")
        cat.name = name
    if "description" in data:
        cat.description = data["description"]
    db.commit()
    count = db.scalar(select(func.count(Book.id)).where(Book.category_id == cat.id)) or 0
    return serialize_category(cat, count)


@router.delete("/categories/{category_id}", status_code=204)
def delete_category(category_id: int, db: Session = Depends(get_db)):
    cat = db.get(Category, category_id)
    if not cat:
        raise HTTPException(404, "Category not found")
    if db.scalar(select(func.count(Book.id)).where(Book.category_id == cat.id)):
        raise HTTPException(409, "Move or delete this category's books first")
    db.delete(cat)
    db.commit()


# --------------------------------------------------------------------- books
@router.get("/books", response_model=list[BookOut], response_model_exclude_none=True)
def admin_books(q: str | None = Query(None, max_length=100), db: Session = Depends(get_db)):
    stmt = select(Book).options(selectinload(Book.category)).order_by(Book.created_at.desc())
    if q:
        stmt = stmt.where(Book.title.ilike(f"%{q}%"))
    return [serialize_book(b, admin=True) for b in db.scalars(stmt)]


@router.get("/books/{book_id}", response_model=BookOut, response_model_exclude_none=True)
def admin_book(book_id: int, db: Session = Depends(get_db)):
    return serialize_book(_book(db, book_id), admin=True)


@router.post("/books", response_model=BookOut, status_code=201, response_model_exclude_none=True)
def create_book(payload: BookCreate, db: Session = Depends(get_db)):
    if not db.get(Category, payload.category_id):
        raise HTTPException(400, "Category does not exist")
    book = Book(
        title=payload.title.strip(), slug=_unique_slug(db, Book, slugify(payload.title)),
        author=payload.author.strip(), description=payload.description.strip(),
        category_id=payload.category_id, price_paise=to_paise(payload.price_inr), pages=payload.pages,
        language=payload.language, level=payload.level, published_on=payload.published_on,
        is_featured=payload.is_featured, is_published=False, preview_paths=[],
    )
    db.add(book)
    db.commit()
    return serialize_book(_book(db, book.id), admin=True)


@router.patch("/books/{book_id}", response_model=BookOut, response_model_exclude_none=True)
def update_book(book_id: int, payload: BookUpdate, db: Session = Depends(get_db)):
    book = _book(db, book_id)
    data = payload.model_dump(exclude_unset=True)
    if data.get("category_id") is not None and not db.get(Category, data["category_id"]):
        raise HTTPException(400, "Category does not exist")
    if data.get("is_published") and not book.pdf_path:
        raise HTTPException(400, "Upload the PDF before publishing")
    if "price_inr" in data and data["price_inr"] is not None:
        book.price_paise = to_paise(data.pop("price_inr"))
    data.pop("price_inr", None)
    for key, value in data.items():
        if value is None and key not in ("published_on",):
            continue
        setattr(book, key, value.strip() if isinstance(value, str) else value)
    db.commit()
    return serialize_book(_book(db, book_id), admin=True)


@router.delete("/books/{book_id}", status_code=204)
def delete_book(book_id: int, db: Session = Depends(get_db)):
    book = _book(db, book_id)
    if db.scalar(select(func.count(Purchase.id)).where(Purchase.book_id == book.id)) or db.scalar(
        select(func.count(Order.id)).where(Order.book_id == book.id)
    ):
        raise HTTPException(409, "This book has orders/purchases. Unpublish it instead of deleting.")
    paths = (book.pdf_path, book.cover_path, list(book.preview_paths or []))
    db.delete(book)
    db.commit()
    delete_private(paths[0])
    delete_public(paths[1])
    for p in paths[2]:
        delete_public(p)


@router.post("/books/{book_id}/pdf", response_model=BookOut, response_model_exclude_none=True)
def upload_pdf(book_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    book = _book(db, book_id)
    new, old = save_pdf(file), book.pdf_path
    book.pdf_path = new
    db.commit()
    delete_private(old)
    return serialize_book(book, admin=True)


@router.post("/books/{book_id}/cover", response_model=BookOut, response_model_exclude_none=True)
def upload_cover(book_id: int, file: UploadFile = File(...), db: Session = Depends(get_db)):
    book = _book(db, book_id)
    new, old = save_image(file, "covers"), book.cover_path
    book.cover_path = new
    db.commit()
    delete_public(old)
    return serialize_book(book, admin=True)


@router.post("/books/{book_id}/previews", response_model=BookOut, response_model_exclude_none=True)
def upload_previews(book_id: int, files: list[UploadFile] = File(...), db: Session = Depends(get_db)):
    book = _book(db, book_id)
    current = list(book.preview_paths or [])
    if len(current) + len(files) > MAX_PREVIEWS:
        raise HTTPException(400, f"A book can have at most {MAX_PREVIEWS} preview images")
    saved = []
    try:
        for f in files:
            saved.append(save_image(f, "previews"))
    except Exception:
        for p in saved:
            delete_public(p)
        raise
    book.preview_paths = current + saved
    db.commit()
    return serialize_book(book, admin=True)


@router.delete("/books/{book_id}/previews/{index}", response_model=BookOut, response_model_exclude_none=True)
def delete_preview(book_id: int, index: int, db: Session = Depends(get_db)):
    book = _book(db, book_id)
    current = list(book.preview_paths or [])
    if not 0 <= index < len(current):
        raise HTTPException(404, "Preview not found")
    removed = current.pop(index)
    book.preview_paths = current
    db.commit()
    delete_public(removed)
    return serialize_book(book, admin=True)


# --------------------------------------------------------------------- users
@router.get("/users")
def admin_users(
    q: str | None = Query(None, max_length=100), page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=100), db: Session = Depends(get_db),
):
    stmt = select(User)
    if q:
        stmt = stmt.where(User.email.ilike(f"%{q}%") | User.name.ilike(f"%{q}%"))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    users = db.scalars(stmt.order_by(User.created_at.desc()).offset((page - 1) * page_size).limit(page_size)).all()
    counts = dict(db.execute(
        select(Purchase.user_id, func.count(Purchase.id)).where(Purchase.user_id.in_([u.id for u in users])).group_by(Purchase.user_id)
    ).all()) if users else {}
    return {
        "total": total, "page": page, "page_size": page_size,
        "items": [
            {"id": u.id, "name": u.name, "email": u.email, "role": u.role, "is_active": u.is_active,
             "created_at": u.created_at, "purchases": counts.get(u.id, 0)} for u in users
        ],
    }


@router.patch("/users/{user_id}")
def set_user_active(user_id: int, payload: UserActiveUpdate, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    if user.id == admin.id:
        raise HTTPException(400, "You cannot deactivate your own account")
    user.is_active = payload.is_active
    user.token_version += 1
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


# -------------------------------------------------------------------- orders
@router.get("/orders")
def admin_orders(
    status: str | None = Query(None, pattern="^(created|paid|failed|cancelled)$"),
    page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), db: Session = Depends(get_db),
):
    stmt = select(Order)
    if status:
        stmt = stmt.where(Order.status == status)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    orders = db.scalars(
        stmt.options(selectinload(Order.user), selectinload(Order.book), selectinload(Order.payments))
        .order_by(Order.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    ).all()
    return {
        "total": total, "page": page, "page_size": page_size,
        "items": [
            {
                "id": o.id, "razorpay_order_id": o.razorpay_order_id, "status": o.status,
                "amount_inr": o.amount / 100, "currency": o.currency, "created_at": o.created_at, "paid_at": o.paid_at,
                "user": {"id": o.user.id, "name": o.user.name, "email": o.user.email},
                "book": {"id": o.book.id, "title": o.book.title},
                "payments": [
                    {"razorpay_payment_id": p.razorpay_payment_id, "status": p.status, "method": p.method,
                     "error": p.error_description} for p in o.payments
                ],
            } for o in orders
        ],
    }


# --------------------------------------------------------------------- stats
@router.get("/stats")
def stats(db: Session = Depends(get_db)):
    paid = Order.status == "paid"
    revenue = db.scalar(select(func.coalesce(func.sum(Order.amount), 0)).where(paid)) or 0
    by_status = dict(db.execute(select(Order.status, func.count(Order.id)).group_by(Order.status)).all())
    since = datetime.now(timezone.utc) - timedelta(days=30)
    day = func.date(Order.paid_at)
    daily = db.execute(
        select(day, func.sum(Order.amount), func.count(Order.id)).where(paid, Order.paid_at >= since)
        .group_by(day).order_by(day)
    ).all()
    top = db.execute(
        select(Book.id, Book.title, func.count(Purchase.id).label("n")).join(Purchase, Purchase.book_id == Book.id)
        .group_by(Book.id).order_by(func.count(Purchase.id).desc()).limit(5)
    ).all()
    return {
        "revenue_inr": revenue / 100,
        "users": db.scalar(select(func.count(User.id))) or 0,
        "books": db.scalar(select(func.count(Book.id))) or 0,
        "published_books": db.scalar(select(func.count(Book.id)).where(Book.is_published.is_(True))) or 0,
        "orders": {s: by_status.get(s, 0) for s in ("created", "paid", "failed", "cancelled")},
        "downloads": db.scalar(select(func.count(DownloadLog.id))) or 0,
        "unread_messages": db.scalar(select(func.count(ContactMessage.id)).where(ContactMessage.is_read.is_(False))) or 0,
        "revenue_last_30_days": [{"date": str(d), "revenue_inr": (r or 0) / 100, "orders": n} for d, r, n in daily],
        "top_books": [{"id": i, "title": t, "sales": n} for i, t, n in top],
    }


# ------------------------------------------------------------------ messages
@router.get("/messages")
def messages(db: Session = Depends(get_db)):
    rows = db.scalars(select(ContactMessage).order_by(ContactMessage.created_at.desc()).limit(200)).all()
    return [{"id": m.id, "name": m.name, "email": m.email, "subject": m.subject, "message": m.message,
             "is_read": m.is_read, "created_at": m.created_at} for m in rows]


@router.post("/messages/{message_id}/read", status_code=204)
def mark_read(message_id: int, db: Session = Depends(get_db)):
    m = db.get(ContactMessage, message_id)
    if not m:
        raise HTTPException(404, "Message not found")
    m.is_read = True
    db.commit()
