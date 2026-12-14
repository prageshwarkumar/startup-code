"""Single place where an order becomes 'paid' and a Purchase is created.
Used by BOTH the signature-verify endpoint and the webhook; idempotent."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import Order, Payment, Purchase, utcnow


class FulfillmentError(Exception):
    pass


def fulfill_order(
    db: Session, order_id: int, *, payment_id: str, signature: str | None = None,
    method: str | None = None, amount: int | None = None,
) -> tuple[Order, bool]:
    """Returns (order, newly_fulfilled)."""
    # Row lock on Postgres serialises verify-vs-webhook races (no-op on SQLite).
    order = db.execute(select(Order).where(Order.id == order_id).with_for_update()).scalar_one()
    if order.status == "paid":
        return order, False
    if amount is not None and amount != order.amount:
        raise FulfillmentError("Paid amount does not match the order amount")

    payment = db.scalar(select(Payment).where(Payment.razorpay_payment_id == payment_id))
    if payment and payment.order_id != order.id:
        raise FulfillmentError("Payment id belongs to a different order")
    if payment is None:
        payment = Payment(order_id=order.id, razorpay_payment_id=payment_id)
        db.add(payment)
    payment.status = "captured"
    payment.razorpay_signature = signature or payment.razorpay_signature
    payment.method = method or payment.method
    payment.amount = order.amount
    payment.error_description = None

    order.status = "paid"
    order.paid_at = utcnow()

    already_owned = db.scalar(
        select(Purchase.id).where(Purchase.user_id == order.user_id, Purchase.book_id == order.book_id)
    )
    if not already_owned:
        db.add(Purchase(user_id=order.user_id, book_id=order.book_id, order_id=order.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        order = db.get(Order, order_id)
        if order and order.status == "paid":
            return order, False
        raise
    return order, True
