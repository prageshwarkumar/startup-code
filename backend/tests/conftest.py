import hashlib
import hmac
import io
import json
import os
import shutil
import tempfile
from uuid import uuid4

_TMP = tempfile.mkdtemp(prefix="sc_test_")
os.environ.update(
    ENVIRONMENT="development",
    DATABASE_URL=f"sqlite:///{_TMP}/test.db",
    SECRET_KEY="test-secret-key-test-secret-key-0123456789",
    RAZORPAY_KEY_ID="rzp_test_unit",
    RAZORPAY_KEY_SECRET="unit_key_secret",
    RAZORPAY_WEBHOOK_SECRET="unit_webhook_secret",
    UPLOAD_DIR=f"{_TMP}/uploads",
    RATE_LIMIT_ENABLED="false",
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app import ratelimit  # noqa: E402
from app.config import settings  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import hash_password  # noqa: E402
from app.services import razorpay_service  # noqa: E402
from app.storage import ensure_dirs  # noqa: E402

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"


def png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (8, 8), "#FFDCCB").save(buf, "PNG")
    return buf.getvalue()


def sign(order_id: str, payment_id: str) -> str:
    return hmac.new(settings.razorpay_key_secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


def webhook_sig(body: bytes) -> str:
    return hmac.new(settings.razorpay_webhook_secret.encode(), body, hashlib.sha256).hexdigest()


@pytest.fixture(autouse=True)
def fresh_state(monkeypatch):
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    shutil.rmtree(settings.upload_dir, ignore_errors=True)
    ensure_dirs()
    for lim in ratelimit.ALL_LIMITERS:
        lim.reset()
    settings.rate_limit_enabled = False

    # ONLY the outbound network call to Razorpay is stubbed. Signature + webhook verification,
    # fulfilment, purchase creation and downloads all run for real.
    def fake_create_order(amount, currency, receipt, notes):
        return {"id": f"order_{uuid4().hex[:14]}", "amount": amount, "currency": currency}

    monkeypatch.setattr(razorpay_service, "create_order", fake_create_order)


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


def register(client, email="reader@example.com", name="Reader One", password="Passw0rdX"):
    r = client.post("/api/auth/register", json={"name": name, "email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def user_h(client):
    return register(client)


@pytest.fixture()
def admin_h(client):
    with SessionLocal() as db:
        db.add(User(name="Admin", email="admin@example.com", password_hash=hash_password("AdminPass123"), role="admin"))
        db.commit()
    r = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "AdminPass123"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def make_book(client, admin_h, *, title="Python Foundations", price=299, publish=True, category_name="Python Programming"):
    cats = client.get("/api/admin/categories", headers=admin_h).json()
    cat = next((c for c in cats if c["name"] == category_name), None)
    if not cat:
        cat = client.post("/api/admin/categories", json={"name": category_name}, headers=admin_h).json()
    r = client.post("/api/admin/books", headers=admin_h, json={
        "title": title, "author": "A. Author", "description": "A long enough description for the book.",
        "category_id": cat["id"], "price_inr": price, "pages": 120, "level": "beginner",
    })
    assert r.status_code == 201, r.text
    book = r.json()
    r = client.post(f"/api/admin/books/{book['id']}/pdf", headers=admin_h, files={"file": ("x.pdf", PDF, "application/pdf")})
    assert r.status_code == 200, r.text
    if publish:
        r = client.patch(f"/api/admin/books/{book['id']}", headers=admin_h, json={"is_published": True})
        assert r.status_code == 200, r.text
        book = r.json()
    return book


def start_order(client, headers, book_id):
    r = client.post("/api/orders", headers=headers, json={"book_id": book_id})
    assert r.status_code == 201, r.text
    return r.json()


def pay(client, headers, order, payment_id=None):
    pid = payment_id or f"pay_{uuid4().hex[:14]}"
    r = client.post("/api/payments/verify", headers=headers, json={
        "razorpay_order_id": order["razorpay_order_id"], "razorpay_payment_id": pid,
        "razorpay_signature": sign(order["razorpay_order_id"], pid),
    })
    return r, pid


def webhook(client, event: dict, signature: str | None = None):
    body = json.dumps(event).encode()
    return client.post("/api/webhooks/razorpay", content=body,
                       headers={"x-razorpay-signature": signature or webhook_sig(body), "content-type": "application/json"})
