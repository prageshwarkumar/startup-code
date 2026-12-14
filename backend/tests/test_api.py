import jwt
from sqlalchemy import select

from app.config import settings
from app.database import SessionLocal
from app.models import DownloadLog, Order, Payment, Purchase, User
from app.security import create_access_token

from .conftest import PDF, make_book, pay, png_bytes, register, sign, start_order, webhook


# ---------------------------------------------------------------- auth
def test_register_login_me(client):
    h = register(client)
    me = client.get("/api/auth/me", headers=h).json()
    assert me["email"] == "reader@example.com" and me["role"] == "user"
    assert "password" not in me and "password_hash" not in me
    r = client.post("/api/auth/login", json={"email": "READER@example.com", "password": "Passw0rdX"})
    assert r.status_code == 200


def test_password_is_hashed_in_db(client):
    register(client)
    with SessionLocal() as db:
        u = db.scalar(select(User))
        assert u.password_hash != "Passw0rdX" and u.password_hash.startswith("$2")


def test_register_validation_and_duplicates(client):
    assert client.post("/api/auth/register", json={"name": "A B", "email": "bad", "password": "Passw0rdX"}).status_code == 422
    assert client.post("/api/auth/register", json={"name": "A B", "email": "a@b.co", "password": "short1"}).status_code == 422
    assert client.post("/api/auth/register", json={"name": "A B", "email": "a@b.co", "password": "onlyletters"}).status_code == 422
    register(client)
    r = client.post("/api/auth/register", json={"name": "Dup", "email": "reader@example.com", "password": "Passw0rdX"})
    assert r.status_code == 409


def test_register_cannot_self_assign_admin(client):
    r = client.post("/api/auth/register", json={"name": "Evil", "email": "e@e.co", "password": "Passw0rdX", "role": "admin"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "user"


def test_login_wrong_password_and_unknown_user(client):
    register(client)
    assert client.post("/api/auth/login", json={"email": "reader@example.com", "password": "nope12345"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope12345"}).status_code == 401


def test_logout_invalidates_token(client, user_h):
    assert client.get("/api/auth/me", headers=user_h).status_code == 200
    assert client.post("/api/auth/logout", headers=user_h).status_code == 204
    assert client.get("/api/auth/me", headers=user_h).status_code == 401


def test_tokens_rejected_when_tampered_or_missing(client, user_h):
    assert client.get("/api/auth/me").status_code == 401
    bad = {"Authorization": user_h["Authorization"][:-3] + "abc"}
    assert client.get("/api/auth/me", headers=bad).status_code == 401
    forged = jwt.encode({"sub": "1", "tv": 0, "typ": "access", "exp": 9999999999}, "wrong-secret-wrong-secret-wrong-secret", algorithm="HS256")
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {forged}"}).status_code == 401


def test_change_password_signs_out_other_sessions(client, user_h):
    r = client.post("/api/users/me/password", headers=user_h, json={"current_password": "Passw0rdX", "new_password": "NewPassw0rd1"})
    assert r.status_code == 200
    assert client.get("/api/auth/me", headers=user_h).status_code == 401
    new_h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=new_h).status_code == 200
    assert client.post("/api/auth/login", json={"email": "reader@example.com", "password": "NewPassw0rd1"}).status_code == 200


def test_rate_limit_on_login(client):
    settings.rate_limit_enabled = True
    codes = [client.post("/api/auth/login", json={"email": "x@y.co", "password": "whatever1"}).status_code for _ in range(12)]
    assert codes[:10] == [401] * 10 and codes[10] == 429 and "Retry-After" in client.post(
        "/api/auth/login", json={"email": "x@y.co", "password": "whatever1"}).headers


# ----------------------------------------------------- admin protection
def test_admin_routes_require_admin(client, user_h):
    assert client.get("/api/admin/stats").status_code == 401
    for method, url in [("get", "/api/admin/stats"), ("get", "/api/admin/users"), ("get", "/api/admin/orders"),
                        ("post", "/api/admin/categories"), ("post", "/api/admin/books")]:
        assert getattr(client, method)(url, headers=user_h).status_code == 403, url


# ------------------------------------------------- categories / books
def test_category_crud(client, admin_h):
    c = client.post("/api/admin/categories", headers=admin_h, json={"name": "Rust Programming"}).json()
    assert c["slug"] == "rust-programming"
    assert client.post("/api/admin/categories", headers=admin_h, json={"name": "rust programming"}).status_code == 409
    assert client.patch(f"/api/admin/categories/{c['id']}", headers=admin_h, json={"name": "Rust"}).json()["name"] == "Rust"
    book = make_book(client, admin_h, category_name="Rust")
    assert client.delete(f"/api/admin/categories/{c['id']}", headers=admin_h).status_code == 409  # has books
    client.delete(f"/api/admin/books/{book['id']}", headers=admin_h)
    assert client.delete(f"/api/admin/categories/{c['id']}", headers=admin_h).status_code == 204


def test_upload_validation(client, admin_h):
    book = make_book(client, admin_h, publish=False)
    bid = book["id"]
    # not a pdf (even with a .pdf name and pdf content-type)
    r = client.post(f"/api/admin/books/{bid}/pdf", headers=admin_h, files={"file": ("evil.pdf", b"<script>alert(1)</script>", "application/pdf")})
    assert r.status_code == 400
    # not an image
    r = client.post(f"/api/admin/books/{bid}/cover", headers=admin_h, files={"file": ("c.png", b"not an image", "image/png")})
    assert r.status_code == 400
    # real image accepted
    r = client.post(f"/api/admin/books/{bid}/cover", headers=admin_h, files={"file": ("c.png", png_bytes(), "image/png")})
    assert r.status_code == 200 and r.json()["cover_url"].startswith("/media/covers/")
    assert client.get(r.json()["cover_url"]).status_code == 200
    # size limits
    settings.max_pdf_mb = 0
    r = client.post(f"/api/admin/books/{bid}/pdf", headers=admin_h, files={"file": ("b.pdf", PDF, "application/pdf")})
    settings.max_pdf_mb = 50
    assert r.status_code == 413
    # previews: valid + cap of 6
    r = client.post(f"/api/admin/books/{bid}/previews", headers=admin_h, files=[("files", (f"p{i}.png", png_bytes(), "image/png")) for i in range(6)])
    assert r.status_code == 200 and len(r.json()["preview_urls"]) == 6
    r = client.post(f"/api/admin/books/{bid}/previews", headers=admin_h, files=[("files", ("p.png", png_bytes(), "image/png"))])
    assert r.status_code == 400


def test_cannot_publish_without_pdf(client, admin_h):
    book = make_book(client, admin_h, publish=False)
    # new book with no PDF
    cat = client.get("/api/admin/categories", headers=admin_h).json()[0]
    b2 = client.post("/api/admin/books", headers=admin_h, json={
        "title": "No PDF Yet", "author": "A. B", "description": "Long enough description here.",
        "category_id": cat["id"], "price_inr": 100, "pages": 10}).json()
    assert client.patch(f"/api/admin/books/{b2['id']}", headers=admin_h, json={"is_published": True}).status_code == 400
    assert client.get(f"/api/admin/books/{book['id']}", headers=admin_h).json()["has_pdf"] is True


def test_listing_search_filter_sort_and_no_pdf_leak(client, admin_h):
    a = make_book(client, admin_h, title="Python Foundations", price=299, category_name="Python Programming")
    b = make_book(client, admin_h, title="React in Practice", price=499, category_name="React")
    make_book(client, admin_h, title="Hidden Draft", price=199, publish=False)
    items = client.get("/api/books").json()["items"]
    assert {i["title"] for i in items} == {"Python Foundations", "React in Practice"}  # draft hidden
    assert [i["title"] for i in client.get("/api/books?sort=price_desc").json()["items"]] == ["React in Practice", "Python Foundations"]
    assert [i["title"] for i in client.get("/api/books?sort=price_asc").json()["items"]][0] == "Python Foundations"
    assert [i["title"] for i in client.get("/api/books?sort=newest").json()["items"]][0] == "React in Practice"
    assert [i["title"] for i in client.get("/api/books?q=react").json()["items"]] == ["React in Practice"]
    assert [i["title"] for i in client.get("/api/books?category=python-programming").json()["items"]] == ["Python Foundations"]
    assert client.get("/api/books?q=%25").json()["total"] == 0  # LIKE wildcards are escaped
    detail = client.get(f"/api/books/{a['slug']}")
    assert detail.status_code == 200 and "pdf" not in detail.text.lower().replace("has_pdf", "")
    assert client.get("/api/books/hidden-draft").status_code == 404
    cats = {c["slug"]: c["book_count"] for c in client.get("/api/categories").json()}
    assert cats["python-programming"] == 1 and cats["react"] == 1
    assert b["is_published"] is True


# ------------------------------------------------------------ payments
def test_order_requires_auth_and_published_book(client, admin_h, user_h):
    book = make_book(client, admin_h)
    assert client.post("/api/orders", json={"book_id": book["id"]}).status_code == 401
    assert client.post("/api/orders", headers=user_h, json={"book_id": 9999}).status_code == 404
    draft = make_book(client, admin_h, title="Draft", publish=False)
    assert client.post("/api/orders", headers=user_h, json={"book_id": draft["id"]}).status_code == 404


def test_order_amount_comes_from_server(client, admin_h, user_h):
    book = make_book(client, admin_h, price=299)
    r = client.post("/api/orders", headers=user_h, json={"book_id": book["id"], "amount": 1})
    assert r.status_code == 201 and r.json()["amount"] == 29900 and r.json()["key_id"] == "rzp_test_unit"
    assert "secret" not in r.text.lower()


def test_full_purchase_flow_and_idempotency(client, admin_h, user_h):
    book = make_book(client, admin_h)
    order = start_order(client, user_h, book["id"])
    assert client.get("/api/purchases/library", headers=user_h).json() == []

    # invalid signature: rejected, nothing unlocked
    r = client.post("/api/payments/verify", headers=user_h, json={
        "razorpay_order_id": order["razorpay_order_id"], "razorpay_payment_id": "pay_forged1", "razorpay_signature": "0" * 64})
    assert r.status_code == 400
    assert client.get("/api/purchases/library", headers=user_h).json() == []
    assert client.post(f"/api/downloads/{book['id']}/link", headers=user_h).status_code == 403

    # valid signature
    r, pid = pay(client, user_h, order)
    assert r.status_code == 200 and r.json()["status"] == "paid"
    lib = client.get("/api/purchases/library", headers=user_h).json()
    assert len(lib) == 1 and lib[0]["book"]["id"] == book["id"]
    assert client.get(f"/api/books/{book['slug']}", headers=user_h).json()["owned"] is True

    # replay: no duplicate rows
    r2, _ = pay(client, user_h, order, payment_id=pid)
    assert r2.status_code == 200
    with SessionLocal() as db:
        assert len(db.scalars(select(Purchase)).all()) == 1
        assert len(db.scalars(select(Payment)).all()) == 1
        assert db.scalar(select(Order)).status == "paid"

    # already owned -> cannot buy again
    assert client.post("/api/orders", headers=user_h, json={"book_id": book["id"]}).status_code == 409


def test_cannot_verify_someone_elses_order(client, admin_h, user_h):
    book = make_book(client, admin_h)
    order = start_order(client, user_h, book["id"])
    other = register(client, email="other@example.com")
    r, _ = pay(client, other, order)
    assert r.status_code == 404
    assert client.get("/api/purchases/library", headers=other).json() == []
    assert client.get(f"/api/orders/{order['order_id']}", headers=other).status_code == 404


def test_failed_and_cancelled_payments(client, admin_h, user_h):
    book = make_book(client, admin_h)
    o1 = start_order(client, user_h, book["id"])
    assert client.post("/api/payments/failed", headers=user_h, json={"razorpay_order_id": o1["razorpay_order_id"], "cancelled": True}).json()["status"] == "cancelled"
    # a frontend "failed" claim can never undo a verified payment
    o2 = start_order(client, user_h, book["id"])
    pay(client, user_h, o2)
    assert client.post("/api/payments/failed", headers=user_h, json={"razorpay_order_id": o2["razorpay_order_id"]}).json()["status"] == "paid"
    orders = {o["status"] for o in client.get("/api/orders", headers=user_h).json()}
    assert orders == {"cancelled", "paid"}


# ------------------------------------------------------------- webhook
def _captured(order, pid="pay_hook000001", amount=None):
    return {"event": "payment.captured", "payload": {"payment": {"entity": {
        "id": pid, "order_id": order["razorpay_order_id"], "amount": amount or order["amount"], "method": "upi"}}}}


def test_webhook_signature_required(client, admin_h, user_h):
    book = make_book(client, admin_h)
    order = start_order(client, user_h, book["id"])
    assert webhook(client, _captured(order), signature="deadbeef").status_code == 400
    assert client.post("/api/webhooks/razorpay", json=_captured(order)).status_code == 400
    assert client.get("/api/purchases/library", headers=user_h).json() == []


def test_webhook_fulfils_and_is_idempotent(client, admin_h, user_h):
    book = make_book(client, admin_h)
    order = start_order(client, user_h, book["id"])
    assert webhook(client, _captured(order)).json()["status"] == "fulfilled"
    assert len(client.get("/api/purchases/library", headers=user_h).json()) == 1
    assert webhook(client, _captured(order)).json()["status"] == "duplicate"
    # frontend verify arriving after the webhook is also harmless
    r, _ = pay(client, user_h, order, payment_id="pay_hook000001")
    assert r.status_code == 200
    with SessionLocal() as db:
        assert len(db.scalars(select(Purchase)).all()) == 1 and len(db.scalars(select(Payment)).all()) == 1


def test_webhook_rejects_amount_mismatch(client, admin_h, user_h):
    book = make_book(client, admin_h, price=299)
    order = start_order(client, user_h, book["id"])
    assert webhook(client, _captured(order, amount=100)).json()["status"] == "rejected"
    assert client.get("/api/purchases/library", headers=user_h).json() == []


def test_webhook_payment_failed(client, admin_h, user_h):
    book = make_book(client, admin_h)
    order = start_order(client, user_h, book["id"])
    ev = {"event": "payment.failed", "payload": {"payment": {"entity": {
        "id": "pay_fail0000001", "order_id": order["razorpay_order_id"], "amount": order["amount"],
        "method": "card", "error_description": "Card declined"}}}}
    assert webhook(client, ev).json()["status"] == "failed_recorded"
    with SessionLocal() as db:
        assert db.scalar(select(Order)).status == "failed"
        assert db.scalar(select(Payment)).status == "failed"
    # a later successful retry on the same order still works
    assert webhook(client, _captured(order, pid="pay_retry000001")).json()["status"] == "fulfilled"


# ------------------------------------------------------------ downloads
def test_protected_download_flow(client, admin_h, user_h):
    book = make_book(client, admin_h)
    other = register(client, email="other@example.com")
    order = start_order(client, user_h, book["id"])
    pay(client, user_h, order)

    # owner gets a short-lived link, then the real file
    link = client.post(f"/api/downloads/{book['id']}/link", headers=user_h).json()
    assert link["expires_in"] == settings.download_link_ttl_seconds
    r = client.get(link["url"])
    assert r.status_code == 200 and r.content == PDF and r.headers["content-type"] == "application/pdf"
    assert "attachment" in r.headers["content-disposition"] and r.headers["cache-control"] == "no-store"
    with SessionLocal() as db:
        assert len(db.scalars(select(DownloadLog)).all()) == 1

    # non-owners / anonymous are rejected
    assert client.post(f"/api/downloads/{book['id']}/link", headers=other).status_code == 403
    assert client.post(f"/api/downloads/{book['id']}/link").status_code == 401
    assert client.get("/api/downloads/file").status_code == 422
    assert client.get("/api/downloads/file?token=garbage").status_code == 401
    # an ACCESS token can't be used as a download token
    with SessionLocal() as db:
        access = create_access_token(db.scalar(select(User).where(User.email == "reader@example.com")))
    assert client.get(f"/api/downloads/file?token={access}").status_code == 401


def test_download_token_expires(client, admin_h, user_h):
    book = make_book(client, admin_h)
    pay(client, user_h, start_order(client, user_h, book["id"]))
    settings.download_link_ttl_seconds = -5
    try:
        url = client.post(f"/api/downloads/{book['id']}/link", headers=user_h).json()["url"]
    finally:
        settings.download_link_ttl_seconds = 300
    assert client.get(url).status_code == 401


def test_pdfs_are_not_publicly_reachable(client, admin_h):
    make_book(client, admin_h)
    from app.storage import settings as s
    pdfs = list((s.private_root / "pdfs").glob("*.pdf"))
    assert len(pdfs) == 1
    for url in (f"/media/pdfs/{pdfs[0].name}", f"/media/../private/pdfs/{pdfs[0].name}",
                f"/media/%2e%2e/private/pdfs/{pdfs[0].name}", f"/uploads/private/pdfs/{pdfs[0].name}"):
        r = client.get(url)
        assert r.status_code in (404, 400) and r.content != PDF, url


def test_deactivated_user_loses_access(client, admin_h, user_h):
    book = make_book(client, admin_h)
    pay(client, user_h, start_order(client, user_h, book["id"]))
    url = client.post(f"/api/downloads/{book['id']}/link", headers=user_h).json()["url"]
    uid = client.get("/api/auth/me", headers=user_h).json()["id"]
    assert client.patch(f"/api/admin/users/{uid}", headers=admin_h, json={"is_active": False}).status_code == 200
    assert client.get(url).status_code == 403
    assert client.get("/api/auth/me", headers=user_h).status_code == 401
    assert client.post("/api/auth/login", json={"email": "reader@example.com", "password": "Passw0rdX"}).status_code == 403


# ------------------------------------------------------ admin dashboard
def test_admin_stats_orders_users_and_book_deletion_rules(client, admin_h, user_h):
    book = make_book(client, admin_h, price=299)
    pay(client, user_h, start_order(client, user_h, book["id"]))
    start_order(client, register(client, email="b@example.com"), book["id"])  # unpaid
    s = client.get("/api/admin/stats", headers=admin_h).json()
    assert s["revenue_inr"] == 299 and s["orders"]["paid"] == 1 and s["orders"]["created"] == 1
    assert s["users"] == 3 and s["top_books"][0]["sales"] == 1 and len(s["revenue_last_30_days"]) == 1
    orders = client.get("/api/admin/orders?status=paid", headers=admin_h).json()
    assert orders["total"] == 1 and orders["items"][0]["payments"][0]["status"] == "captured"
    users = client.get("/api/admin/users", headers=admin_h).json()
    assert users["total"] == 3 and {u["purchases"] for u in users["items"]} == {0, 1}
    # sold books can't be hard-deleted
    assert client.delete(f"/api/admin/books/{book['id']}", headers=admin_h).status_code == 409
    assert client.patch(f"/api/admin/books/{book['id']}", headers=admin_h, json={"is_published": False}).status_code == 200
    # still in the buyer's library once unpublished
    assert len(client.get("/api/purchases/library", headers=user_h).json()) == 1


def test_admin_can_edit_and_delete_unsold_book(client, admin_h):
    book = make_book(client, admin_h, price=299)
    r = client.patch(f"/api/admin/books/{book['id']}", headers=admin_h, json={"price_inr": 349.5, "title": "Renamed"})
    assert r.status_code == 200 and r.json()["price_inr"] == 349.5 and r.json()["slug"] == book["slug"]
    assert client.patch(f"/api/admin/books/{book['id']}", headers=admin_h, json={"price_inr": 0}).status_code == 422
    from app.config import settings as s
    assert len(list((s.private_root / "pdfs").glob("*.pdf"))) == 1
    assert client.delete(f"/api/admin/books/{book['id']}", headers=admin_h).status_code == 204
    assert list((s.private_root / "pdfs").glob("*.pdf")) == []  # file removed from disk too


def test_contact_form(client, admin_h):
    r = client.post("/api/contact", json={"name": "Asha", "email": "asha@example.com", "subject": "Hello", "message": "I have a question about a book."})
    assert r.status_code == 201
    assert client.post("/api/contact", json={"name": "A", "email": "x", "subject": "", "message": "hi"}).status_code == 422
    msgs = client.get("/api/admin/messages", headers=admin_h).json()
    assert len(msgs) == 1 and msgs[0]["is_read"] is False
    assert client.post(f"/api/admin/messages/{msgs[0]['id']}/read", headers=admin_h).status_code == 204


def test_payments_not_configured_returns_503(client, admin_h, user_h, monkeypatch):
    from app.services import razorpay_service as rs
    monkeypatch.undo()  # restore the real create_order
    book = make_book(client, admin_h)
    old = settings.razorpay_key_id, settings.razorpay_key_secret
    settings.razorpay_key_id = settings.razorpay_key_secret = ""
    try:
        assert client.post("/api/orders", headers=user_h, json={"book_id": book["id"]}).status_code == 503
    finally:
        settings.razorpay_key_id, settings.razorpay_key_secret = old
    assert rs.verify_payment_signature("o", "p", sign("o", "p")) is True
