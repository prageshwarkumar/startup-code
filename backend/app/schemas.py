from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

Level = Literal["beginner", "intermediate", "advanced"]


def _check_password(v: str) -> str:
    if len(v.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 bytes")
    if not any(c.isalpha() for c in v) or not any(c.isdigit() for c in v):
        raise ValueError("Password must contain at least one letter and one number")
    return v


class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)

    _pw = field_validator("password")(_check_password)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Name is too short")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: str
    role: str
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=72)

    _pw = field_validator("new_password")(_check_password)


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=300)


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, max_length=300)


class CategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: str | None = None
    book_count: int = 0


class BookCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    author: str = Field(min_length=2, max_length=120)
    description: str = Field(min_length=10, max_length=10000)
    category_id: int
    price_inr: Decimal = Field(ge=1, le=100000, decimal_places=2)
    pages: int = Field(ge=1, le=5000)
    language: str = Field(default="English", min_length=2, max_length=40)
    level: Level = "beginner"
    published_on: date | None = None
    is_featured: bool = False


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    author: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, min_length=10, max_length=10000)
    category_id: int | None = None
    price_inr: Decimal | None = Field(default=None, ge=1, le=100000, decimal_places=2)
    pages: int | None = Field(default=None, ge=1, le=5000)
    language: str | None = Field(default=None, min_length=2, max_length=40)
    level: Level | None = None
    published_on: date | None = None
    is_featured: bool | None = None
    is_published: bool | None = None


class BookOut(BaseModel):
    id: int
    slug: str
    title: str
    author: str
    description: str
    category: CategoryOut | None = None
    price_inr: float
    pages: int
    language: str
    level: str
    published_on: date | None = None
    cover_url: str | None = None
    preview_urls: list[str] = []
    is_featured: bool = False
    created_at: datetime
    owned: bool | None = None  # only present when the caller is logged in
    is_published: bool | None = None  # admin only
    has_pdf: bool | None = None  # admin only


class BookList(BaseModel):
    items: list[BookOut]
    total: int
    page: int
    page_size: int


class OrderCreate(BaseModel):
    book_id: int


class OrderCreated(BaseModel):
    order_id: int
    razorpay_order_id: str
    amount: int
    currency: str
    key_id: str
    book_title: str
    prefill_name: str
    prefill_email: str


class VerifyIn(BaseModel):
    razorpay_order_id: str = Field(min_length=3, max_length=64)
    razorpay_payment_id: str = Field(min_length=3, max_length=64)
    razorpay_signature: str = Field(min_length=10, max_length=256)


class FailedIn(BaseModel):
    razorpay_order_id: str = Field(min_length=3, max_length=64)
    cancelled: bool = False


class ContactIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    subject: str = Field(min_length=3, max_length=150)
    message: str = Field(min_length=10, max_length=5000)


class UserActiveUpdate(BaseModel):
    is_active: bool
