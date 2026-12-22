"""Helpers for taking a flat Gemini part sheet (its pieces laid out apart, with yellow joint dots) to pieces at its own
size: see drunkenMaster/build_pieces.py. Points are always in the sheet's own pixels; pictures are K times as big, so
cut_parts.py (which keeps a third) gives pieces at the sheet's size."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

K = 3
BG = (12, 10, 22)


def load(path):
    im = Image.open(path).convert('RGB')
    return im.resize((im.width * K, im.height * K), Image.LANCZOS)


def blank(w, h):
    return Image.new('RGB', (w * K, h * K), BG)


def up(points):
    return [(x * K, y * K) for x, y in points]


def mask(size, points):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon(up(points), fill=255)
    return m


def take(src, points, out, dx=0, dy=0):
    """Copy what is inside the outline `points` from src to out, moved by dx, dy."""
    out.paste(src, (dx * K, dy * K), mask(src.size, points))


def disc(im, at, r, colour):
    x, y = at[0] * K, at[1] * K
    ImageDraw.Draw(im).ellipse([x - r * K, y - r * K, x + r * K, y + r * K], fill=colour)


def line(im, points, colour, width, glow=True):
    """A piece of the drawing's own line put back where a joint dot covered it, with its glow."""
    pts = up(points)
    if glow:
        halo = Image.new('L', im.size, 0)
        ImageDraw.Draw(halo).line(pts, fill=110, width=round((width + 6) * K), joint='curve')
        halo = halo.filter(ImageFilter.GaussianBlur(3 * K))
        lit = Image.new('RGB', im.size, tuple(round(b + (c - b) * 0.55) for b, c in zip(BG, colour)))
        im.paste(Image.fromarray(np.maximum(np.asarray(im), np.asarray(Image.composite(lit, Image.new('RGB', im.size, BG), halo)))), (0, 0))
    d = ImageDraw.Draw(im)
    d.line(pts, fill=colour, width=round(width * K), joint='curve')
    for x, y in (pts[0], pts[-1]):
        r = width * K / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=colour)


def across(im, at, along, reach, is_line):
    """Where the limb's two lines cross the line square to `along` (a unit vector) through `at`: the middle between them
    and half the distance, in sheet pixels."""
    a = np.asarray(im).astype(int)
    ux, uy = -along[1], along[0]
    hit = [t for t in np.arange(-reach, reach, 1 / K) if is_line(a[round((at[1] + uy * t) * K), round((at[0] + ux * t) * K)])]
    lo, hi = [t for t in hit if t < 0], [t for t in hit if t > 0]
    m1, m2 = (max(lo) + min(t for t in lo if t > max(lo) - 12)) / 2, (min(hi) + max(t for t in hi if t < min(hi) + 12)) / 2
    mid = (m1 + m2) / 2
    return (at[0] + ux * mid, at[1] + uy * mid), (m2 - m1) / 2


def closed_half(src, at, along, r, out, fill, colour, width, keep, dx=0, dy=0):
    """The part of a limb on one side of a joint (`keep`: +1 further along it, -1 back along it), closed there with a
    round end of radius r in the drawing's own line."""
    S = 2
    x, y = (at[0] + dx) * K, (at[1] + dy) * K
    R = (r + 30) * K
    ball = Image.new('RGB', (round(2 * R) * S, round(2 * R) * S), BG)
    c = R * S
    ring = lambda q: [c - q * K * S, c - q * K * S, c + q * K * S, c + q * K * S]
    halo = Image.new('L', ball.size, 0)
    ImageDraw.Draw(halo).ellipse(ring(r + width / 2 + 3), fill=100)
    ball.paste(Image.new('RGB', ball.size, colour), (0, 0), halo.filter(ImageFilter.GaussianBlur(3 * K * S)))
    ImageDraw.Draw(ball).ellipse(ring(r + width / 2), fill=colour)
    ImageDraw.Draw(ball).ellipse(ring(r - width / 2), fill=fill)
    out.paste(ball.resize((round(2 * R), round(2 * R)), Image.LANCZOS), (round(x - R), round(y - R)))
    ax, ay = along
    far = 2000
    a, b = (at[0] - ay * far, at[1] + ax * far), (at[0] + ay * far, at[1] - ax * far)
    take(src, [a, b, (b[0] + keep * ax * far, b[1] + keep * ay * far), (a[0] + keep * ax * far, a[1] + keep * ay * far)], out, dx, dy)


def relit(im, gain):
    """The same picture with only its bright lines made dimmer (the far side) or brighter; dark fills stay."""
    a = np.asarray(im).astype(np.float32)
    lit = np.clip((np.abs(a - np.array(BG)).max(axis=2) - 50) / 50, 0, 1)[..., None]
    return Image.fromarray(np.clip(a * (1 + (gain - 1) * lit), 0, 255).astype(np.uint8))


def refill(im, seeds, old, new, width=8):
    """A piece's fill changed from old to new, its lines kept: the fill found from the seed points, and the line's inner
    edge blended into the new fill."""
    a = np.asarray(im).astype(np.float32)
    near_fill = Image.fromarray(((np.abs(a - np.array(old)).max(axis=2) < 34) * 255).astype(np.uint8), 'L').copy()
    for x, y in seeds:
        ImageDraw.floodfill(near_fill, (round(x * K), round(y * K)), 128)
    inside = Image.fromarray(((np.asarray(near_fill) == 128) * 255).astype(np.uint8), 'L')
    grown = np.asarray(inside.filter(ImageFilter.MaxFilter(2 * round(width * K / 2) + 1))) > 0
    t = np.clip((a[..., 1] - old[1]) / (205 - old[1]), 0, 1)[..., None]
    out = np.array(new) * (1 - t) + a * t
    a[grown] = out[grown]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
