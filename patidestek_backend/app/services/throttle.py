"""Kısa sürede çok fazla denemeyi sınırlar. Sayaçlar sunucu belleğindedir."""
import time


class Throttle:
    def __init__(self, limit: int, window_seconds: int, max_keys: int = 10_000):
        self.limit, self.window, self.max_keys = limit, window_seconds, max_keys
        self._hits: dict[object, list[float]] = {}

    def _recent(self, key) -> list[float]:
        oldest = time.monotonic() - self.window
        return [moment for moment in self._hits.get(key, []) if moment > oldest]

    def blocked(self, key) -> bool:
        return len(self._recent(key)) >= self.limit

    def hit(self, key) -> None:
        if len(self._hits) >= self.max_keys:
            for old in [k for k in self._hits if not self._recent(k)] or list(self._hits)[:self.max_keys // 10]:
                self._hits.pop(old, None)
        self._hits[key] = [*self._recent(key), time.monotonic()]

    def clear(self, key=None) -> None:
        if key is None:
            self._hits.clear()
        else:
            self._hits.pop(key, None)


wrong_passwords = Throttle(limit=10, window_seconds=15 * 60)
support_questions = Throttle(limit=40, window_seconds=60 * 60)
