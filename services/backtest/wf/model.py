"""مدل احتمال موفقیت سیگنال که فقط از گذشته خودش یاد می‌گیرد.

هدف: احتمال اینکه قیمت قبل از حد ضرر به حد سود ۱ برسد (TP1 پیش از SL).
هر ماه روی سیگنال‌هایی دوباره آموزش می‌بیند که نتیجه‌شان «قبل از شروع همان ماه» معلوم
شده است؛ سیگنالی که هنوز باز است یا بعداً بسته می‌شود در آموزش نیست. پس مدل هیچ‌وقت
از آینده خبر ندارد، ولی هرچه زمان می‌گذرد از اشتباه‌های خودش یاد می‌گیرد.
"""
from __future__ import annotations

import numpy as np

FEATURES = ["technical", "derivatives", "sentiment", "score", "alignment", "regime", "atr_pct", "is_short"]


class Logistic:
    """رگرسیون لجستیک با منظم‌سازی L2 و حل نیوتن؛ بدون وابستگی خارجی."""

    def __init__(self, l2: float = 1.0):
        self.l2 = l2
        self.w: np.ndarray | None = None
        self.mu: np.ndarray | None = None
        self.sd: np.ndarray | None = None

    def fit(self, X: np.ndarray, y: np.ndarray) -> "Logistic":
        self.mu = X.mean(axis=0)
        self.sd = X.std(axis=0) + 1e-9
        Z = np.c_[np.ones(len(X)), (X - self.mu) / self.sd]
        w = np.zeros(Z.shape[1])
        reg = np.eye(Z.shape[1]) * self.l2
        reg[0, 0] = 0.0
        for _ in range(50):
            p = 1 / (1 + np.exp(-Z @ w))
            g = Z.T @ (p - y) + reg @ w
            H = (Z * (p * (1 - p))[:, None]).T @ Z + reg
            step = np.linalg.solve(H, g)
            w -= step
            if np.abs(step).max() < 1e-7:
                break
        self.w = w
        return self

    def predict(self, X: np.ndarray) -> np.ndarray:
        assert self.w is not None
        Z = np.c_[np.ones(len(X)), (X - self.mu) / self.sd]
        return 1 / (1 + np.exp(-Z @ self.w))
