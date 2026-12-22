"""Cut the Little Dragon's top-form dragon spirit out of Gemini's part sheet (final-parts.jpg): its head (on a curved
neck), a piece of straight body that the game tiles and bends along the coil, and its tail.

Everything inside the dragon's outlines comes out solid (the game bends the body out of many overlapping slices,
and see-through slices would show every overlap as a line); the game makes the whole dragon see-through instead.
Only its glow, and background pockets it encloses (between the whiskers, say), are keyed out by brightness.

Usage (from the project root):
  python scripts/fighter-parts/dragon/cut_spirit.py
Writes public/fighters/dragon/spirit-{head,body,tail}.png. Their anchors (divided by SHRINK) are in
src/components/dragonSpirit.ts.
"""
import os

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
SHRINK = 3
BG = np.array((13, 9, 23), np.float32)
INSIDE = np.array((70, 58, 37), np.float32)  # the dark gold inside of the body
# Gemini marked the joints with yellow dots: painted over with the body's inside colour
DOTS = [(490, 770), (464, 1164), (1396, 1164), (1368, 1544)]
# name: crop box (x0, y0, x1, y1) in final-parts.jpg pixels
PIECES = {
    'head': (360, 100, 1700, 860),  # neck joint at (490, 770)
    'body': (580, 1010, 1280, 1290),  # a run of straight body with no end caps; its middle line is y = 1164
    'tail': (380, 1460, 1460, 2010),  # body joint at (1368, 1544)
}

img = np.asarray(Image.open(os.path.join(HERE, 'final-parts.jpg')).convert('RGB')).astype(np.float32)
H, W, _ = img.shape
ys, xs = np.mgrid[0:H, 0:W]
yellow = (img[..., 0] > 190) & (img[..., 1] > 170) & (img[..., 2] < 110)
for (x, y) in DOTS:
    near = (xs - x) ** 2 + (ys - y) ** 2 < 45 ** 2
    img[near & yellow] = INSIDE

dist = np.abs(img - BG).max(axis=2)
alpha = np.clip((dist - 12) / 150, 0, 1)
a = np.maximum(alpha, 1e-3)[..., None]
rgb = np.clip(BG + (img - BG) / a, 0, 255)
rgba = np.dstack([rgb, alpha * 255]).astype(np.uint8)

out_dir = os.path.join(ROOT, 'public', 'fighters', 'dragon')
for name, (x0, y0, x1, y1) in PIECES.items():
    piece = rgba[y0:y1, x0:x1].copy()
    d = dist[y0:y1, x0:x1]
    # Flood in from the crop's top and bottom edges through background and glow: whatever it can't reach is inside
    # an outline. (Not from its sides: the body's crop cuts the tube open there.)
    passable = np.pad(d < 110, ((1, 1), (0, 0)), constant_values=True)
    m = Image.fromarray((passable * 255).astype(np.uint8), 'L').copy()  # (a copy: floodfill can't write to the array's memory)
    ImageDraw.floodfill(m, (0, 0), 128)
    ImageDraw.floodfill(m, (0, m.height - 1), 128)
    outside = (np.asarray(m) == 128)[1:-1]
    solid = ~outside & (d > 25)  # (not background enclosed by the art)
    piece[solid, :3] = img[y0:y1, x0:x1][solid].astype(np.uint8)
    piece[solid, 3] = 255
    im = Image.fromarray(piece, 'RGBA')
    im = im.resize((im.width // SHRINK, im.height // SHRINK), Image.LANCZOS)
    im.save(os.path.join(out_dir, f'spirit-{name}.png'))
    print(name, im.size, 'origin', (x0, y0))
