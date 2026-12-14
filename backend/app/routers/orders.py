from __future__ import annotations

from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..models import Book, Order, Purchase, User
from ..ratelimit import order_limiter
from ..schemas import OrderCreate, OrderCreated
from ..services import razorpay_service

router = APIRouter(prefix="/api/orders", tags=["orders"])


def serialize_order(o: Order) -> dict:
    return {
        "id": o.id,
        "razorpay_order_id": o.razorpay_order_id,
        "status": o.status,
        "amount_inr": o.amount / 100,
        "currency": o.currency,
        "created_at": o.created_at,
        "paid_at": o.paid_at,
        "book": {
            "id": o.book.id, "slug": o.book.slug, "title": o.book.title,
            "cover_url": f"/media/{o.book.cover_path}" if o.book.cover_path else None,
        },
    }


@router.post("", response_model=OrderCreated, status_code=201)
def create_order(
    payload: OrderCreate, user: User = Depends(get_current_user),
    db: Session = Depends(get_db), _: None = Depends(order_limiter),
):
    book = db.get(Book, payload.book_id)
    if not book or not book.is_published or not book.pdf_path:
        raise HTTPException(404, "Book not found")
    if db.scalar(select(Purchase.id).where(Purchase.user_id == user.id, Purchase.book_id == book.id)):
        raise HTTPException(409, "You already own this eBook")

    # Amount always comes from OUR database, never from the client.
    receipt = f"sc_{uuid4().hex[:24]}"
    rz = razorpay_service.create_order(
        amount=book.price_paise, currency="INR", receipt=receipt,
        notes={"book_id": str(book.id), "user_id": str(user.id)},
    )
    order = Order(
        user_id=user.id, book_id=book.id, amount=book.price_paise, currency="INR",
        razorpay_order_id=rz["id"], receipt=receipt, status="created",
    )
    db.add(order)
    db.commit()
    return {
        "order_id": order.id, "razorpay_order_id": order.razorpay_order_id, "amount": order.amount,
        "currency": order.currency, "key_id": settings.razorpay_key_id, "book_title": book.title,
        "prefill_name": user.name, "prefill_email": user.email,
    }


@router.get("")
def my_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    orders = db.scalars(
        select(Order).where(Order.user_id == user.id).options(selectinload(Order.book))
        .order_by(Order.created_at.desc()).limit(100)
    ).all()
    return [serialize_order(o) for o in orders]


@router.get("/{order_id}")
def get_order(order_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    o = db.scalar(select(Order).where(Order.id == order_id, Order.user_id == user.id).options(selectinload(Order.book)))
    if not o:
        raise HTTPException(404, "Order not found")
    return serialize_order(o)
