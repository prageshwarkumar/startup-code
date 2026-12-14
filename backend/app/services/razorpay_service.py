from __future__ import annotations

import hashlib
import hmac
import logging

import httpx
from fastapi import HTTPException

from ..config import settings

log = logging.getLogger("startup_code.razorpay")
API = "https://api.razorpay.com/v1"


def create_order(amount: int, currency: str, receipt: str, notes: dict) -> dict:
    if not settings.razorpay_configured:
        raise HTTPException(503, "Payments are not configured on this server yet")
    try:
        r = httpx.post(
            f"{API}/orders",
            auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
            json={"amount": amount, "currency": currency, "receipt": receipt, "notes": notes},
            timeout=15,
        )
    except httpx.HTTPError:
        log.exception("Razorpay unreachable")
        raise HTTPException(502, "Could not reach the payment provider. Try again shortly.")
    if r.status_code != 200:
        log.error("Razorpay order creation failed: %s %s", r.status_code, r.text[:300])
        raise HTTPException(502, "The payment provider rejected the order")
    return r.json()


def _hmac_hex(secret: str, message: bytes) -> str:
    return hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()


def verify_payment_signature(order_id: str, payment_id: str, signature: str) -> bool:
    """Razorpay checkout signature = HMAC_SHA256(order_id|payment_id, key_secret)."""
    if not settings.razorpay_key_secret:
        return False
    expected = _hmac_hex(settings.razorpay_key_secret, f"{order_id}|{payment_id}".encode())
    return hmac.compare_digest(expected, signature)


def verify_webhook_signature(body: bytes, signature: str) -> bool:
    if not settings.razorpay_webhook_secret or not signature:
        return False
    return hmac.compare_digest(_hmac_hex(settings.razorpay_webhook_secret, body), signature)
