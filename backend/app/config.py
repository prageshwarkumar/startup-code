from __future__ import annotations

import logging
import secrets
from pathlib import Path

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]  # startup-code/
log = logging.getLogger("startup_code")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(ROOT / ".env", ROOT / "backend" / ".env"), extra="ignore"
    )

    environment: str = "development"  # development | production
    database_url: str = f"sqlite:///{ROOT / 'database' / 'startup_code.db'}"

    secret_key: str = ""
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60 * 24

    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    cors_origins: str = "http://localhost:5173"
    upload_dir: str = str(ROOT / "uploads")
    max_pdf_mb: int = 50
    max_image_mb: int = 5
    download_link_ttl_seconds: int = 300

    rate_limit_enabled: bool = True
    trust_proxy: bool = False  # set true behind Render/Railway etc. to use X-Forwarded-For

    @field_validator("database_url")
    @classmethod
    def _normalise_db_url(cls, v: str) -> str:
        if v.startswith("postgres://"):
            return "postgresql+psycopg2://" + v[len("postgres://"):]
        if v.startswith("postgresql://"):
            return "postgresql+psycopg2://" + v[len("postgresql://"):]
        return v

    @model_validator(mode="after")
    def _check_secret(self) -> "Settings":
        if not self.secret_key:
            if self.environment == "production":
                raise ValueError("SECRET_KEY must be set in production")
            self.secret_key = secrets.token_urlsafe(48)
            log.warning("SECRET_KEY not set: using a random one (tokens reset on restart).")
        elif self.environment == "production" and len(self.secret_key) < 32:
            raise ValueError("SECRET_KEY must be at least 32 characters in production")
        return self

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]

    @property
    def private_root(self) -> Path:  # paid PDFs; never served statically
        return Path(self.upload_dir) / "private"

    @property
    def public_root(self) -> Path:  # covers + previews only
        return Path(self.upload_dir) / "public"

    @property
    def razorpay_configured(self) -> bool:
        return bool(self.razorpay_key_id and self.razorpay_key_secret)


settings = Settings()
