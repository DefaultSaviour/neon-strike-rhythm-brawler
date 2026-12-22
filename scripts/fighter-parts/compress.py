"""Make the fighters' pictures small, without a difference anyone can see. Pixel sizes and file names never change.

  pieces    public/fighters/*/*.png: each gets its own palette of 256 colours with alpha (they are flat neon, so that is
            plenty). One that a palette can't match closely keeps all its colours and is only packed better.
  sources   scripts/fighter-parts/*/: Gemini's JPEGs come at quality 100, four times the size of quality 92, which cuts to
            the same pieces. Any PNG is packed better, with every pixel kept.

Both skip what is small already, so running it again changes nothing.

Usage (from the project root), after cut_parts.py and cut_props.py, or when new drawings have been added:
  python scripts/fighter-parts/compress.py pieces [hero ...]
  python scripts/fighter-parts/compress.py sources [hero ...]
"""
import glob
import io
import os
import struct
import sys
import zlib
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
# How far a pixel may move (levels of 255, as drawn: colour times alpha): on average, and all but one in a thousand
MEAN, WORST = 3, 16
# Drawings that neon.py is touchy about: the smallest change in them lets the background into the figure, or keeps it out
# (the hair of the Stallion's top form, the scraps by the Drunken Master's fists). They stay exactly as they came.
KEEP = ('stallion/top-angry.jpg', 'drunkenMaster/detailed.jpg')
QUALITY, QUALITY_SMALL = 92, 95  # (small drawings are made twice as big by neon.py, so they are kept a little better)


def chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data))


def pack(rows, channels, head, extra=b''):
    """The smallest PNG of these rows (h x bytes) out of each way of filtering them."""
    h, n = rows.shape
    x = rows.astype(np.int16)
    left = np.zeros_like(x)
    left[:, channels:] = x[:, :-channels]
    up = np.zeros_like(x)
    up[1:] = x[:-1]
    corner = np.zeros_like(x)
    corner[1:] = left[:-1]
    p = left + up - corner
    da, db, dc = abs(p - left), abs(p - up), abs(p - corner)
    paeth = np.where((da <= db) & (da <= dc), left, np.where(db <= dc, up, corner))
    ways = [(x - guess).astype(np.uint8) for guess in (0, left, up, (left + up) >> 1, paeth)]
    cost = np.stack([np.minimum(w, 256 - w.astype(np.int16)).sum(axis=1) for w in ways])
    choices = [np.full(h, i) for i in range(5)] + [cost.argmin(axis=0)]
    best = None
    for pick in choices:
        raw = np.empty((h, n + 1), np.uint8)
        raw[:, 0] = pick
        for i, w in enumerate(ways):
            raw[pick == i, 1:] = w[pick == i]
        for how in (zlib.Z_DEFAULT_STRATEGY, zlib.Z_FILTERED):
            c = zlib.compressobj(9, zlib.DEFLATED, 15, 9, how)
            z = c.compress(raw.tobytes()) + c.flush()
            if best is None or len(z) < len(best):
                best = z
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', head) + extra + chunk(b'IDAT', best) + chunk(b'IEND', b'')


def as_drawn(rgba):
    return np.dstack([rgba[..., :3] * (rgba[..., 3:] / 255), rgba[..., 3:]]).astype(np.float32)


def neon(rgba):
    """Which colours the game turns into the combo tier's colour: the same rule as recolourCyan in propSprites.ts."""
    red, green, blue = (rgba[..., i].astype(np.float32) for i in range(3))
    with np.errstate(divide='ignore', invalid='ignore'):
        hue = np.where(blue >= green, 180 + 60 * (blue - green) / (blue - red), 180 - 60 * (green - blue) / (green - red))
    return (green > red + 12) & (blue > red + 12) & (hue >= 165) & (hue <= 202)


def placed(colours):
    """Colours (n x 4) as points to match: as drawn, with the neon ones set well apart, so none changes sides."""
    c = colours.astype(np.float32)
    return np.hstack([as_drawn(c[None])[0], np.where(neon(c), 1, 0)[:, None] * np.minimum(c[:, 3:], 60)]).astype(np.float32)


def nearest(points, centres):
    """The nearest centre to each point, and how far it is."""
    which, far = np.empty(len(points), np.int32), np.empty(len(points), np.float32)
    square = (centres ** 2).sum(axis=1)
    for i in range(0, len(points), 20000):
        part = points[i:i + 20000]
        d = (part ** 2).sum(axis=1)[:, None] - 2 * part @ centres.T + square
        which[i:i + 20000] = d.argmin(axis=1)
        far[i:i + 20000] = d.min(axis=1)
    return which, far


def palette_of(colours, counts):
    """256 colours for these (as drawn: colour times alpha, and alpha). The common ones first, then whichever are worst
    served, so a small bright eye isn't lost among the cloth."""
    rng = np.random.default_rng(1)
    if len(colours) <= 256:
        return colours
    weight = np.sqrt(counts).astype(np.float32)
    some = rng.choice(len(colours), min(len(colours), 30000), replace=False, p=weight / weight.sum())
    cv2.setRNGSeed(1)
    _, _, centres = cv2.kmeans(colours[some], 176, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 12, 0.5), 1, cv2.KMEANS_PP_CENTERS)
    _, far = nearest(colours, centres)
    extra = []
    for _ in range(256 - len(centres)):
        i = int(far.argmax())
        extra.append(colours[i])
        far = np.minimum(far, ((colours - colours[i]) ** 2).sum(axis=1))
    centres = np.vstack([centres, extra])
    for _ in range(6):
        which, _ = nearest(colours, centres)
        total = np.bincount(which, weight, 256)
        for c in range(colours.shape[1]):
            centres[:, c] = np.where(total > 0, np.bincount(which, weight * colours[:, c], 256) / np.maximum(total, 1e-6), centres[:, c])
    return centres.astype(np.float32)


def difference(a, b):
    """How far apart two pictures are as drawn: on average where there is anything, and all but one pixel in a thousand."""
    d = np.abs(as_drawn(a) - as_drawn(b)).max(axis=2)
    d = d[(a[..., 3] > 0) | (b[..., 3] > 0)]
    return (float(d.mean()), float(np.percentile(d, 99.9))) if d.size else (0.0, 0.0)


def piece(path):
    was = os.path.getsize(path)
    im = Image.open(path)
    if im.mode != 'RGBA':
        return path, was, was, 'small already', (0, 0)
    a = np.array(im)
    a[a[..., 3] == 0] = 0  # (colour under fully see-through pixels is never seen)
    h, w = a.shape[:2]
    whole = pack(a.reshape(h, -1), 4, struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    seen, back, counts = np.unique(a.reshape(-1, 4), axis=0, return_inverse=True, return_counts=True)
    centres = palette_of(placed(seen), counts)
    alpha = np.clip(np.round(centres[:, 3]), 0, 255)
    rgb = np.where(alpha[:, None] > 0, centres[:, :3] * 255 / np.maximum(centres[:, 3:4], 0.5), 0)
    colours = np.hstack([np.clip(np.round(rgb), 0, 255), alpha[:, None]]).astype(np.uint8)
    # (see-through colours first: a PNG lists alpha only up to the last one that has any)
    colours = colours[np.lexsort((colours[:, 2], colours[:, 1], colours[:, 0], colours[:, 3]))]
    which, _ = nearest(placed(seen), placed(colours))
    index = which[back.ravel()].reshape(h, w).astype(np.uint8)
    off = difference(a.astype(np.float32), colours[index].astype(np.float32))
    clear = int((colours[:, 3] < 255).sum())
    small = pack(index, 1, struct.pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0), chunk(b'PLTE', colours[:, :3].tobytes()) + (chunk(b'tRNS', colours[:clear, 3].tobytes()) if clear else b''))
    data, how = (small, 'palette') if off[0] <= MEAN and off[1] <= WORST else (whole, 'all colours')
    if how == 'all colours':
        assert (np.array(Image.open(io.BytesIO(data)).convert('RGBA')) == a).all()
    else:
        assert (np.array(Image.open(io.BytesIO(data)).convert('RGBA')) == colours[index]).all()
    if len(data) < was:
        write(path, data)
    return path, was, os.path.getsize(path), how, off


def source(path):
    was = os.path.getsize(path)
    if os.path.relpath(path, HERE).replace('\\', '/') in KEEP:
        return path, was, was, 'kept', (0, 0)
    im = Image.open(path)
    if path.endswith('.jpg'):
        # (only one saved at quality 100, or near it: never the same picture twice over)
        if sum(im.quantization[0]) / 64 > 1.6:
            return path, was, was, 'small already', (0, 0)
        out = io.BytesIO()
        im.convert('RGB').save(out, 'JPEG', quality=QUALITY if im.width >= 1200 else QUALITY_SMALL, subsampling=2, optimize=True, progressive=True)
        data, how = out.getvalue(), 'jpeg'
    else:
        if im.mode not in ('L', 'RGB', 'RGBA'):
            return path, was, was, 'left alone', (0, 0)
        a = np.array(im)
        n = 1 if a.ndim == 2 else a.shape[2]
        data = pack(a.reshape(a.shape[0], -1), n, struct.pack('>IIBBBBB', a.shape[1], a.shape[0], 8, {1: 0, 3: 2, 4: 6}[n], 0, 0, 0))
        assert (np.array(Image.open(io.BytesIO(data))) == a).all()
        how = 'packed'
    if len(data) < was * 0.98:
        write(path, data)
    return path, was, os.path.getsize(path), how, (0, 0)


def write(path, data):
    """Swapped in whole, so a stop halfway never leaves half a picture."""
    with open(path + '.tmp', 'wb') as f:
        f.write(data)
    os.replace(path + '.tmp', path)


if __name__ == '__main__':
    what, heroes = sys.argv[1], sys.argv[2:] or ['*']
    if what == 'pieces':
        paths = [p for h in heroes for p in glob.glob(os.path.join(ROOT, 'public', 'fighters', h, '*.png'))]
    elif what == 'sources':
        paths = [p for h in heroes for e in ('jpg', 'png') for p in glob.glob(os.path.join(HERE, h, f'*.{e}'))]
    else:
        sys.exit(__doc__)
    cv2.setNumThreads(1)
    with ProcessPoolExecutor(8) as pool:
        done = list(pool.map(piece if what == 'pieces' else source, paths, chunksize=2))
    for path, was, now, how, off in done:
        print(f'{os.path.relpath(path, ROOT)}  {was // 1000} -> {now // 1000} KB  {how}' + (f'  (off by {off[0]:.2f}, at most {off[1]:.0f})' if off[0] else ''))
    print(f'{len(done)} pictures: {sum(d[1] for d in done) / 1e6:.1f} -> {sum(d[2] for d in done) / 1e6:.1f} MB')
