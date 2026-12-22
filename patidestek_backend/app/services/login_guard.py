"""Şifre tahminini yavaşlatır: aynı adres ve hesap için kısa sürede çok yanlış deneme yapılamaz."""
import time

WINDOW = 15 * 60
MAX_FAILURES = 10
MAX_KEYS = 10_000
_failures: dict[tuple[str, str], list[float]] = {}


def _recent(key: tuple[str, str]) -> list[float]:
    limit = time.monotonic() - WINDOW
    return [moment for moment in _failures.get(key, []) if moment > limit]


def is_blocked(ip: str, email: str) -> bool:
    return len(_recent((ip, email.lower()))) >= MAX_FAILURES


def failed(ip: str, email: str) -> None:
    key = (ip, email.lower())
    if len(_failures) >= MAX_KEYS:
        for old in [k for k in _failures if not _recent(k)] or list(_failures)[:MAX_KEYS // 10]:
            _failures.pop(old, None)
    _failures[key] = [*_recent(key), time.monotonic()]


def succeeded(ip: str, email: str) -> None:
    _failures.pop((ip, email.lower()), None)
