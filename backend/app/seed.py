"""  python -m app.seed categories     # real categories (safe for production)
     python -m app.seed demo           # LOCAL DEV ONLY: sample books with placeholder PDFs"""
from __future__ import annotations

import sys
from datetime import date, timedelta
from uuid import uuid4

from sqlalchemy import select

from .config import settings
from .database import SessionLocal
from .models import Book, Category
from .storage import ensure_dirs, slugify

CATEGORIES = [
    ("Python Programming", "Python from first script to production."),
    ("Java Programming", "Core Java, OOP and the JVM ecosystem."),
    ("C and C++", "Systems programming, memory and performance."),
    ("Web Development", "HTML, CSS and modern frontends."),
    ("JavaScript", "The language of the web, properly."),
    ("React", "Component-driven UIs with React."),
    ("Backend Development", "APIs, auth, caching and architecture."),
    ("Database and SQL", "Modelling, querying and tuning data."),
    ("Data Structures and Algorithms", "Interview-ready fundamentals."),
    ("Software Development", "Git, testing, design and shipping."),
]

DEMO = [  # (title, author, category, price INR, pages, level)
    ("Python Foundations (Sample)", "Demo Author", "Python Programming", 299, 180, "beginner"),
    ("React in Practice (Sample)", "Demo Author", "React", 449, 240, "intermediate"),
    ("SQL Without Fear (Sample)", "Demo Author", "Database and SQL", 349, 160, "beginner"),
    ("Build APIs with FastAPI (Sample)", "Demo Author", "Backend Development", 499, 210, "intermediate"),
]


def make_pdf(title: str) -> bytes:
    """Tiny valid one-page PDF so local downloads can be tested end-to-end."""
    esc = title.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 22 Tf 72 700 Td ({esc}) Tj 0 -32 Td /F1 12 Tf (Placeholder PDF - local development only.) Tj ET".encode()
    objs = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    return out


def seed_categories() -> None:
    with SessionLocal() as db:
        existing = {c.name for c in db.scalars(select(Category))}
        for name, desc in CATEGORIES:
            if name not in existing:
                db.add(Category(name=name, slug=slugify(name), description=desc))
        db.commit()
    print("Categories ready.")


def seed_demo() -> None:
    if settings.is_production:
        sys.exit("Refusing to seed demo data in production.")
    seed_categories()
    ensure_dirs()
    with SessionLocal() as db:
        cats = {c.name: c.id for c in db.scalars(select(Category))}
        for i, (title, author, cat, price, pages, level) in enumerate(DEMO):
            slug = slugify(title)
            if db.scalar(select(Book.id).where(Book.slug == slug)):
                continue
            rel = f"pdfs/{uuid4().hex}.pdf"
            (settings.private_root / rel).write_bytes(make_pdf(title))
            db.add(Book(
                title=title, slug=slug, author=author, category_id=cats[cat], price_paise=price * 100, pages=pages,
                description=f"Local development sample for '{title}'. Replace with real content in the admin dashboard.",
                level=level, published_on=date.today() - timedelta(days=i * 20), pdf_path=rel,
                is_published=True, is_featured=i < 2, preview_paths=[],
            ))
        db.commit()
    print("Demo books ready (placeholder PDFs, no covers - the UI draws fallback covers).")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    {"categories": seed_categories, "demo": seed_demo}.get(cmd, lambda: sys.exit(__doc__))()
