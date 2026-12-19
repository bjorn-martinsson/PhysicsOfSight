"""Built-in test targets: spoke target, eye chart, text sign."""
from __future__ import annotations

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ARCMIN = np.pi / 180 / 60
SLOAN = "CDHKNORSVZ"
CHART_ROWS = [0.1, 0.125, 0.16, 0.2, 0.25, 0.32, 0.4, 0.5, 0.63, 0.8, 1.0, 1.25, 1.6, 2.0]


def _font(px: int):
    for name in ("DejaVuSans-Bold.ttf", "Arial Bold.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            pass
    return ImageFont.load_default()


def spokes(size_px: int = 800, n_pairs: int = 36, supersample: int = 4) -> np.ndarray:
    """Siemens star with n_pairs black/white spoke pairs, on white."""
    n = size_px * supersample
    c = (np.arange(n) - n / 2 + 0.5) / (n / 2)
    x, y = np.meshgrid(c, c)
    phi = np.arctan2(y, x)
    r = np.hypot(x, y)
    black = (np.floor(phi / (2 * np.pi) * 2 * n_pairs) % 2 == 0) & (r <= 0.95)
    img = np.where(black, 0.0, 1.0)
    img = img.reshape(size_px, supersample, size_px, supersample).mean(axis=(1, 3))
    return np.round(img * 255).astype(np.uint8)


def eye_chart(arcmin_per_px: float = 0.35, rows=CHART_ROWS, seed: int = 1):
    """Eye chart where each row's letters are 5 arcmin / (decimal acuity) tall.

    Because the chart is defined in angles, it is correct at any distance:
    physical height = returned angle * distance.
    Returns (uint8 image, total height in radians).
    """
    rng = np.random.default_rng(seed)
    heights = [5.0 / v / arcmin_per_px for v in rows]          # letter height in px
    counts = [min(5, max(1, int(round(v * 10 - 0.0)))) for v in rows]
    label_w = 8 * heights[-1] * 1.6
    W = int(max(n * h * 1.5 for n, h in zip(counts, heights)) + 2 * label_w)
    H = int(heights[0] * 0.5 + sum(h * 1.8 for h in heights))
    img = Image.new("L", (W, H), 255)
    d = ImageDraw.Draw(img)
    label_font = _font(max(9, int(heights[-1] * 1.6)))
    y = heights[0] * 0.5
    for v, h, n in zip(rows, heights, counts):
        f = _font(max(4, int(round(h / 0.73))))  # DejaVu Bold cap height ~0.73 em
        letters = rng.choice(list(SLOAN), n)
        widths = [d.textlength(ch, font=f) for ch in letters]
        x = (W - sum(widths) - (n - 1) * h * 0.5) / 2
        for ch, cw in zip(letters, widths):
            d.text((x, y + h), ch, font=f, fill=0, anchor="ls")
            x += cw + h * 0.5
        d.text((W - heights[-1], y + h), f"{v:g}  (6/{6 / v:.0f})", font=label_font, fill=120, anchor="rs")
        y += h * 1.8
    return np.array(img), H * arcmin_per_px * ARCMIN


def text_sign(text: str, letter_height_m: float, margin_letters: float = 1.0, px_per_letter: int = 40):
    """Black text on white. Returns (uint8 image, physical image height [m])."""
    f = _font(int(px_per_letter / 0.73))
    tmp = ImageDraw.Draw(Image.new("L", (1, 1)))
    lines = text.split("\n")
    w = max(tmp.textlength(l, font=f) for l in lines)
    m = int(px_per_letter * margin_letters)
    line_h = int(px_per_letter * 1.6)
    W, H = int(w + 2 * m), int(len(lines) * line_h + 2 * m - (line_h - px_per_letter))
    img = Image.new("L", (W, H), 255)
    d = ImageDraw.Draw(img)
    for i, l in enumerate(lines):
        d.text((m, m + px_per_letter + i * line_h), l, font=f, fill=0, anchor="ls")
    return np.array(img), H / px_per_letter * letter_height_m
