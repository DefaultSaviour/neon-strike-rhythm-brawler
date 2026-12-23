"""Cut a fighter's Gemini arms-out drawing into parts with see-through backgrounds, and write their joint anchors.

Each fighter has a folder here holding spread.jpg (Gemini's drawing) and joints.py (where the joints are, and an
outline around each part). The Neon Striker has his own older script (scripts/striker-parts).

Usage (from the project root):
  python scripts/fighter-parts/cut_parts.py babaYaga
Writes public/fighters/<hero>/<part>.png, scripts/fighter-parts/<hero>/parts.json, and src/game/heroParts.ts
(every fighter's parts.json gathered into one file).
Then make the new pictures small: python scripts/fighter-parts/compress.py pieces <hero>
"""
import glob
import importlib.util
import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
hero = sys.argv[1]
spec = importlib.util.spec_from_file_location('joints', os.path.join(HERE, hero, 'joints.py'))
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
J, PARTS = mod.J, mod.PARTS

SHRINK = 3  # Gemini's full-size drawings are about 1850 x 2300: a third is plenty for the screen, and light on phones
img = np.asarray(Image.open(os.path.join(HERE, hero, 'spread.jpg')).convert('RGB')).astype(np.float32)
H, W, _ = img.shape
BG = np.array(getattr(mod, 'BG', (13, 9, 23)), np.float32)
# PATCHES in joints.py paint over something drawn across a limb that the game draws itself (a shield, a spear):
#   ('right', box): copy the column just right of the box across it (a forearm carried on under a shield)
#   ('rows', box): blend each column from the row just above the box to the row just below it (a thin spear)
for mode, (px0, py0, px1, py1) in getattr(mod, 'PATCHES', []):
    if mode == 'right':
        img[py0:py1, px0:px1] = img[py0:py1, px1:px1 + 1]
    elif mode == 'rows':
        above, below = img[py0 - 3], img[py1 + 3]
        t = np.linspace(0, 1, py1 - py0)[:, None, None]
        img[py0:py1, px0:px1] = (above[None] * (1 - t) + below[None] * t)[:, px0:px1]
# SOLID_MASK in joints.py: solid.png (made by tpose.py) says exactly what is part of him in spread.jpg and pieces-far.jpg
SOLID = np.asarray(Image.open(os.path.join(HERE, hero, 'solid.png'))) > 127 if getattr(mod, 'SOLID_MASK', False) else None
SEED = 12  # only pixels this close to the background colour count as true background at a crop's edge
KEY_LO, KEY_HI = 30, 120
out_dir = os.path.join(ROOT, 'public', 'fighters', hero)
os.makedirs(out_dir, exist_ok=True)


def poly_mask(poly, shape=None):
    h, w = shape or (H, W)
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    return np.asarray(m) > 0


_whole = {}


def whole_background(flood, image):
    """GLOBAL_FLOOD in joints.py: the background and glow found once over the whole picture, flooding in from its
    corners. For a fighter drawn with one unbroken outline round the whole body and a fill near the background's
    colour (Baba Yaga's black suit): flooding each part's crop alone leaks in through its cut-open ends."""
    key = (id(image), flood)
    if key not in _whole:
        h, w = image.shape[:2]
        # (.copy(): an image made from an array shares its memory, read-only, and floodfill would quietly do nothing)
        passable = Image.fromarray(((np.abs(image - BG).max(axis=2) < flood) * 255).astype(np.uint8), 'L').copy()
        for corner in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
            if passable.getpixel(corner) == 255:
                ImageDraw.floodfill(passable, corner, 128)
        _whole[key] = (image, np.asarray(passable) == 128)  # (the image kept too, so its id isn't reused)
    return _whole[key][1]


def cut(poly, flood=120, drop_white=False, gain=1.0, drop_red=False, image=None, dim=1.0, solid=None, solid_too=None):
    """RGBA crop of the part inside poly, with the background keyed out (and its glow kept soft).
    `gain` brightens it (a far-side part drawn as a near-side one). `image`: another picture to cut it from.
    `solid`: an outline inside which nothing is background (a dark fill whose drawn line is open somewhere)."""
    image = img if image is None else image
    inside = poly_mask(poly, image.shape[:2])
    ys, xs = np.nonzero(inside)
    x0, x1, y0, y1 = max(0, xs.min() - 2), xs.max() + 3, max(0, ys.min() - 2), ys.max() + 3
    crop = image[y0:y1, x0:x1]
    if gain != 1.0:
        # Only the outline is brightened: the far side's dark fill is much the same as the near side's
        lit = np.clip((np.abs(crop - BG).max(axis=2) - 50) / 50, 0, 1)[..., None]
        crop = np.clip(BG + (crop - BG) * (1 + (gain - 1) * lit), 0, 255)
    if dim != 1.0:
        # 'dim': the whole piece drawn this much darker (a far-side piece made from the near one, keeping its colours)
        crop = BG + (crop - BG) * dim
    keep = inside[y0:y1, x0:x1].copy()
    filled = poly_mask(solid, image.shape[:2])[y0:y1, x0:x1] if solid else None
    if solid_too:
        more = poly_mask(solid_too, image.shape[:2])[y0:y1, x0:x1]
        filled = more if filled is None else filled | more
    if SOLID is not None and SOLID.shape == image.shape[:2]:
        known = SOLID[y0:y1, x0:x1]
        filled = known if filled is None else filled | known
    if drop_white:
        keep &= ~((crop[..., 0] > 205) & (crop[..., 1] > 205) & (crop[..., 2] > 205))
    if drop_red:
        # Something red behind the part that the game draws itself (the Spartan's cape): strongly red, not orange
        keep &= ~((crop[..., 0] > 35) & (crop[..., 1] < 0.5 * crop[..., 0]) & (crop[..., 2] < 0.8 * crop[..., 0]))
    dist = np.abs(crop - BG).max(axis=2)
    h, w = dist.shape
    if SOLID is not None and SOLID.shape == image.shape[:2]:
        return finish(crop, dist, ~filled, keep, x0, y0)
    if getattr(mod, 'GLOBAL_FLOOD', False):
        reached = whole_background(flood, image)[y0:y1, x0:x1]
        if filled is not None:
            reached = reached & ~filled
        return finish(crop, dist, reached, keep, x0, y0)
    # Flood in from outside through dark pixels: what's reached is background or glow; what isn't is the part itself
    # (starting only from true background, so a part cut open where it meets its neighbour doesn't leak)
    passable = dist < flood
    seed = dist < SEED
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
    if filled is not None:
        passable &= ~filled
    # CLOSE_GAPS in joints.py: breaks in the outline up to this wide (picture pixels) don't let the background in
    gaps = getattr(mod, 'CLOSE_GAPS', 0)
    shut = None
    if gaps:
        import cv2
        ring = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (gaps | 1, gaps | 1))
        pad = cv2.copyMakeBorder((~passable).astype(np.uint8), gaps, gaps, gaps, gaps, cv2.BORDER_CONSTANT, value=0)
        shut = (cv2.morphologyEx(pad, cv2.MORPH_CLOSE, ring)[gaps:-gaps, gaps:-gaps] > 0) & passable
        passable &= ~shut
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and passable[ny, nx] and not reached[ny, nx]:
                reached[ny, nx] = True
                q.append((ny, nx))
    if shut is not None:
        # (the corners that closing shut off: plain background joined to the outside is background after all)
        import cv2
        plain = shut & (dist < 15)
        grown = reached.astype(np.uint8)
        for _ in range(gaps):
            more = (cv2.dilate(grown, np.ones((3, 3), np.uint8)) > 0) & (plain | reached)
            if (more == (grown > 0)).all():
                break
            grown = more.astype(np.uint8)
        reached = grown > 0
    return finish(crop, dist, reached, keep, x0, y0)


def finish(crop, dist, reached, keep, x0, y0):
    """The crop with what the flood reached keyed out softly (glow) and everything outside the outline dropped."""
    alpha = np.where(reached, np.clip((dist - KEY_LO) / (KEY_HI - KEY_LO), 0, 1), 1.0)
    alpha = np.where(keep, alpha, 0.0)
    # Un-mix the background out of the soft glow so it isn't dark-edged over other parts
    a = np.maximum(alpha, 1e-3)[..., None]
    rgb = np.clip(BG + (crop - BG) / a, 0, 255)
    im = Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')
    im = im.resize((max(1, im.width // SHRINK), max(1, im.height // SHRINK)), Image.LANCZOS)
    return im, (x0, y0)


def round_end(im, a, b, r):
    """'round_a' in a part's options: give a sleeve drawn with a square shoulder end a round one, so it turns cleanly
    about joint `a` (set half a sleeve-width in from the end): beyond `a` only a half circle of radius `r` is kept, and
    a neon line in the part's own outline colour (with a soft glow) is drawn round it. All in the cut picture's pixels."""
    px = np.asarray(im).astype(np.float32).copy()
    h, w = px.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    u = np.array(b, np.float32) - np.array(a, np.float32)
    u /= np.linalg.norm(u) or 1
    along = (xs - a[0]) * u[0] + (ys - a[1]) * u[1]
    dist = np.hypot(xs - a[0], ys - a[1])
    behind = along < 0
    # The outline colour: the part's brightest neon cyan (not its white or cream cloth)
    cyan = (px[..., 3] > 200) & (px[..., 1] > px[..., 0] + 40) & (px[..., 2] > px[..., 0] + 40)
    bright = px[..., :3].max(axis=2)
    pick = cyan & (bright >= np.percentile(bright[cyan], 90))
    line = np.median(px[pick][:, :3], axis=0)
    width = max(2.5, r * 0.12)
    px[behind & (dist > r), 3] = 0
    ring = behind & (dist <= r) & (dist > r - width)
    px[ring, :3] = line
    px[ring, 3] = 255
    glow = behind & (dist > r) & (dist < r + width * 1.5)
    px[glow, :3] = line
    px[glow, 3] = np.maximum(px[glow, 3], 150 * (1 - (dist[glow] - r) / (width * 1.5)))
    return Image.fromarray(np.clip(px, 0, 255).astype(np.uint8), 'RGBA')


def capsule(im, a, b, both=True, ink=False, radius=None):
    """CAPSULE_ARMS in joints.py: make an arm cut from the full-body picture into a clean piece like Baba Yaga's (which
    Gemini drew on its own), so it turns cleanly at any angle. An upper arm (`both`) becomes a capsule as wide as its
    sleeve with round ends centred on the shoulder and the elbow; a forearm only gets a round elbow end (it goes under
    the upper arm's). Gaps inside are filled with the sleeve's colour, anything outside is dropped (square ends, bits
    of chest cut along with the arm), and a neon line in the part's own outline colour runs round the new edge."""
    px = np.asarray(im).astype(np.float32).copy()
    h, w = px.shape[:2]
    ys, xs = np.mgrid[0:h, 0:w]
    a = np.array(a, np.float32)
    b = np.array(b, np.float32)
    L = float(np.linalg.norm(b - a)) or 1.0
    u = (b - a) / L
    along = (xs - a[0]) * u[0] + (ys - a[1]) * u[1]
    across = -(xs - a[0]) * u[1] + (ys - a[1]) * u[0]
    solid = px[..., 3] > 200
    # The sleeve's half width: its solid extent across the bone, measured along the middle of the upper arm (the
    # forearm's near the elbow, before the hand)
    lo, hi = (0.3, 0.7) if both else (0.12, 0.45)
    halves = []
    for t in np.linspace(lo, hi, 9):
        strip = solid & (np.abs(along - t * L) < 1.0)
        if strip.any():
            v = across[strip]
            halves.append((v.max() - v.min()) / 2)
    r = float(np.median(halves)) if halves else 10.0
    if radius:
        r = radius  # (a round end of a set size: the limb's own width at the joint, not further along it)
    if both:
        tt = np.clip(along, 0, L)
        dist = np.hypot(xs - (a[0] + u[0] * tt), ys - (a[1] + u[1] * tt))
        inside = dist <= r
    else:
        dist = np.where(along < 0, np.hypot(xs - a[0], ys - a[1]), 0.0)
        inside = (along >= 0) | (dist <= r)
    # The outline colour: the part's brightest neon cyan; the fill: the sleeve's own middle
    cyan = solid & (px[..., 1] > px[..., 0] + 40) & (px[..., 2] > px[..., 0] + 40)
    bright = px[..., :3].max(axis=2)
    line = np.median(px[cyan & (bright >= np.percentile(bright[cyan], 90))][:, :3], axis=0) if cyan.any() else np.array([0, 243, 255], np.float32)
    # (a forearm's fill is taken right beside the elbow: further down there may be a cuff or wrist tape)
    f0, f1 = (lo, hi) if both else (0.02, 0.15)
    mid = solid & ~cyan & (np.abs(across) < r * 0.5) & (along > L * f0) & (along < L * f1)
    fill = np.median(px[mid][:, :3], axis=0) if mid.any() else px[solid][:, :3].mean(axis=0)
    # (a forearm's gaps are only filled in its new round end, not round its hand, and just past it: a piece whose top was
    # hidden under its neighbour, a shin under its thigh's knee end, starts a little way past the joint)
    gap = inside & (px[..., 3] < 250) & (True if both else ((along < 0) | ((along < L * 0.3) & (np.abs(across) <= r))))
    px[gap, :3] = px[gap, :3] * (px[gap, 3:4] / 255) + fill * (1 - px[gap, 3:4] / 255)
    px[gap, 3] = 255
    width = max(2.5, r * 0.16)
    if both:
        ring = inside & (dist > r - width)
    else:
        ring = (along < 0) & inside & (dist > r - width)
    px[~inside, 3] = 0
    if ink:
        # INK_JOINTS in joints.py: the new round end gets a thin dark ink line like the drawing's own inner lines, not a
        # glowing neon ring (a knee in tights, say, where a cyan ring looked like a mannequin joint)
        thin = ring & (dist > r - max(1.5, width * 0.45))
        px[thin, :3] = np.array(BG, np.float32) * 1.5
        px[thin, 3] = 255
        return Image.fromarray(np.clip(px, 0, 255).astype(np.uint8), 'RGBA')
    px[ring, :3] = line
    px[ring, 3] = 255
    glow = (dist > r) & (dist < r + width * 1.6) & ((along < 0) if not both else True)
    px[glow, :3] = line
    px[glow, 3] = np.maximum(px[glow, 3], 150 * (1 - (dist[glow] - r) / (width * 1.6)))
    return Image.fromarray(np.clip(px, 0, 255).astype(np.uint8), 'RGBA')


def rim(im, at, reach):
    """'rim_a' in a part's options: the outline the rest of the limb has (a thin dark ink line, then the part's own cyan
    neon with its glow) drawn round the part's own edge within `reach` of point `at`, hugging its drawn shape: a shoulder
    cut along its drawn line, whose ink line the background key took. Where the part already has its outline (its soft
    glow), nothing is added."""
    from PIL import ImageFilter
    px = np.asarray(im).astype(np.float32).copy()
    h, w = px.shape[:2]
    solid = px[..., 3] > 200
    cyan = solid & (px[..., 1] > px[..., 0] + 40) & (px[..., 2] > px[..., 0] + 40)
    # (the part's existing neon and its glow: left as it is)
    filled = solid | ((px[..., 3] > 30) & (px[..., 1] > px[..., 0] + 40) & (px[..., 2] > px[..., 0] + 40))
    bright = px[..., :3].max(axis=2)
    line = np.median(px[cyan & (bright >= np.percentile(bright[cyan], 90))][:, :3], axis=0) if cyan.any() else np.array([0, 243, 255], np.float32)
    ys, xs = np.mgrid[0:h, 0:w]
    near = (np.hypot(xs - at[0], ys - at[1]) < reach) & ~filled
    m = Image.fromarray((solid * 255).astype(np.uint8), 'L')
    grow = lambda r: np.asarray(m.filter(ImageFilter.MaxFilter(2 * r + 1))) > 0
    t = max(2, round(min(w, h) * 0.03))
    ink, ring, glow = grow(1), grow(1 + t), grow(1 + 2 * t)
    px[near & ink, :3] = np.array(BG, np.float32) * 1.5
    px[near & ink, 3] = 255
    r = near & ring & ~ink
    px[r, :3] = line
    px[r, 3] = 255
    g = near & glow & ~ring
    px[g, :3] = line
    px[g, 3] = 110
    return Image.fromarray(np.clip(px, 0, 255).astype(np.uint8), 'RGBA')


def arc_outline(image, cx, cy, r, a0, a1):
    """'arc' in a part's options: (cx, cy, r, from, to degrees) in the picture. Gives a limb end that was drawn against
    the body (a shoulder) the same outline as the rest of the limb, on its own drawn curve: a circle of radius r round
    (cx, cy), between those angles, gets the dark ink line, then the cyan neon tube and its glow, and everything past
    them becomes background (so it cuts cleanly). Returns a copy of the picture."""
    out = image.copy()
    h, w = out.shape[:2]
    x0, x1, y0, y1 = int(cx - r - 60), int(cx + r + 60), int(cy - r - 60), int(cy + r + 60)
    ys, xs = np.mgrid[y0:y1, x0:x1]
    d = np.hypot(xs - cx, ys - cy)
    ang = np.degrees(np.arctan2(ys - cy, xs - cx))
    sector = (ang >= a0) & (ang <= a1)
    region = out[y0:y1, x0:x1]
    # the neon colour: the picture's own brightest cyan
    tube_px = (region[..., 0] < 120) & (region[..., 1] > 190) & (region[..., 2] > 190)
    line = np.median(region[tube_px], axis=0) if tube_px.any() else np.array([0, 243, 255], np.float32)
    ink, tube, glow = 5.0, 9.0, 14.0
    bg = np.array(BG, np.float32)
    def smooth(lo, hi):  # 1 inside [lo, hi], fading over a pixel at each edge (anti-aliased)
        return np.clip(np.minimum(d - lo + 0.5, hi - d + 0.5), 0, 1)[..., None]
    past = sector & (d > r + ink + tube)
    region[past] = bg
    t = np.clip((d - r - ink - tube) / glow, 0, 1)[..., None]
    g = sector[..., None] & (d[..., None] > r + ink + tube)
    region[:] = np.where(g, bg + (line - bg) * (1 - t) * 0.55, region)
    k = smooth(r - ink / 2, r + ink / 2) * sector[..., None]
    region[:] = region * (1 - k) + bg * 1.6 * k
    c = smooth(r + ink / 2, r + ink / 2 + tube) * sector[..., None]
    region[:] = region * (1 - c) + line * c
    return out


def local(p, origin):
    return [round((p[0] - origin[0]) / SHRINK, 2), round((p[1] - origin[1]) / SHRINK, 2)]


def brightness(poly):
    """How bright a part's neon outline is: its brightest pixels' distance from the background."""
    m = poly_mask(poly)
    return float(np.percentile(np.abs(img[m] - BG).max(axis=1), 99))


def squeeze_across(image, a, b, f):
    """The picture scaled by f across the line through a and b (toward it), unchanged along it."""
    ux, uy = b[0] - a[0], b[1] - a[1]
    n = (ux * ux + uy * uy) ** 0.5
    ux, uy = ux / n, uy / n
    nx, ny = -uy, ux
    # For each output pixel p: source = a + ((p-a).u) u + ((p-a).n / f) n, as an affine map (PIL wants output -> input)
    m00 = ux * ux + nx * nx / f
    m01 = ux * uy + nx * ny / f
    m10 = uy * ux + ny * nx / f
    m11 = uy * uy + ny * ny / f
    c0 = a[0] - m00 * a[0] - m01 * a[1]
    c1 = a[1] - m10 * a[0] - m11 * a[1]
    im = Image.fromarray(np.clip(image, 0, 255).astype(np.uint8))
    out = im.transform(im.size, Image.AFFINE, (m00, m01, c0, m10, m11, c1), resample=Image.BICUBIC, fillcolor=tuple(int(v) for v in BG))
    return np.asarray(out).astype(np.float32)


def no_green(im):
    """NO_GREEN in joints.py: where the cyan outline blends into yellow or gold it goes green, and the game's tier
    colours leave green alone. Each green pixel becomes cyan or yellow, whichever it is nearer to."""
    px = np.asarray(im).astype(int).copy()
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    green = (g > r + 8) & (g > b + 8) & (g > 50)
    cyan = green & (b >= r)
    yellow = green & (b < r)
    red = np.where(cyan, g // 5, np.where(yellow, np.minimum(255, g * 5 // 4), r))
    blue = np.where(cyan, g, np.where(yellow, b // 3, b))
    px[..., 0], px[..., 2] = red, blue
    return Image.fromarray(px.astype(np.uint8), 'RGBA')


def load_src(file, scale, dots=()):
    """Another of the fighter's pictures, resized to the arms-out picture's scale, with Gemini's yellow joint dots
    (`dots`, in its own pixels) painted over with the colour round each one."""
    im = Image.open(os.path.join(HERE, hero, file)).convert('RGB')
    if dots:
        a = np.asarray(im).astype(np.float32).copy()
        ys, xs = np.mgrid[0:a.shape[0], 0:a.shape[1]]
        yellow = (a[..., 0] > 190) & (a[..., 1] > 160) & (a[..., 2] < 120)
        for (x, y) in dots:
            d2 = (xs - x) ** 2 + (ys - y) ** 2
            ring = (d2 > 34 ** 2) & (d2 < 48 ** 2) & ~yellow
            a[(d2 < 34 ** 2) & yellow] = np.median(a[ring], axis=0)
        im = Image.fromarray(a.astype(np.uint8))
    if scale != 1:
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    return np.asarray(im).astype(np.float32)


# A part can come from another picture: 'src': {'file', 'scale' (to the arms-out picture's size), 'a', 'b' (its two
# joints there), and for a torso 'shoulders'}, all in that picture's own pixels. TOP in joints.py lists parts the game
# swaps in for the top combo tier ('topHead', 'topTorso'): name -> (polygon, options with 'src').
data = {}
TOP = getattr(mod, 'TOP', {})
# HANDS in joints.py: forearms the game swaps in while a hand holds something (Baba Yaga's pistol), cut like TOP's
HANDS = getattr(mod, 'HANDS', {})
for name, (a, b, poly, opts) in list(PARTS.items()) + [(n, (None, None, p, o)) for n, (p, o) in list(TOP.items()) + list(HANDS.items())]:
    gain = 1.0
    if opts.get('copy'):
        # Drawn from another part's picture (the far shin's side-on shoe for the near shin, say), brightened to
        # this side of the body: the near thigh is as much brighter than the far thigh as this must be than its copy
        # (keep anything brighter than the outline, a jacket's cream hem say, out of the thighs' outlines; or name
        # another near/far pair to compare with 'gain_from', when the thighs are hidden under an apron say)
        near, far = opts.get('gain_from', ('nearThigh', 'farThigh'))
        a, b, poly, src = PARTS[opts['copy']]
        gain = opts.get('gain') or brightness(PARTS[near][2]) / brightness(PARTS[far][2])  # ('gain': a fixed number)
        opts = {**src, **{k: v for k, v in opts.items() if k != 'copy'}, 'flood': opts.get('flood', 120)}
    src = opts.get('src')
    if src:
        k = src.get('scale', 1)
        sc = lambda pt: (pt[0] * k, pt[1] * k)
        image = load_src(src['file'], k, src.get('dots', ()))
        poly = [sc(pt) for pt in poly]
        pa, pb = sc(src['a']), sc(src['b'])
        if src.get('across'):
            # 'across': the piece made this much thinner (or thicker) across its bone, its length kept (the user
            # asked for the Stallion's thighs 25% thinner; a whole-piece shrink would shorten the leg too)
            image = squeeze_across(image, pa, pb, src['across'])
    else:
        image, pa, pb = None, J[a], J[b]
    if opts.get('arc'):
        image = arc_outline(img if image is None else image, *opts['arc'])
    im, origin = cut(poly, opts.get('flood', 120), opts.get('drop_white', False), gain, opts.get('drop_red', False), image, opts.get('dim', 1.0), opts.get('solid'), opts.get('solid_too'))
    if getattr(mod, 'CAPSULE_ARMS', False) and not src and name in ('nearUpperArm', 'farUpperArm', 'nearForearm', 'farForearm'):
        # (room round the picture for the new round ends and their glow, which reach past where the cut stopped)
        pad = 40
        roomy = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
        roomy.paste(im, (pad, pad))
        origin = (origin[0] - pad * SHRINK, origin[1] - pad * SHRINK)
        im = capsule(roomy, local(pa, origin), local(pb, origin), both=name.endswith('UpperArm'), ink=getattr(mod, 'INK_JOINTS', False))
    elif opts.get('round_top'):
        # 'round_top': a piece from another picture whose top end was hidden under its neighbour there (Gemini's shin
        # under its thigh's rounded knee end): give it a round end on joint `a` so the joint turns cleanly
        pad = 40
        roomy = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
        roomy.paste(im, (pad, pad))
        origin = (origin[0] - pad * SHRINK, origin[1] - pad * SHRINK)
        rt = opts['round_top']
        rr = rt * (src.get('scale', 1) if src else 1) / SHRINK if not isinstance(rt, bool) else None
        im = capsule(roomy, local(pa, origin), local(pb, origin), both=False, ink=getattr(mod, 'INK_JOINTS', False), radius=rr)
    elif getattr(mod, 'CAPSULE_LEGS', False) and not src and name in ('nearThigh', 'farThigh', 'nearShin', 'farShin'):
        # CAPSULE_LEGS: the knee made like the elbow. The thigh gets a round knee end and the shin a round top, both
        # centred on the knee, and the shin goes under the thigh (SHIN_UNDER) so the knee turns cleanly when it bends
        pad = 40
        roomy = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
        roomy.paste(im, (pad, pad))
        origin = (origin[0] - pad * SHRINK, origin[1] - pad * SHRINK)
        ka, kb = local(pa, origin), local(pb, origin)
        ink = getattr(mod, 'INK_JOINTS', False)
        im = capsule(roomy, kb, ka, both=False, ink=ink) if name.endswith('Thigh') else capsule(roomy, ka, kb, both=False, ink=ink)
    elif opts.get('ball_b'):
        # 'ball_b': a round end on joint b as wide as the limb there, its gaps filled with the limb's own colour (like
        # 'round_top' at the other end): an upper arm whose elbow was drawn flat
        pad = 40
        roomy = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
        roomy.paste(im, (pad, pad))
        origin = (origin[0] - pad * SHRINK, origin[1] - pad * SHRINK)
        bb = opts['ball_b']
        rr = bb * (src.get('scale', 1) if src else 1) / SHRINK if not isinstance(bb, bool) else None
        im = capsule(roomy, local(pb, origin), local(pa, origin), both=False, radius=rr)
    elif opts.get('round_a') or opts.get('round_b'):
        # (padded first: the round end's glow reaches past where the cut stopped)
        pad = 20
        roomy = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
        roomy.paste(im, (pad, pad))
        origin = (origin[0] - pad * SHRINK, origin[1] - pad * SHRINK)
        im = roomy
        if opts.get('round_a'):
            im = round_end(im, local(pa, origin), local(pb, origin), opts['round_a'] / SHRINK)
        if opts.get('round_b'):
            # 'round_b': the same round end at joint b (a limb that ends in a ball both ends, the White Swan's upper arm)
            im = round_end(im, local(pb, origin), local(pa, origin), opts['round_b'] / SHRINK)
    if opts.get('rim_a'):
        pad = 12
        roomy = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2), (0, 0, 0, 0))
        roomy.paste(im, (pad, pad))
        origin = (origin[0] - pad * SHRINK, origin[1] - pad * SHRINK)
        im = rim(roomy, local(pa, origin), opts['rim_a'] / SHRINK)
    if getattr(mod, 'NO_GREEN', False):
        im = no_green(im)
    im.save(os.path.join(out_dir, f'{name}.png'))
    data[name] = {'w': im.width, 'h': im.height, 'a': local(pa, origin), 'b': local(pb, origin)}
    if opts.get('mirror'):
        data[name]['mirror'] = True  # drawn flipped across its bone
    if 'points' in opts:
        # named points in the piece (a sword hand's grip and guard), in the cut picture's pixels
        data[name]['points'] = {k: local(sc(v) if src else v, origin) for k, v in opts['points'].items()}
    if 'muzzle' in opts:
        data[name]['muzzle'] = local(sc(opts['muzzle']) if src else opts['muzzle'], origin)  # a gun's barrel end
    if opts.get('squash'):
        data[name]['squash'] = opts['squash']  # never longer than drawn, no shorter than this share of it
    if opts.get('rigid'):
        data[name]['rigid'] = True  # drawn at its own size, only turned (never stretched along its bone)
    if 'cap' in opts:
        data[name]['cap'] = opts['cap']  # how much of its length at each end is a joint end, drawn unstretched
    if name == 'torso':
        # Where the arms hang from the drawn torso (the game's own shoulder joints sit nearer the middle of the body)
        # (SHOULDERS in joints.py can move them onto the jacket: in the arms-out drawing the round
        # shoulder end of each arm sits out beside the body, which looks wrong once he turns side on)
        S = getattr(mod, 'SHOULDERS', {})
        data[name]['nearShoulder'] = local(S.get('nearShoulder', J['nearShoulder']), origin)
        # ('farShoulder': None: no far hang point; the far arm hangs from the pose's own shoulder joint, which the game
        # may set: the Bride's inside arm is a twin of her outside arm, moved along her sword's hilt)
        if S.get('farShoulder', J['farShoulder']) is not None:
            data[name]['farShoulder'] = local(S.get('farShoulder', J['farShoulder']), origin)
        # SCALE in joints.py: how much smaller (or bigger) to draw the fighter across than its torso length says, when
        # Gemini drew its torso short or long for its build (the Bride's came out short, which drew her too big)
        if hasattr(mod, 'SCALE'):
            data[name]['scale'] = mod.SCALE
        # NO_SHOULDER_CAP in joints.py: the upper arms have their own rounded shoulder ends (no static cap over them)
        if getattr(mod, 'NO_SHOULDER_CAP', False):
            data[name]['shoulderCap'] = False
        # FOREARM_UNDER in joints.py: each forearm is drawn before (under) its upper arm, not over it
        if getattr(mod, 'FOREARM_UNDER', False):
            data[name]['forearmUnder'] = True
        # CAPSULE_LEGS in joints.py: each shin is drawn under its thigh (its round top hides under the thigh's knee end)
        if getattr(mod, 'CAPSULE_LEGS', False):
            data[name]['shinUnder'] = True
        # SHOULDER_OVER in joints.py: redraw the jacket's shoulder over the near arm, this far round the near shoulder
        # (picture pixels), so the sleeve comes out from under the jacket
        # NEAR_ARM_SHIFT in joints.py: move the whole near arm (its hang point, elbow and hand) this far across the
        # torso picture, keeping its shape (an arm that sat too far forward on the body)
        # LEGS_UNDER in joints.py: both legs go under the torso (the jacket hangs over the trousers' rounded tops)
        if getattr(mod, 'LEGS_UNDER', False):
            data[name]['legsUnder'] = True
        # NECK in joints.py: where the head's joint a sits on the torso picture, and turns (else on the pose's chest)
        if hasattr(mod, 'NECK'):
            data[name]['neck'] = local(mod.NECK, origin)
        # HEAD_UNDER in joints.py: the near arm is drawn over the head
        if getattr(mod, 'HEAD_UNDER', False):
            data[name]['headUnder'] = True
        # STAND in joints.py: his rigid legs are shorter than the game's, so he is lowered until his feet reach the floor
        if getattr(mod, 'STAND', False):
            data[name]['stand'] = True
        # KEEP_CLOTH in joints.py: only his neon outline takes the combo tier's colour, not his teal clothes
        if getattr(mod, 'KEEP_CLOTH', False):
            data[name]['keepCloth'] = True
        if hasattr(mod, 'NEAR_ARM_SHIFT'):
            data[name]['nearArmShift'] = [round(v / SHRINK, 2) for v in mod.NEAR_ARM_SHIFT]
        if hasattr(mod, 'SHOULDER_OVER'):
            data[name]['nearShoulderOver'] = round(mod.SHOULDER_OVER / SHRINK, 2)
        # SHOULDER_RING in joints.py: the outline of the near arm's round end (this radius) does not cross the chest
        if hasattr(mod, 'SHOULDER_RING'):
            data[name]['nearShoulderRing'] = round(mod.SHOULDER_RING / SHRINK, 2)
        # THIGH_OVER in joints.py: the near thigh, this wide to each side, goes on up over the seat of the trousers with no
        # outline between them. BAG: but not over what is in this circle (a middle and a radius)
        if hasattr(mod, 'THIGH_OVER'):
            data[name]['thighOver'] = round(mod.THIGH_OVER / SHRINK, 2)
        if hasattr(mod, 'BAG'):
            data[name]['bag'] = [*local(mod.BAG[0], origin), round(mod.BAG[1] / SHRINK, 2)]
    # JOINS in joints.py: a limb of the same cloth as the one after it: their outline does not cross the joint between
    # them (the radius of its round end there, picture pixels)
    for limb, radius in getattr(mod, 'JOINS', {}).items():
        if name in ('near' + limb, 'far' + limb):
            data[name]['join'] = round(radius / SHRINK, 2)
    # HEAD_SCALE / TOP_HEAD_SCALE in joints.py: draw the head this much bigger or smaller (heads were drawn at different
    # sizes from fighter to fighter: every head is matched to Baba Yaga's)
    if name == 'head' and hasattr(mod, 'HEAD_SCALE'):
        data[name]['size'] = mod.HEAD_SCALE
    # HEAD_POINTS in joints.py: named points on the head picture the game hangs things from (the Bride's ponytail root)
    if name == 'head' and hasattr(mod, 'HEAD_POINTS'):
        data[name]['points'] = {k: local(v, origin) for k, v in mod.HEAD_POINTS.items()}
    if name == 'topHead' and hasattr(mod, 'TOP_HEAD_SCALE'):
        data[name]['size'] = mod.TOP_HEAD_SCALE
    if name == 'topTorso':
        for side in ('nearShoulder', 'farShoulder'):
            data[name][side] = local(sc(src['shoulders'][side]), origin)
        if 'neck' in src:
            data[name]['neck'] = local(sc(src['neck']), origin)
        # (each leg from its own hip: the enemies seen from the front)
        for side, at in src.get('hips', {}).items():
            data[name][side] = local(sc(at), origin)
        # TOP_SAME_FLAGS in joints.py: the top torso draws its limbs the same way as the torso does (the Stallion's
        # top form has its own limb pieces, built like his normal ones: forearm and shin under, legs under the shorts)
        if getattr(mod, 'TOP_SAME_FLAGS', False):
            # TOP_HEAD_OVER in joints.py: but its head is in front of both arms (a person who faces you)
            for flag in ('shoulderCap', 'forearmUnder', 'shinUnder', 'legsUnder', 'headUnder'):
                if flag in data.get('torso', {}) and not (flag == 'headUnder' and getattr(mod, 'TOP_HEAD_OVER', False)):
                    data[name][flag] = data['torso'][flag]
        if hasattr(mod, 'TOP_SHOULDER_OVER'):
            data[name]['nearShoulderOver'] = round(mod.TOP_SHOULDER_OVER / SHRINK, 2)
    print(name, im.size)
with open(os.path.join(HERE, hero, 'parts.json'), 'w', newline='\n') as f:
    json.dump(data, f, indent=1)

# Gather every fighter's parts into one file for the game
_spec = importlib.util.spec_from_file_location('gather_parts', os.path.join(HERE, 'gather_parts.py'))
_g = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_g)
_g.gather()
