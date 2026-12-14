"""File storage. Covers/previews are public; PDFs live in a private folder that is
never mounted as static files and is only reachable via the authorised download route."""
from __future__ import annotations

import io
import re
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from PIL import Image, UnidentifiedImageError

from .config import settings

_IMG_EXT = {"PNG": "png", "JPEG": "jpg", "WEBP": "webp"}
CHUNK = 1024 * 1024


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:80] or "item"


def ensure_dirs() -> None:
    for p in (settings.private_root / "pdfs", settings.public_root / "covers", settings.public_root / "previews"):
        p.mkdir(parents=True, exist_ok=True)


def save_pdf(upload: UploadFile) -> str:
    """Stream to disk with a hard size cap; verify the %PDF- signature (not the filename)."""
    ensure_dirs()
    max_bytes = settings.max_pdf_mb * CHUNK
    head = upload.file.read(5)
    if head != b"%PDF-":
        raise HTTPException(400, "File is not a valid PDF")
    rel = f"pdfs/{uuid4().hex}.pdf"
    dest = settings.private_root / rel
    total = len(head)
    try:
        with open(dest, "wb") as f:
            f.write(head)
            while chunk := upload.file.read(CHUNK):
                total += len(chunk)
                if total > max_bytes:
                    raise HTTPException(413, f"PDF is larger than {settings.max_pdf_mb} MB")
                f.write(chunk)
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    return rel


def save_image(upload: UploadFile, folder: str) -> str:
    """Decode the image with Pillow (real validation), allow PNG/JPEG/WEBP only."""
    ensure_dirs()
    max_bytes = settings.max_image_mb * CHUNK
    data = upload.file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(413, f"Image is larger than {settings.max_image_mb} MB")
    try:
        img = Image.open(io.BytesIO(data))
        fmt = img.format
        img.verify()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError, SyntaxError):
        raise HTTPException(400, "File is not a valid image")
    if fmt not in _IMG_EXT:
        raise HTTPException(400, "Only PNG, JPEG or WEBP images are allowed")
    rel = f"{folder}/{uuid4().hex}.{_IMG_EXT[fmt]}"
    (settings.public_root / rel).write_bytes(data)
    return rel


def delete_public(rel: str | None) -> None:
    if rel:
        _safe(settings.public_root, rel).unlink(missing_ok=True)


def delete_private(rel: str | None) -> None:
    if rel:
        _safe(settings.private_root, rel).unlink(missing_ok=True)


def private_file(rel: str) -> Path:
    return _safe(settings.private_root, rel)


def _safe(root: Path, rel: str) -> Path:
    path = (root / rel).resolve()
    if not path.is_relative_to(root.resolve()):
        raise HTTPException(400, "Invalid file path")
    return path
