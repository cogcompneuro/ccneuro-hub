from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from typing import Mapping

import requests


@dataclass(frozen=True)
class FetchResult:
    url: str
    content: bytes
    retrieved_at: str
    status_code: int
    cache_path: str
    from_cache: bool


class CachedHttpClient:
    """Rate-limited, retrying HTTP client with an inspectable on-disk cache."""

    def __init__(
        self,
        cache_dir: Path,
        user_agent: str,
        *,
        delay_seconds: float = 0.2,
        timeout_seconds: float = 60,
        retries: int = 3,
        refresh: bool = False,
    ) -> None:
        self.cache_dir = cache_dir
        self.user_agent = user_agent
        self.delay_seconds = max(0.0, delay_seconds)
        self.timeout_seconds = timeout_seconds
        self.retries = max(1, retries)
        self.refresh = refresh
        self._throttle_lock = threading.Lock()
        self._last_request = 0.0
        self._thread_sessions = threading.local()

    def get(self, url: str) -> FetchResult:
        return self.request("GET", url)

    def post(self, url: str, data: Mapping[str, str]) -> FetchResult:
        return self.request("POST", url, data=data)

    def request(self, method: str, url: str, data: Mapping[str, str] | None = None) -> FetchResult:
        body = json.dumps(dict(sorted((data or {}).items())), separators=(",", ":"))
        key = sha256(f"{method.upper()}\n{url}\n{body}".encode()).hexdigest()
        payload_path = self.cache_dir / f"{key}.bin"
        metadata_path = self.cache_dir / f"{key}.json"
        if not self.refresh and payload_path.exists() and metadata_path.exists():
            metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
            return FetchResult(
                url=metadata.get("final_url", url),
                content=payload_path.read_bytes(),
                retrieved_at=metadata["retrieved_at"],
                status_code=int(metadata.get("status_code", 200)),
                cache_path=str(payload_path),
                from_cache=True,
            )

        self.cache_dir.mkdir(parents=True, exist_ok=True)
        last_error: Exception | None = None
        for attempt in range(self.retries):
            try:
                self._wait_for_slot()
                session = getattr(self._thread_sessions, "session", None)
                if session is None:
                    session = requests.Session()
                    self._thread_sessions.session = session
                session.cookies.clear()
                response = session.request(
                    method,
                    url,
                    data=data,
                    headers={"User-Agent": self.user_agent, "Accept": "text/html,application/pdf;q=0.9,*/*;q=0.5"},
                    timeout=self.timeout_seconds,
                )
                if response.status_code == 429 or response.status_code >= 500:
                    retry_after = response.headers.get("Retry-After", "")
                    wait = float(retry_after) if retry_after.isdigit() else 1.5 * (attempt + 1)
                    raise requests.HTTPError(f"retryable HTTP {response.status_code}; wait={wait}", response=response)
                response.raise_for_status()
                retrieved_at = datetime.now(timezone.utc).isoformat()
                payload_path.write_bytes(response.content)
                metadata_path.write_text(
                    json.dumps(
                        {
                            "request_method": method.upper(),
                            "request_url": url,
                            "final_url": response.url,
                            "status_code": response.status_code,
                            "retrieved_at": retrieved_at,
                            "content_type": response.headers.get("Content-Type", ""),
                            "sha256": sha256(response.content).hexdigest(),
                        },
                        indent=2,
                    )
                    + "\n",
                    encoding="utf-8",
                )
                return FetchResult(response.url, response.content, retrieved_at, response.status_code, str(payload_path), False)
            except Exception as exc:  # noqa: BLE001 - preserve the final request error
                last_error = exc
                if attempt + 1 < self.retries:
                    wait = 1.5 * (attempt + 1)
                    if isinstance(exc, requests.HTTPError) and exc.response is not None:
                        value = exc.response.headers.get("Retry-After", "")
                        if value.isdigit():
                            wait = float(value)
                    time.sleep(wait)
        raise RuntimeError(f"Failed to fetch {url} after {self.retries} attempts: {last_error}")

    def _wait_for_slot(self) -> None:
        with self._throttle_lock:
            remaining = self.delay_seconds - (time.monotonic() - self._last_request)
            if remaining > 0:
                time.sleep(remaining)
            self._last_request = time.monotonic()
