from __future__ import annotations

import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from ..database import get_db
from ..deps import get_current_user
from ..models import Order, Payment, User
from ..schemas import FailedIn, VerifyIn
from ..services import razorpay_service
from ..services.fulfillment import FulfillmentError, fulfill_order

log = logging.getLogger("startup_code.payments")
router = APIRouter(tags=["payments"])


@router.post("/api/payments/verify")
def verify_payment(payload: VerifyIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Called by the frontend after Razorpay checkout. The frontend's 'success' is NOT trusted:
    access is granted only if the HMAC signature is valid for an order that belongs to this user."""
    order = db.scalar(select(Order).where(Order.razorpay_order_id == payload.razorpay_order_id, Order.user_id == user.id))
    if not order:
        raise HTTPException(404, "Order not found")
    if not razorpay_service.verify_payment_signature(
        payload.razorpay_order_id, payload.razorpay_payment_id, payload.razorpay_signature
    ):
        log.warning("Invalid payment signature for order %s (user %s)", order.id, user.id)
        raise HTTPException(400, "Payment verification failed")
    try:
        order, _ = fulfill_order(
            db, order.id, payment_id=payload.razorpay_payment_id, signature=payload.razorpay_signature
        )
    except FulfillmentError as e:
        raise HTTPException(400, str(e))
    return {"status": order.status, "order_id": order.id, "book_id": order.book_id}


@router.post("/api/payments/failed")
def payment_failed(payload: FailedIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Records a failed/cancelled checkout. Can only move an UNPAID order; never grants anything."""
    order = db.scalar(select(Order).where(Order.razorpay_order_id == payload.razorpay_order_id, Order.user_id == user.id))
    if not order:
        raise HTTPException(404, "Order not found")
    if order.status == "created":
        order.status = "cancelled" if payload.cancelled else "failed"
        db.commit()
    return {"status": order.status}


def _process_webhook(db: Session, event: dict) -> str:
    etype = event.get("event", "")
    entities = (event.get("payload") or {})
    pay = (entities.get("payment") or {}).get("entity") or {}
    ord_ = (entities.get("order") or {}).get("entity") or {}
    rzp_order_id = pay.get("order_id") or ord_.get("id")
    if not rzp_order_id:
        return "ignored"
    order = db.scalar(select(Order).where(Order.razorpay_order_id == rzp_order_id))
    if not order:
        log.warning("Webhook for unknown order %s", rzp_order_id)
        return "unknown_order"

    if etype in ("payment.captured", "order.paid"):
        if not pay.get("id"):
            return "ignored"
        try:
            _, new = fulfill_order(db, order.id, payment_id=pay["id"], method=pay.get("method"), amount=pay.get("amount"))
        except FulfillmentError as e:
            log.error("Webhook fulfilment rejected for order %s: %s", order.id, e)
            return "rejected"
        return "fulfilled" if new else "duplicate"

    if etype == "payment.failed" and pay.get("id"):
        if order.status == "paid":
            return "already_paid"
        if not db.scalar(select(Payment.id).where(Payment.razorpay_payment_id == pay["id"])):
            db.add(Payment(
                order_id=order.id, razorpay_payment_id=pay["id"], status="failed", amount=pay.get("amount"),
                method=pay.get("method"), error_description=(pay.get("error_description") or "")[:500] or None,
            ))
        if order.status == "created":
            order.status = "failed"
        db.commit()
        return "failed_recorded"
    return "ignored"


@router.post("/api/webhooks/razorpay")
async def razorpay_webhook(request: Request, db: Session = Depends(get_db)):
    body = await request.body()
    sig = request.headers.get("x-razorpay-signature", "")
    from ..config import settings
    if not settings.razorpay_webhook_secret:
        raise HTTPException(503, "Webhook secret is not configured")
    if not razorpay_service.verify_webhook_signature(body, sig):
        raise HTTPException(400, "Invalid webhook signature")
    try:
        event = json.loads(body)
    except ValueError:
        raise HTTPException(400, "Invalid JSON")
    result = await run_in_threadpool(_process_webhook, db, event)
    return {"status": result}
