from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..ratelimit import auth_limiter
from ..schemas import PasswordChange, ProfileUpdate, TokenOut, UserOut
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/users", tags=["users"])


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=UserOut)
def update_me(payload: ProfileUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.name = payload.name.strip()
    db.commit()
    return user


@router.post("/me/password", response_model=TokenOut)
def change_password(
    payload: PasswordChange, user: User = Depends(get_current_user),
    db: Session = Depends(get_db), _: None = Depends(auth_limiter),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(400, "Current password is incorrect")
    user.password_hash = hash_password(payload.new_password)
    user.token_version += 1  # signs out every other device
    db.commit()
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": user}
