from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from .config import settings


def client_ip(request: Request) -> str:
    if settings.trust_proxy:
        xff = request.headers.get("x-forwarded-for")
        if xff:
            return xff.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


class RateLimiter:
    """Sliding-window limiter, per client IP. In-memory: per process.
    For several workers/instances swap the store for Redis."""

    def __init__(self, name: str, limit: int, window_seconds: int):
        self.name, self.limit, self.window = name, limit, window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def __call__(self, request: Request) -> None:
        if not settings.rate_limit_enabled:
            return
        key = client_ip(request)
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                retry = max(1, int(self.window - (now - q[0])))
                raise HTTPException(429, "Too many requests. Please slow down.", headers={"Retry-After": str(retry)})
            q.append(now)
            if len(self._hits) > 10_000:  # opportunistic cleanup
                for k in [k for k, v in self._hits.items() if not v or now - v[-1] > self.window]:
                    self._hits.pop(k, None)


auth_limiter = RateLimiter("auth", 10, 60)
order_limiter = RateLimiter("orders", 20, 60)
download_limiter = RateLimiter("downloads", 30, 60)
contact_limiter = RateLimiter("contact", 5, 60)
ALL_LIMITERS = [auth_limiter, order_limiter, download_limiter, contact_limiter]
