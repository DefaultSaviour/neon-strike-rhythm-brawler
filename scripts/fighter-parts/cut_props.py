"""Cut single props out of Gemini's part sheets: the Drunken Master's dizzy star and bird, the Pro Wrestler's belt,
the White Swan's swan tutu and crown, the Kid's crane and its wing, the Stallion's side of beef, the Bride's petal,
the Disco King's mirror ball, the Scarecrow's post, Saw Face's meat hook, Baba Yaga's coin, pistol
and shotgun, and the Lion's tails.

Like the Little Dragon's dragon (dragon/cut_spirit.py): everything inside a prop's outline comes out solid, and only
its glow fades out by brightness.

Usage (from the project root):
  python scripts/fighter-parts/cut_props.py
Writes public/fighters/<hero>/<prop>.png. The game draws them in src/components/propSprites.ts.
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BG = np.array((13, 9, 23), np.float32)
# hero, picture in that hero's folder here, prop name, crop box (x0, y0, x1, y1), how much to shrink it, and the
# yellow joint dots Gemini marked on it (painted over with the colour round them), and optionally boxes to blank out
# (a neighbouring piece reaching into the crop). The anchors the game hangs each
# prop by are in src/components/propSprites.ts, in the cut picture's pixels: (dot - crop corner) / shrink.
PROPS = [
    ('drunkenMaster', 'final-parts.jpg', 'dizzy-star', (170, 790, 860, 1460), 5, []),
    ('drunkenMaster', 'final-parts.jpg', 'dizzy-bird', (1000, 820, 1700, 1480), 5, []),
    ('proWrestler', 'final-parts.jpg', 'champion-belt', (80, 380, 2650, 1150), 8, []),
    ('ballerina', 'final-parts.jpg', 'swan-tutu', (200, 690, 1700, 1380), 6, [(848, 1023), (967, 1062), (1057, 1034)]),
    ('ballerina', 'final-parts.jpg', 'swan-crown', (720, 160, 1160, 430), 4, [(931, 334)]),
    ('kid', 'final-parts.jpg', 'crane', (100, 90, 990, 2070), 4, [(514, 826), (445, 1279)], [(940, 450, 990, 1500)]),
    ('kid', 'final-parts.jpg', 'crane-wing', (930, 470, 1810, 1420), 4, [(1018, 834)]),
    ('stallion', 'final-parts.jpg', 'side-of-beef', (1070, 120, 1745, 2030), 5, [(1379, 167), (1374, 403)]),
    ('bride', 'final-parts.jpg', 'petal', (1340, 850, 1700, 1200), 6, []),
    ('discoKing', 'final-parts.jpg', 'mirror-ball', (230, 220, 1810, 1810), 6, [(1020, 1025)]),
    ('scarecrow', 'final-parts.jpg', 'post', (1000, 660, 1740, 2200), 5, [(1364, 900)]),
    ('sawFace', 'final-parts.jpg', 'meat-hook', (690, 170, 1020, 2030), 6, [(925, 215)]),
    # Baba Yaga's props
    ('babaYaga', 'flat-props.png', 'coin', (998, 102, 1758, 862), 3, []),
    # (his guns, made flat neon from props.jpg by neon.py)
    ('babaYaga', 'props-new.png', 'pistol', (62, 476, 548, 806), 1, []),
    ('babaYaga', 'props-new.png', 'shotgun', (22, 818, 880, 1046), 1, []),
    # The One's coat skirt (coat.jpg, made flat by neon.py), hung from his waist and swept back behind his legs
    ('theOne', 'coat-new.png', 'coat-tail', (50, 480, 630, 920), 2, []),
    # The Lion's tail, the burning one of his top form and the Tin Man's axe (props.jpg, made flat by neon.py)
    ('lion', 'props-new.png', 'tail', (55, 105, 815, 325), 2, []),
    ('lion', 'props-new.png', 'tail-fire', (55, 370, 815, 706), 2, []),
    ('lion', 'props-new.png', 'axe', (60, 805, 800, 1085), 2, []),
    # The Drunken Master's wine gourd (from his part sheet, K = 3 times as big), hung by its neck
    ('drunkenMaster', 'gourd.jpg', 'gourd', (385 * 3, 578 * 3, 535 * 3, 792 * 3), 3, []),
    # The Bride's ponytail, hung by her hair tie (from her flat drawing, made by neon.py)
    ('bride', 'sheet-new.png', 'ponytail', (30, 122, 424, 356), 1, [], [(419, 120, 430, 360), (330, 326, 430, 360)]),
]


def paint_out_dots(img, dots):
    """Gemini's yellow joint dots, painted over with the colour round each one."""
    if not dots:
        return img
    img = img.copy()
    ys, xs = np.mgrid[0:img.shape[0], 0:img.shape[1]]
    yellow = (img[..., 0] > 190) & (img[..., 1] > 160) & (img[..., 2] < 120)
    for (x, y) in dots:
        d2 = (xs - x) ** 2 + (ys - y) ** 2
        ring = (d2 > 45 ** 2) & (d2 < 60 ** 2) & ~yellow
        img[(d2 < 45 ** 2) & yellow] = np.median(img[ring], axis=0)
    return img


# Props drawn in black (Baba Yaga's guns): their dark ink lines are near the background's colour, so inside the outline
# a dark pixel this close (pixels) to a lit one is kept solid too; wider dark patches (a trigger guard's hole) stay open
INK = {'pistol': 5, 'shotgun': 5, 'coat-tail': -1, 'tail': -1, 'tail-fire': -1, 'axe': -1}


def key(img, box, ink=0):
    x0, y0, x1, y1 = box
    crop = img[y0:y1, x0:x1]
    dist = np.abs(crop - BG).max(axis=2)
    alpha = np.clip((dist - 12) / 150, 0, 1)
    rgb = np.clip(BG + (crop - BG) / np.maximum(alpha, 1e-3)[..., None], 0, 255)
    # Flood in from the crop's edge through background and glow: whatever it can't reach is inside the outline
    passable = np.pad(dist < 110, 1, constant_values=True)
    m = Image.fromarray((passable * 255).astype(np.uint8), 'L').copy()  # (a copy: floodfill can't write to the array's memory)
    ImageDraw.floodfill(m, (0, 0), 128)
    inside = ~(np.asarray(m) == 128)[1:-1, 1:-1]
    solid = inside & (dist > 25)
    if ink < 0:  # (no holes at all in it)
        solid = inside
    elif ink:
        lit = Image.fromarray((solid * 255).astype(np.uint8), 'L').filter(ImageFilter.MaxFilter(2 * ink + 1))
        solid = inside & (np.asarray(lit) > 0)
    rgb[solid] = crop[solid]
    alpha[solid] = 1
    return Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')


for hero, src, name, box, shrink, dots, *erase in PROPS:
    img = np.asarray(Image.open(os.path.join(HERE, hero, src)).convert('RGB')).astype(np.float32)
    for (ex0, ey0, ex1, ey1) in (erase[0] if erase else []):
        img[ey0:ey1, ex0:ex1] = BG
    im = key(paint_out_dots(img, dots), box, INK.get(name, 0))
    im = im.resize((im.width // shrink, im.height // shrink), Image.LANCZOS)
    im.save(os.path.join(ROOT, 'public', 'fighters', hero, f'{name}.png'))
    print(hero, name, im.size)
