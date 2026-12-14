"""Create (or promote) an admin account. There is deliberately NO public admin signup.

  python -m app.create_admin --email you@example.com --name "Your Name"
Password is read from the ADMIN_PASSWORD env var, or prompted (hidden)."""
from __future__ import annotations

import argparse
import getpass
import os
import sys

from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select

from .database import SessionLocal
from .models import User
from .schemas import _check_password
from .security import hash_password


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--email", required=True)
    ap.add_argument("--name", default="Admin")
    args = ap.parse_args()
    try:
        args.email = str(TypeAdapter(EmailStr).validate_python(args.email.strip()))
    except ValidationError:
        sys.exit("Error: that is not a valid, deliverable-looking email address (reserved domains like .test are rejected)")
    password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Admin password: ")
    try:
        if len(password) < 8:
            raise ValueError("Password must be at least 8 characters")
        _check_password(password)
    except ValueError as e:
        sys.exit(f"Error: {e}")
    with SessionLocal() as db:
        email = args.email.strip().lower()
        user = db.scalar(select(User).where(User.email == email))
        if user:
            user.role, user.is_active = "admin", True
            user.password_hash = hash_password(password)
            user.token_version += 1
            print(f"Promoted existing user {email} to admin.")
        else:
            db.add(User(name=args.name, email=email, password_hash=hash_password(password), role="admin"))
            print(f"Created admin {email}.")
        db.commit()


if __name__ == "__main__":
    main()
