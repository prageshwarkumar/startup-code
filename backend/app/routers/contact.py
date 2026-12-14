from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import ContactMessage
from ..ratelimit import contact_limiter
from ..schemas import ContactIn

router = APIRouter(prefix="/api/contact", tags=["contact"])


@router.post("", status_code=201)
def send_message(payload: ContactIn, db: Session = Depends(get_db), _: None = Depends(contact_limiter)):
    db.add(ContactMessage(
        name=payload.name.strip(), email=payload.email.lower(),
        subject=payload.subject.strip(), message=payload.message.strip(),
    ))
    db.commit()
    return {"detail": "Message received. We'll get back to you soon."}
