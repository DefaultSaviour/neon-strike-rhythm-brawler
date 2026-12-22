"""Cut the Neon Striker's headband out of Gemini's first drawing of him, with a see-through background. (His body is cut
like every other fighter's: scripts/fighter-parts/striker.)

Usage (from the project root):
  python scripts/striker-parts/cut_parts.py scripts/striker-parts/gemini-spread.jpg public/fighters/striker
Its knot and tip, printed at the end, go in src/game/strikerParts.ts.
"""
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, __file__.rsplit('\\', 1)[0].rsplit('/', 1)[0])
from joints import SCARF, SCARF_POLY  # noqa: E402

src, out_dir = sys.argv[1], sys.argv[2]
SHRINK = 2  # saved at half size: plenty for the screen, lighter on phones
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W, _ = img.shape
BG = np.array([13, 9, 23], np.float32)
FLOOD = 120  # anything darker than this (distance from the background) outside the outlines is glow or background
KEY_LO, KEY_HI = 30, 120


def poly_mask(poly):
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return np.asarray(m) > 0


def cut(poly, keep_pixel=None):
    """RGBA crop of the part inside poly, with the background keyed out (and its glow kept soft)."""
    inside = poly_mask(poly)
    ys, xs = np.nonzero(inside)
    x0, x1, y0, y1 = xs.min() - 2, xs.max() + 3, ys.min() - 2, ys.max() + 3
    x0, y0 = max(0, x0), max(0, y0)
    crop = img[y0:y1, x0:x1]
    ins = inside[y0:y1, x0:x1]
    dist = np.abs(crop - BG).max(axis=2)
    keep = ins.copy()
    if keep_pixel is not None:
        keep &= keep_pixel(crop)
    h, w = dist.shape
    # Flood in from outside through dark pixels: what's reached is background or glow; what isn't is the part itself
    # (starting only from true background, so a part cut open where it meets its neighbour doesn't leak)
    passable = dist < FLOOD
    seed = dist < 25
    reached = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if seed[y, x] and not reached[y, x]:
                reached[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if seed[y, x] and not reached[y, x]:
                reached[y, x] = True
                q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and passable[ny, nx] and not reached[ny, nx]:
                reached[ny, nx] = True
                q.append((ny, nx))
    alpha = np.where(reached, np.clip((dist - KEY_LO) / (KEY_HI - KEY_LO), 0, 1), 1.0)
    alpha = np.where(keep, alpha, 0.0)
    # Un-mix the background out of the soft glow so it isn't dark-edged over other parts
    a = np.maximum(alpha, 1e-3)[..., None]
    rgb = np.clip(BG + (crop - BG) / a, 0, 255)
    rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)
    im = Image.fromarray(rgba, 'RGBA')
    im = im.resize((max(1, im.width // SHRINK), max(1, im.height // SHRINK)), Image.LANCZOS)
    return im, (x0, y0)


def pink(c):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    return (r > g + 22) & (r > 30)


def local(p, origin):
    return [round((p[0] - origin[0]) / SHRINK, 2), round((p[1] - origin[1]) / SHRINK, 2)]


im, origin = cut(SCARF_POLY, pink)
im.save(f'{out_dir}/scarf.png')
print('scarf', im.size, 'a', local(SCARF[0], origin), 'b', local(SCARF[-1], origin))
