from __future__ import annotations

from decimal import Decimal

from .models import Book, Category


def to_paise(inr: Decimal) -> int:
    return int((inr * 100).quantize(Decimal(1)))


def serialize_category(c: Category, count: int = 0) -> dict:
    return {"id": c.id, "name": c.name, "slug": c.slug, "description": c.description, "book_count": count}


def serialize_book(book: Book, owned: bool | None = None, admin: bool = False) -> dict:
    d = {
        "id": book.id,
        "slug": book.slug,
        "title": book.title,
        "author": book.author,
        "description": book.description,
        "category": serialize_category(book.category) if book.category else None,
        "price_inr": book.price_paise / 100,
        "pages": book.pages,
        "language": book.language,
        "level": book.level,
        "published_on": book.published_on,
        "cover_url": f"/media/{book.cover_path}" if book.cover_path else None,
        "preview_urls": [f"/media/{p}" for p in (book.preview_paths or [])],
        "is_featured": book.is_featured,
        "created_at": book.created_at,
        "owned": owned,
    }
    if admin:
        d["is_published"] = book.is_published
        d["has_pdf"] = bool(book.pdf_path)
    return d  # NOTE: pdf_path is deliberately never serialised
