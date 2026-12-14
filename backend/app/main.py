from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .routers import admin, auth, books, categories, contact, downloads, orders, payments, purchases, users
from .storage import ensure_dirs

logging.basicConfig(level=logging.INFO)
ensure_dirs()

app = FastAPI(
    title="Startup Code API",
    version="1.0.0",
    description="REST API for the Startup Code programming eBook store. Interactive docs: /docs",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,  # JWT travels in the Authorization header, not cookies
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


# Only covers + preview images are static. Paid PDFs (uploads/private) are NOT mounted.
app.mount("/media", StaticFiles(directory=settings.public_root), name="media")

for r in (auth, users, categories, books, orders, payments, purchases, downloads, contact, admin):
    app.include_router(r.router)


@app.get("/api/health", tags=["meta"])
def health():
    return {"status": "ok", "payments_configured": settings.razorpay_configured}
