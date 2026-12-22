"""Gemini's detailed drawing of a fighter (detailed.jpg: arms out, shaded) turned into the game's flat neon: every colour
becomes two or three solid tones, skin becomes dark teal, dark cloth gets lit seams, and the shading goes. The shapes and
lines are all Gemini's.

Usage (from the project root):
  python scripts/fighter-parts/neon.py babaYaga theOne drunkenMaster
Writes sheet-new.png and sheet-mask.png next to each detailed.jpg; then tpose.py and cut_parts.py.
"""
import os
import sys

import cv2
import numpy as np

import enemy_spec

HERE = os.path.dirname(os.path.abspath(__file__))
BG = np.array([12, 10, 22], float)
CYAN = np.array([26, 222, 234], float)
# Each colour's tones, dark to light: (brightness it starts at, colour)
INK = (5, 9, 15)
SKIN = [(0, INK), (72, (17, 66, 80)), (150, (38, 112, 126)), (243, (66, 150, 163))]
WHITE = [(0, INK), (62, (92, 106, 120)), (150, (166, 180, 190)), (196, (236, 243, 247))]
CREAM = [(0, INK), (62, (112, 98, 72)), (128, (190, 172, 130)), (176, (240, 226, 188))]
RED = [(0, INK), (62, (118, 12, 26)), (128, (226, 36, 54))]
GREEN = [(0, INK), (50, (20, 120, 40)), (105, (96, 255, 96))]
# (their hue stays near the outline's, so the tiers' colours take them too)
SUIT = [(0, INK), (27, (10, 32, 38)), (50, (20, 58, 67)), (82, (46, 126, 139)), (150, (146, 228, 236))]
LEATHER = [(0, INK), (30, (9, 28, 33)), (58, (20, 60, 70)), (100, (52, 140, 154)), (165, (156, 232, 240))]
GOLD = [(0, INK), (62, (120, 78, 8)), (120, (214, 150, 16)), (178, (255, 214, 48)), (243, (255, 246, 176))]
PINK = [(0, INK), (62, (120, 24, 78)), (120, (206, 66, 138)), (178, (250, 130, 190)), (240, (255, 196, 226))]
# (tights: paler than a costume's pink)
ROSE = [(0, INK), (62, (112, 70, 96)), (130, (190, 128, 158)), (205, (240, 186, 208)), (248, (255, 232, 240))]
NAVY = [(0, INK), (24, (9, 27, 34)), (52, (15, 48, 58)), (76, (30, 88, 102)), (104, (70, 160, 176))]
ARMOUR = [(0, INK), (30, (10, 34, 42)), (54, (22, 70, 82)), (84, (44, 122, 136)), (122, (92, 190, 204)), (182, (160, 244, 248))]
# (these two go by how green a pixel is: yellow is as red in the shade as in the light)
YELLOW = [(0, INK), (40, (128, 80, 6)), (104, (194, 132, 12)), (148, (236, 180, 16)), (186, (255, 214, 26)), (230, (255, 244, 142))]
BLOND = [(0, INK), (44, (112, 76, 32)), (98, (186, 138, 66)), (150, (232, 192, 104)), (196, (250, 222, 142)), (228, (255, 244, 200))]
FAIR = [(0, INK), (66, (126, 66, 56)), (146, (208, 136, 110)), (212, (246, 188, 158)), (250, (255, 218, 194))]
TAN = [(0, INK), (66, (104, 54, 40)), (140, (176, 108, 78)), (206, (222, 158, 120)), (248, (250, 204, 166))]
BROWN = [(0, INK), (48, (74, 36, 24)), (104, (128, 70, 42)), (168, (170, 100, 62)), (218, (212, 142, 96))]
BRONZE = [(0, INK), (32, (84, 50, 16)), (70, (150, 98, 28)), (110, (206, 146, 46)), (158, (250, 208, 108))]
BOOTS = [(0, (6, 8, 13)), (34, (22, 27, 35)), (66, (52, 60, 72)), (110, (108, 120, 134))]
APRON = [(0, INK), (62, (84, 56, 30)), (112, (136, 100, 60)), (158, (204, 178, 130)), (204, (240, 222, 178))]
ORANGE = [(0, INK), (72, (150, 60, 8)), (150, (232, 106, 18)), (228, (255, 156, 54))]
STEEL = [(0, INK), (48, (66, 78, 90)), (104, (134, 148, 160)), (164, (194, 207, 216)), (222, (244, 250, 252))]
# (the next ones go by how green a pixel is, like YELLOW)
FUR = [(0, INK), (38, (124, 62, 26)), (84, (192, 116, 44)), (128, (232, 166, 66)), (178, (255, 208, 112))]
CREAMY = [(0, INK), (52, (146, 98, 64)), (112, (204, 164, 116)), (166, (240, 214, 160)), (212, (255, 240, 204))]
MANE = [(0, INK), (28, (84, 34, 16)), (60, (136, 60, 28)), (94, (180, 92, 42)), (134, (216, 132, 66))]
FLAME = [(0, INK), (30, (150, 28, 14)), (66, (230, 70, 22)), (118, (250, 136, 28)), (172, (255, 206, 56)), (226, (255, 244, 150))]
STRAW = [(0, INK), (40, (100, 62, 22)), (84, (172, 120, 44)), (130, (224, 178, 82)), (182, (255, 226, 144))]
SACK = [(0, INK), (46, (108, 70, 36)), (88, (164, 116, 62)), (128, (204, 158, 96)), (180, (238, 204, 146))]
BRAIN = [(0, INK), (34, (120, 24, 70)), (74, (206, 70, 130)), (112, (244, 130, 176)), (176, (255, 200, 224))]
# (and these by the brightest colour)
# (bluer than the outline, so the tiers leave it blue)
DENIM = [(0, INK), (40, (18, 40, 62)), (72, (32, 70, 106)), (108, (64, 114, 162)), (156, (122, 172, 222))]
PATCH = [(0, INK), (60, (104, 42, 44)), (110, (170, 78, 72)), (164, (212, 124, 112))]
LEATHERY = [(0, INK), (44, (70, 40, 24)), (84, (118, 72, 44)), (126, (164, 110, 72)), (180, (216, 180, 140))]
GLOW = [(0, INK), (60, (120, 12, 18)), (130, (226, 32, 40)), (236, (255, 96, 80))]
# (the enemies' own colours: each one stays the colour of its sound, see enemyStyles.ts)
IRON_RED = [(0, INK), (40, (52, 6, 16)), (84, (104, 10, 28)), (128, (158, 18, 42)), (176, (226, 62, 78))]
IRON = [(0, INK), (40, (44, 38, 48)), (74, (88, 82, 94)), (116, (146, 142, 154)), (170, (214, 212, 222))]
# (Gemini drew every enemy in the Titan's brick red, so its own cyan outline could be told from the body: each gets its
# colour here. The hare's and the eagle's lie in the outline's hue on purpose: the yellow Volt Runner boss is the hare)
def body(*colours):
    return [(0, INK), *zip((40, 84, 128, 176), colours)]


ROSE_IRON = body((54, 8, 26), (108, 18, 46), (160, 32, 66), (226, 84, 112))
AMBER_IRON = body((66, 24, 6), (134, 50, 12), (198, 82, 24), (255, 148, 80))
VIOLET_IRON = body((34, 14, 66), (66, 30, 130), (104, 54, 190), (170, 118, 250))
ORCHID_IRON = body((60, 12, 74), (116, 26, 142), (170, 48, 204), (232, 122, 255))
PINK_IRON = body((62, 8, 50), (118, 20, 94), (172, 36, 140), (244, 108, 208))
CYAN_IRON = body((4, 34, 42), (8, 66, 78), (13, 106, 122), (76, 200, 216))
MINT_IRON = body((5, 44, 30), (10, 86, 60), (22, 134, 94), (96, 222, 172))
ICE_IRON = body((40, 62, 76), (82, 116, 134), (136, 176, 196), (222, 244, 252))
LIME = [(0, INK), (60, (60, 110, 10)), (130, (136, 210, 30)), (190, (200, 255, 80)), (235, (244, 255, 190))]
AQUA = [(0, INK), (60, (6, 90, 110)), (130, (40, 190, 214)), (190, (130, 240, 252)), (235, (232, 255, 255))]
IVORY = [(0, INK), (62, (120, 92, 84)), (124, (206, 178, 160)), (176, (255, 236, 220))]
GREENISH = ('YELLOW', 'BLOND', 'BRONZE', 'FUR', 'CREAMY', 'MANE', 'FLAME', 'STRAW', 'SACK', 'BRAIN')
# (his guns, drawn nearly black: lifted so they read on the dark stages)
GUNMETAL = [(0, INK), (34, (62, 74, 88)), (56, (122, 136, 150)), (82, (184, 198, 208)), (118, (242, 248, 251))]
GRIPS = [(0, INK), (34, (30, 34, 44)), (56, (56, 62, 76)), (82, (98, 108, 124)), (118, (156, 168, 182))]
WOOD = [(0, INK), (34, (92, 52, 24)), (56, (146, 90, 44)), (82, (192, 128, 68)), (118, (236, 182, 112))]
BROWN_HAIR = [(0, INK), (34, (62, 32, 18)), (84, (112, 62, 32)), (130, (156, 96, 54))]
STRIPE = [(0, (6, 8, 13)), (44, (33, 35, 43)), (96, (86, 92, 102)), (152, (112, 222, 230))]
HAIR = [(0, INK), (46, (13, 34, 44)), (92, (40, 104, 122)), (160, (150, 226, 236))]
TEAL = [(0, INK), (30, (7, 32, 38)), (64, (12, 52, 61)), (98, (22, 84, 96))]


def tones(v, ramp, soft=5):
    out = np.zeros(v.shape + (3,)) + np.array(ramp[0][1], float)
    for at, colour in ramp[1:]:
        t = np.clip((v - at + soft) / (2 * soft), 0, 1)[..., None]
        out = out * (1 - t) + np.array(colour, float) * t
    return out


def flat(hero, cloth, warm, pale=(), own_edge=False, bare=None, src='detailed.jpg', out_name='sheet', gold=(), pink=(),
         rose=(), hair=(), visor=(), glass=(), skins=SKIN, plain_skin=False, no_red=False, walls=(), ink=(),
         suit=False, blond=(), lens=GOLD, stubble=(), skin_in=(), red_in=(), bronze=(), brown=(), full=False, areas=(), warm_edge=0):
    """`cloth`: the tones for his dark clothes. `warm`: what pale warm colours are ('skin' or, in these boxes, cream).
    `pale`: boxes where white is his skin. `own_edge`: his outline is broken in the drawing, so it is drawn new round him.
    `bare`: his chest, all skin. `gold`, `pink`, `rose` (tights), `hair`: boxes where that colour is itself, not skin or
    cloth. `visor`: all of it glows gold. `glass`: the same, red in it too. `suit`: he wears yellow; `stubble`: skin with a beard's shadow. `red_in`, `skin_in`: the only places with red, with skin (a deep shadow on skin, or
    warm light on his clothes, is not). `bronze`: armour, whose own outline glows gold or red. `brown`: his hair. `warm_edge`: he has edges with no cyan
    outline (straw), at least this red. `areas`: (tones, which pixels, places) for
    any other colour, over all the rest. `full`: saved at the
    drawing's full size, no mask. `blond`: where his hair is; `lens`: his glasses' tones (None: as drawn). `no_red`: nothing on him is red. `walls`: lines that close a gap in his
    outline. `ink`: boxes where outline drawn across him is plain ink. `skins`: his skin's tones. `plain_skin`: no warm-coloured skin is too dark to be skin."""
    im = cv2.cvtColor(cv2.imread(os.path.join(HERE, hero, src)), cv2.COLOR_BGR2RGB)
    if im.shape[1] < 1200:
        # (a picture saved at half size)
        im = cv2.resize(im, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
    a = im
    for _ in range(3):
        a = cv2.bilateralFilter(a, 9, 34, 6)
    a = cv2.medianBlur(a, 5).astype(float)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    top, low = a.max(axis=2), a.min(axis=2)
    h, w = r.shape
    raw = im.astype(float)
    # The figure: everything inside its neon outline (bright on his near side, dim on his far one)
    line = (np.minimum(raw[..., 1], raw[..., 2]) > 95) & (raw[..., 0] < 0.55 * raw[..., 1])
    lit_cloth = (raw.max(axis=2) > 58) & (raw[..., 0] > 0.42 * raw[..., 1]) if warm_edge else False
    wall = (line | lit_cloth | ((raw[..., 0] > raw[..., 2] + 14) & (raw[..., 0] > (warm_edge or 74))) if bronze or warm_edge else line).astype(np.uint8)
    for p, q in walls:
        cv2.line(wall, p, q, 1, 9)
    shut = cv2.morphologyEx(wall, cv2.MORPH_CLOSE, np.ones((13, 13) if bronze else (7, 7), np.uint8))
    free = (shut == 0).astype(np.uint8)
    cv2.floodFill(free, np.zeros((h + 2, w + 2), np.uint8), (2, 2), 2)
    outside = free == 2
    n = cv2.connectedComponentsWithStats((~outside).astype(np.uint8))
    keep = np.isin(n[1], [i for i in range(1, n[0]) if n[2][i][4] > 3000])
    outside = ~keep
    near_edge = cv2.dilate(outside.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0
    neon = line & near_edge & keep
    inked = np.zeros_like(neon)
    for x0, y0, x1, y1 in ink:
        inked[y0:y1, x0:x1] = neon[y0:y1, x0:x1]
    neon = neon & ~inked
    inside = keep & ~neon
    if own_edge:
        ground = np.median(raw[:200, :200].reshape(-1, 3), axis=0)
        soft = cv2.GaussianBlur(raw, (5, 5), 0)
        free = (np.abs(soft - ground).max(axis=2) < 7).astype(np.uint8)
        cv2.floodFill(free, np.zeros((h + 2, w + 2), np.uint8), (2, 2), 2)
        # (the old outline and its glow lie between the background and him: they go too)
        old = (np.minimum(raw[..., 1], raw[..., 2]) > 120) & (raw[..., 0] < 0.5 * raw[..., 1])
        out = free == 2
        depth = cv2.distanceTransform((~out).astype(np.uint8), cv2.DIST_L2, 5)
        old &= depth < 34
        to_old, label = cv2.distanceTransformWithLabels((~old).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        # (how deep the piece of old outline nearest to each pixel lies: less deep than that is its outer glow)
        depths = np.zeros(label.max() + 1)
        depths[label[old]] = depth[old]
        out |= old | ((to_old < 26) & (depth <= depths[label] + 1))
        keep = cv2.morphologyEx((~out).astype(np.uint8), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
        n = cv2.connectedComponentsWithStats(keep)
        keep = n[1] == 1 + int(np.argmax(n[2][1:, 4]))
        holes = cv2.connectedComponentsWithStats((~keep).astype(np.uint8))
        keep |= np.isin(holes[1], [i for i in range(1, holes[0]) if holes[2][i][4] < 4000])
        keep = cv2.GaussianBlur(keep.astype(np.float32), (0, 0), 3.5) > 0.5
        ring = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        neon = (cv2.dilate(keep.astype(np.uint8), ring) > 0) & ~(cv2.erode(keep.astype(np.uint8), ring) > 0)
        keep = keep | neon
        outside, inside = ~keep, keep & ~neon
    sat = top - low
    red = inside & (r > 52) & (g < 0.5 * r) & (b < 0.62 * r)
    if no_red:
        red[:] = False
    if red_in:
        red &= cv2.fillPoly(np.zeros((h, w), np.uint8), [np.array(q, np.int32) for q in red_in], 1) > 0
    green = inside & (g > r * 1.35) & (g > b * 1.35) & (g > 60)
    skin = inside & (r - b > 26) & (g > 0.5 * r) & (r > 95) & ~red
    white = inside & (low > 128) & (sat < 42) & ~skin
    cream = np.zeros_like(red)
    for x0, y0, x1, y1 in warm:
        box = np.zeros_like(red)
        box[y0:y1, x0:x1] = True
        cream |= box & inside & (r - b > 14) & (r - b < 78) & (g > 0.78 * r) & (r > 110)
    if bare:
        cream &= cv2.fillPoly(np.zeros((h, w), np.uint8), [np.array(bare, np.int32)], 1) == 0
    skin &= ~cream
    white &= ~cream
    for x0, y0, x1, y1 in pale:
        skin[y0:y1, x0:x1] |= white[y0:y1, x0:x1] | (inside & (top > 95) & ~green & ~red)[y0:y1, x0:x1]
        white[y0:y1, x0:x1] = False
    if skin_in:
        skin &= cv2.fillPoly(np.zeros((h, w), np.uint8), [np.array(q, np.int32) for q in skin_in], 1) > 0
    for poly in stubble:
        area = cv2.fillPoly(np.zeros((h, w), np.uint8), [np.array(poly, np.int32)], 1) > 0
        skin |= area & inside & (top > 58)
    if plain_skin:
        skin |= inside & (r - b > 18) & (r > 40) & (r > 1.25 * b) & ~red & ~cream & ~white
    more = []
    hue = {'gold': (b < 0.5 * r) & (g > 0.66 * r) & (r > 60), 'visor': (top > 45) & ~red, 'glass': top > 45, 'pink': (r - g > 28) & (b > 0.9 * g) & (r > 60), 'rose': top > 70, 'hair': np.ones_like(red), 'bronze': ~red, 'brown': (r > 34) & (r < 175) & (r - b > 14)}
    for name, boxes, ramp in (('gold', gold, GOLD), ('visor', visor, GOLD), ('glass', glass, lens), ('pink', pink, PINK), ('rose', rose, ROSE), ('bronze', bronze, BRONZE), ('brown', brown, BROWN_HAIR), ('hair', hair, HAIR)):
        area = np.zeros((h, w), np.uint8)
        for box in boxes:
            if len(box) == 4 and not hasattr(box[0], '__len__'):
                area[box[1]:box[3], box[0]:box[2]] = 1
            else:
                cv2.fillPoly(area, [np.array(box, np.int32)], 1)
        m = (area > 0) & inside & hue[name] & (top > 24)
        for other in (red, skin, white, cream, green):
            other &= ~m
        more.append((m, ramp))
    # A yellow suit and blond hair (skin is much less yellow than either)
    yellow = inside & (g - b > 0.2 * r) & (r > 60)
    if suit:
        area = np.zeros((h, w), np.uint8)
        for poly in blond:
            cv2.fillPoly(area, [np.array(poly, np.int32)], 1)
        glassy = more[2][0] if glass else np.zeros_like(red)
        fair = (area > 0) & inside & (g - b > 0.15 * r) & (r > 60) & ~glassy
        yellow &= ~fair & ~glassy
        for m, ramp in ((fair, BLOND), (yellow, YELLOW)):
            for other in (red, skin, white, cream, green):
                other &= ~m
            more.append((m, ramp))
    dark = inside & ~(red | green | skin | white | cream) & (top > 24)
    for m, _ in more:
        dark &= ~m
    which_ones = {'all': top > 24, 'warm': (r - b > 10) & (r > 46), 'strong': (r - b > 62) & (r > 80), 'grey': (sat < 46) & (top > 24), 'dull': (sat < 0.27 * top) & (top > 24), 'lamp': (r > 190) & (g > 0.6 * r) & (r - b > 126), 'bone': (r > 112) & (g > 0.78 * r) & (b > 0.52 * r) & (r - b > 16) & (sat > 0.1 * top), 'shine': (low > 205), 'blue': (b > r + 8) & (top > 24), 'pale': (b > 0.47 * r) & (r - b > 6) & (r > 60),
                  'tan': (r - b > 26) & (r > 56), 'rosy': (r > 1.24 * g) & (b > 0.5 * r) & (r > 78), 'russet': (g < 0.63 * r) & (r > 24), 'redder': (r > 1.5 * g) & (r > 80)}
    for ramp, test, polys in areas:
        area = np.zeros((h, w), np.uint8)
        for poly in polys:
            cv2.fillPoly(area, [np.array(poly, np.int32)], 1)
        m = (area > 0) & inside & which_ones[test]
        for other in (dark, red, skin, white, cream, green, *(k for k, _ in more)):
            other &= ~m
        more.append((m, ramp))
    kinds = [(dark, cloth), (skin, skins), (white, WHITE), (cream, CREAM), (red, RED), (green, GREEN)] + more
    # Ink and in-between pixels go with the nearest colour; small specks go with what is round them
    near = []
    for m, _ in kinds:
        m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        near.append(cv2.distanceTransform(1 - m, cv2.DIST_L2, 5) if m.any() else np.full((h, w), 1e6))
    which = np.stack(near).argmin(axis=0)
    body = np.zeros((h, w, 3)) + BG
    for i, (_, ramp) in enumerate(kinds):
        body = np.where((which == i)[..., None], a if ramp is None else tones(g if any(ramp is globals()[k] for k in GREENISH) else top, ramp), body)
    body[cv2.dilate(inked.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = INK
    edge = cv2.GaussianBlur(cv2.dilate(neon.astype(np.float32), np.ones((3, 3))), (0, 0), 1.3)[..., None]
    glow = cv2.GaussianBlur(neon.astype(np.float32), (0, 0), 9)[..., None] * 0.4
    out = np.where(outside[..., None], BG + (CYAN - BG) * glow, body)
    out = out * (1 - np.clip(edge, 0, 1)) + CYAN * np.clip(edge, 0, 1)
    if full:
        cv2.imwrite(os.path.join(HERE, hero, f'{out_name}.png'), cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR))
        return
    size = (w // 2, h // 2)
    out = cv2.resize(np.clip(out, 0, 255).astype(np.uint8), size, interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(HERE, hero, f'{out_name}-new.png'), cv2.cvtColor(out, cv2.COLOR_RGB2BGR))
    # Where he is, for tpose.py
    cv2.imwrite(os.path.join(HERE, hero, f'{out_name}-mask.png'), cv2.resize((~outside * 255).astype(np.uint8), size, interpolation=cv2.INTER_AREA))


def beside(hero, name, box, size):
    """Put a box of <name>-new.png on the right of sheet-new.png, at this size, and the same with the masks."""
    for end in ('new', 'mask'):
        sheet = cv2.imread(os.path.join(HERE, hero, f'sheet-{end}.png'))
        x0, y0, x1, y1 = box
        piece = cv2.imread(os.path.join(HERE, hero, f'{name}-{end}.png'))[y0:y1, x0:x1]
        fx, fy = size if isinstance(size, tuple) else (size, size)
        piece = cv2.resize(piece, None, fx=fx, fy=fy, interpolation=cv2.INTER_AREA)
        wide = np.zeros((sheet.shape[0], piece.shape[1], 3), np.uint8) + (np.uint8(BG[::-1]) if end == 'new' else np.uint8(0))
        wide[:len(piece)] = piece
        cv2.imwrite(os.path.join(HERE, hero, f'sheet-{end}.png'), np.hstack([sheet, wide]))


KID_TONES = [(0, INK), (42, (120, 66, 50)), (74, (190, 122, 90)), (100, (238, 178, 142))]
KID_SKIN = [[(122, 196), (140, 182), (160, 186), (168, 178), (260, 168), (264, 205), (276, 222), (264, 240), (252, 262), (240, 284), (210, 286), (210, 306), (134, 304), (132, 272), (146, 252), (142, 232), (124, 220)],
            [(712, 94), (790, 94), (794, 130), (762, 198), (710, 128)], [(643, 132), (684, 132), (684, 244), (648, 244)],
            [(90, 340), (240, 340), (240, 710), (90, 710)], [(540, 470), (870, 470), (870, 650), (540, 650)], [(215, 955), (440, 955), (440, 1050), (215, 1050)]]


def spartan_top():
    """His battle plate (final-parts.jpg): the bare neck and shoulders in it, dark gold in the drawing, are skin."""
    a = cv2.cvtColor(cv2.imread(os.path.join(HERE, 'spartan', 'final-parts.jpg')), cv2.COLOR_BGR2RGB).astype(float)
    bare = np.zeros(a.shape[:2], np.uint8)
    for poly in ([(850, 112), (1012, 112), (1012, 200), (1036, 214), (985, 266), (960, 262), (880, 228), (868, 180)], [(670, 180), (782, 180), (816, 240), (815, 300), (800, 360), (775, 408), (755, 414), (670, 340)],
                 [(1080, 200), (1160, 200), (1160, 350), (1110, 350), (1100, 290), (1084, 260)], [(240, 530), (300, 504), (312, 440), (326, 440), (332, 520), (400, 574), (400, 640), (240, 640)]):
        cv2.fillPoly(bare, [np.array(poly, np.int32)], 1)
    top = a.max(axis=2)
    solid = cv2.morphologyEx((top > 62).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    deep = cv2.distanceTransform(solid, cv2.DIST_L2, 5)
    fill, light = np.array(TAN[2][1], float), np.array(TAN[1][1], float)
    dot = (a[..., 0] > 200) & (a[..., 1] > 190) & (a[..., 2] < 70)
    t = np.clip((top - 105) / 60, 0, 1)[..., None]
    skin = np.where((top < 52)[..., None], np.array(INK, float), fill * (1 - t) + light * t)
    inner = (bare > 0) & (deep > 21) & ~dot
    # (its own outline, near its edge, stays gold)
    edge = (bare > 0) & (deep <= 21) & (top < 130) & (top > 62) & (deep > 8) & ~dot
    a[inner | edge] = skin[inner | edge]
    cv2.imwrite(os.path.join(HERE, 'spartan', 'final-skin.png'), cv2.cvtColor(np.clip(a, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR))


def stallion():
    """His hoodie, joggers and gloves, and his top form in boxing shorts."""
    both = dict(skins=FAIR, cloth=BOOTS, warm=[])
    flat('stallion', src='detailed.jpg', out_name='sheet', brown=[[(885, 486), (932, 486), (925, 544), (905, 540), (885, 516)], [(826, 550), (852, 565), (852, 600), (826, 600)], [(975, 440), (1110, 440), (1110, 488), (975, 488)]],
         red_in=[[(0, 700), (300, 700), (300, 960), (0, 960)], [(1450, 700), (1792, 700), (1792, 960), (1450, 960)], [(960, 570), (1080, 570), (1080, 640), (960, 640)]], **both)
    # (his thigh and his shin beside him, from Gemini's sheet of loose parts: round at the hip and the knee)
    flat('stallion', src='leg-parts.jpg', out_name='leg-parts', **both)
    beside('stallion', 'leg-parts', (85, 145, 405, 815), 0.5)
    beside('stallion', 'leg-parts', (420, 370, 815, 1055), 0.45)
    flat('stallion', src='top-body.jpg', out_name='top-flat-body', full=True, **both)
    flat('stallion', src='top-angry.jpg', out_name='top-flat-head', full=True, brown=[[(780, 280), (1170, 280), (1170, 520), (1110, 520), (960, 500), (950, 560), (905, 552), (900, 510), (870, 498), (842, 505), (836, 560), (850, 600), (780, 620)]], **both)
    flat('stallion', src='top-limbs-shaded.jpg', out_name='top-flat-limbs', full=True, **both)


def twice(*polys):
    return [[(2 * x, 2 * y) for x, y in poly] for poly in polys]


def lion():
    """Afraid (detailed.jpg), and brave with his mane on fire (detailed-top.jpg: the same drawing, all but his head)."""
    belt = (LEATHERY, 'all', twice([(330, 536), (400, 552), (470, 552), (534, 540), (534, 580), (512, 594), (440, 600), (330, 574)]))
    face = [(438, 184), (470, 194), (520, 186), (545, 215), (548, 268), (542, 300), (522, 326), (490, 322), (462, 296), (430, 300), (414, 268), (418, 214)]
    ears = [(354, 204), (376, 188), (420, 178), (402, 206), (396, 228), (372, 232)], [(516, 180), (540, 188), (558, 202), (548, 218), (530, 212)]
    eyes = twice([(448, 220), (470, 220), (480, 232), (478, 246), (462, 250), (450, 240)], [(500, 222), (516, 220), (520, 236), (512, 244), (502, 238)])
    mane = [(262, 90), (600, 90), (600, 300), (566, 322), (540, 400), (510, 395), (478, 426), (440, 398), (400, 368), (366, 362), (342, 318), (262, 330)]
    flat('lion', FUR, [], no_red=True, areas=[(FUR, 'all', twice([(0, 0), (864, 0), (864, 1152), (0, 1152)])), (CREAMY, 'pale', twice([(0, 0), (864, 0), (864, 1152), (0, 1152)])), belt, (MANE, 'all', twice(mane[:4] + [(262, 312)])), (MANE, 'russet', twice(mane)),
                                              (FUR, 'all', twice(face, *ears)), (CREAMY, 'pale', twice(face, *ears)), (WHITE, 'all', eyes)])
    face = [(436, 196), (484, 206), (530, 196), (548, 236), (550, 275), (540, 312), (526, 334), (500, 332), (478, 312), (456, 300), (436, 304), (408, 268), (416, 226)]
    ears = [(366, 200), (378, 184), (396, 186), (402, 200), (384, 226), (374, 222)], [(524, 184), (542, 182), (546, 200), (538, 214), (526, 200)]
    mane = [(262, 90), (640, 90), (640, 300), (566, 322), (540, 400), (510, 395), (478, 426), (440, 398), (400, 368), (366, 362), (342, 318), (262, 330)]
    flat('lion', FUR, [], no_red=True, src='detailed-top.jpg', out_name='top', areas=[(FLAME, 'all', twice(mane)), (FUR, 'all', twice(face, *ears)), (CREAMY, 'pale', twice(face)),
                                                                                         (GOLD, 'all', twice([(446, 226), (474, 232), (472, 248), (452, 246)], [(504, 230), (520, 226), (518, 240), (506, 242)]))])


def lion_props():
    """His tail, the burning one of his top form, and the Tin Man's axe, on one sheet (props.jpg)."""
    flat('lion', FUR, [], no_red=True, warm_edge=100, src='props.jpg', out_name='props', areas=[
        (FUR, 'all', twice([(0, 0), (864, 0), (864, 740), (0, 740)])), (MANE, 'all', twice([(40, 90), (285, 90), (306, 165), (300, 230), (290, 330), (40, 330)])),
        (FLAME, 'all', twice([(40, 360), (300, 360), (320, 520), (306, 550), (330, 600), (320, 710), (40, 710)])),
        (SACK, 'all', twice([(40, 780), (864, 780), (864, 1120), (40, 1120)])), (LEATHERY, 'all', twice([(136, 858), (374, 858), (374, 934), (136, 950)])),
        (STEEL, 'all', twice([(664, 810), (752, 810), (750, 940), (800, 1045), (700, 1090), (560, 1040), (606, 985), (672, 950), (658, 890)]))])


def guns():
    """Baba Yaga's pistol and shotgun (props.jpg): steel, with a black grip and a wooden stock and pump."""
    flat('babaYaga', BOOTS, [], no_red=True, src='props.jpg', out_name='props', areas=[
        (GUNMETAL, 'all', twice([(40, 470), (896, 470), (896, 1060), (0, 1060)])),
        (GRIPS, 'all', twice([(96, 562), (234, 562), (226, 604), (214, 640), (208, 792), (82, 792)])),
        (WOOD, 'all', twice([(36, 886), (222, 884), (292, 866), (332, 862), (322, 906), (268, 978), (196, 962), (120, 1012), (44, 1034)], [(588, 864), (756, 868), (754, 916), (588, 918)]))])


def ball_arm(name, metal, size):
    """The upper arm every enemy has (titan/upper-arm.jpg: an iron ball at the shoulder and one at the elbow, the user's
    choice), in this one's colour, beside its drawing."""
    every = twice([(0, 0), (700, 0), (700, 400), (0, 400)])
    balls = [[(70, 110), (184, 110), (184, 268), (70, 268)], [(568, 110), (604, 110), (604, 268), (470, 268), (462, 230), (462, 150), (480, 110)], [(184, 148), (217, 148), (217, 232), (184, 232)], [(430, 150), (470, 150), (470, 230), (430, 230)]]
    flat(name, BOOTS, [], no_red=True, src='../titan/upper-arm.jpg', out_name='arms', areas=[(metal, 'all', every), (IRON, 'dull', every), (IRON, 'all', twice(*balls))])
    beside(name, 'arms', enemy_spec.ARM_BOX, size)


def titan():
    """The Titan (an enemy): from the side (detailed.jpg) and from the front (detailed-top.jpg), and his arm in two pieces."""
    every = [(0, 0), (864, 0), (864, 1152), (0, 1152)]
    vents = [[(x - 6, y), (x + w, y - 2), (x + w, y + 26), (x - 6, y + 26)] for x, y, w in ((408, 377, 142), (408, 415, 144), (408, 453, 144))]
    horns = [(362, 112), (442, 112), (442, 240), (362, 246)], [(526, 126), (586, 126), (586, 240), (528, 238)]
    eyes = [(464, 244), (494, 246), (490, 266), (466, 264)], [(526, 248), (536, 250), (534, 264), (526, 262)]
    metal = [(IRON_RED, 'all', twice(every)), (IRON, 'dull', twice(every))]
    # (bare iron, though the red metal round it shines in it: the knees, the toes and the elbow)
    bare = [(558, 758), (600, 752), (626, 775), (626, 822), (602, 840), (576, 834), (558, 812)], [(514, 778), (552, 774), (554, 822), (518, 828)], [(284, 758), (352, 758), (358, 840), (284, 842)], [(640, 1002), (684, 992), (700, 1028), (640, 1036)]
    flat('titan', BOOTS, [], no_red=True, areas=[*metal, (IRON, 'all', twice(*bare)), (IVORY, 'all', twice(*horns)), (FLAME, 'all', twice(*vents)), (WHITE, 'grey', twice(*eyes))])
    vents = [[(362, y), (516, y), (516, y + 26), (362, y + 26)] for y in (377, 415, 453)]
    horns = [(310, 118), (386, 118), (386, 246), (310, 246)], [(492, 118), (566, 118), (566, 246), (492, 246)]
    eyes = [(396, 244), (422, 248), (420, 266), (398, 264)], [(456, 248), (484, 244), (480, 264), (458, 266)]
    flat('titan', BOOTS, [], no_red=True, src='detailed-top.jpg', out_name='top', areas=[*metal, (IVORY, 'all', twice(*horns)), (FLAME, 'all', twice(*vents)), (WHITE, 'grey', twice(*eyes))])
    flat('titan', BOOTS, [], no_red=True, src='arms.jpg', out_name='arms', areas=[*metal, (IRON, 'all', twice([(68, 715), (196, 715), (236, 756), (236, 840), (196, 880), (68, 880)]))])
    beside('titan', 'arms', (50, 230, 830, 930), 0.33)
    ball_arm('titan', IRON_RED, enemy_spec.TITAN[0])


def tin_man():
    """His badge (detailed.jpg), and his chest open on his new heart (detailed-top.jpg: the same drawing, all but that)."""
    all_of_him = [(0, 0), (896, 0), (896, 1112), (0, 1112)]
    eye = [(470, 212), (520, 212), (520, 246), (470, 246)]
    flat('tinMan', STEEL, [], no_red=True, areas=[(STEEL, 'all', twice(all_of_him)), (GLOW, 'redder', twice(eye, [(495, 350), (550, 350), (550, 405), (495, 405)]))])
    flat('tinMan', STEEL, [], no_red=True, src='detailed-top.jpg', out_name='top', areas=[(STEEL, 'all', twice(all_of_him)), (GLOW, 'redder', twice(eye, [(484, 344), (540, 348), (540, 416), (484, 410)]))])


def scarecrow():
    """With his hat (detailed.jpg), and with his new brain (detailed-top.jpg: the same drawing, all but his head)."""
    all_of_him = [(0, 0), (896, 0), (896, 1112), (0, 1112)]
    cloth = [(DENIM, 'all', twice(all_of_him)), (STRAW, 'tan', twice(all_of_him)), (PATCH, 'rosy', twice([(505, 408), (548, 408), (548, 482), (505, 482)], [(272, 322), (326, 322), (326, 362), (272, 362)], [(168, 376), (216, 376), (216, 402), (168, 402)], [(446, 92), (492, 92), (492, 142), (446, 142)],
                                                                                                        [(548, 628), (604, 628), (604, 692), (548, 692)], [(428, 450), (472, 450), (472, 486), (428, 486)]))]
    sack = [(384, 200), (440, 202), (500, 192), (520, 180), (540, 205), (542, 240), (530, 280), (500, 305), (420, 305), (392, 275), (382, 240)]
    lights = (GOLD, 'all', twice([(450, 236), (468, 204), (484, 238)], [(507, 236), (515, 206), (529, 234)], [(438, 244), (462, 262), (490, 268), (512, 262), (528, 244), (522, 270), (490, 282), (460, 276)]))
    flat('scarecrow', DENIM, [], no_red=True, warm_edge=100, areas=[*cloth, (SACK, 'all', twice(sack)), lights])
    sack = [(384, 196), (420, 206), (520, 196), (540, 190), (542, 240), (530, 280), (500, 305), (420, 305), (392, 275), (382, 240)]
    lights = (GOLD, 'all', twice([(444, 214), (462, 218), (488, 230), (478, 240), (456, 238)], [(502, 232), (528, 214), (526, 232), (514, 238)], [(432, 246), (462, 266), (490, 270), (514, 262), (530, 246), (524, 270), (492, 284), (458, 274)]))
    flat('scarecrow', DENIM, [], no_red=True, warm_edge=100, src='detailed-top.jpg', out_name='top',
         areas=[*cloth, (SACK, 'all', twice(sack)), lights, (BRAIN, 'all', twice([(393, 180), (392, 160), (402, 141), (424, 128), (446, 120), (472, 119), (498, 126), (516, 138), (528, 158), (528, 178), (516, 190), (506, 196), (498, 212), (488, 198), (446, 193), (436, 198), (428, 210), (418, 194), (404, 190)]))])


def enemy(name, metal, lamp=FLAME, files=(('detailed.jpg', 'sheet'), ('detailed-top.jpg', 'top')), extra=(), walls=(), arms=enemy_spec.HEAVY, knees=(), behind=None):
    """An enemy drawn in the Titan's brick red, turned its own colour: grey iron stays grey, horns, teeth and blades
    ivory, and what glows is `lamp`. `knees`: where iron stays bare. `arms`, `behind` (a wing or a tail): see enemy_spec.py. `walls`: gaps in its outline to close (see flat), for the file they name. `extra`: more areas (see flat), over all that, for the file they name."""
    every = twice([(0, 0), (1300, 0), (1300, 1300), (0, 1300)])
    for src, out in files:
        if not os.path.exists(os.path.join(HERE, name, src)):
            continue
        flat(name, BOOTS, [], no_red=True, src=src, out_name=out, walls=[(tuple(2 * v for v in p), tuple(2 * v for v in q)) for where, p, q in walls if where == out], areas=[(metal, 'all', every), (IRON, 'dull', every), (IVORY, 'bone', every), (lamp, 'lamp', every), (WHITE, 'shine', every), (IRON, 'all', twice(*(knees or enemy_spec.KNEES))),
                                                                         *((ramp, test, twice(*polys)) for where, ramp, test, polys in extra if where == out)])
    # (then its own forearm again, bigger or smaller)
    upper, box, size = arms
    ball_arm(name, metal, upper)
    if box:
        beside(name, 'sheet', box, size)
    if behind:
        picture, box, size = behind
        flat(name, BOOTS, [], no_red=True, src=f'{picture}.jpg', out_name=picture, areas=[(metal, 'all', every), (IRON, 'dull', every), (IVORY, 'bone', every)])
        beside(name, picture, box, size)


ENEMIES = {
    'breaker': dict(metal=ROSE_IRON, arms=enemy_spec.GORILLA, knees=[[(808, 545), (846, 536), (872, 562), (868, 596), (842, 606), (810, 598), (798, 572)], [(760, 556), (796, 556), (796, 598), (760, 598)]]), 'rammer': dict(metal=AMBER_IRON), 'warlord': dict(metal=VIOLET_IRON, walls=[('sheet', (563, 270), (565, 302))]), 'ronin': dict(metal=ORCHID_IRON, behind=enemy_spec.FOX_TAIL, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES),
    'acidDancer': dict(metal=PINK_IRON, lamp=LIME, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES), 'speeder': dict(metal=CYAN_IRON, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES), 'wraith': dict(metal=MINT_IRON, lamp=AQUA, behind=enemy_spec.BAT_WING, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES), 'seraph': dict(metal=ICE_IRON, lamp=AQUA, behind=enemy_spec.EAGLE_WING, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES),
}
OTHERS = {'lion': lion, 'tinMan': tin_man, 'scarecrow': scarecrow, 'titan': titan}


def saw_face():
    """The user's own sheet of him (detailed.jpg, made by sawFace/build_spread.py), its pieces where they are."""
    flat('sawFace', NAVY, [], skins=FAIR, no_red=True, full=True, out_name='spread', brown=twice([(250, 30), (500, 30), (500, 112), (470, 112), (430, 100), (395, 108), (368, 140), (340, 165), (333, 220), (300, 240), (250, 180)]), areas=[
        (APRON, 'all', twice([(408, 100), (470, 112), (480, 160), (478, 215), (464, 262), (434, 284), (400, 270), (372, 242), (358, 200), (364, 150), (385, 115)])),
        (APRON, 'warm', twice([(310, 380), (335, 380), (372, 442), (440, 442), (452, 380), (490, 380), (550, 960), (265, 960), (262, 640), (335, 600), (330, 450)])),
        (BOOTS, 'all', twice([(200, 1494), (420, 1494), (420, 1720), (200, 1720)], [(780, 1494), (1020, 1494), (1020, 1720), (780, 1720)])),
        (STEEL, 'grey', twice([(850, 815), (1040, 815), (1040, 900), (1000, 1000), (860, 965)])),
        (STEEL, 'all', twice([(990, 905), (1060, 905), (1270, 985), (1260, 1066), (1180, 1066), (985, 990)])),
        (ORANGE, 'strong', twice([(760, 906), (800, 916), (850, 922), (864, 882), (866, 832), (910, 828), (1005, 905), (1005, 1010), (960, 1010), (760, 940)])),
    ])
    im = cv2.imread(os.path.join(HERE, 'sawFace', 'spread.png'))
    cv2.imwrite(os.path.join(HERE, 'sawFace', 'spread.jpg'), im, [cv2.IMWRITE_JPEG_QUALITY, 96])
    os.remove(os.path.join(HERE, 'sawFace', 'spread.png'))


def kid():
    """The Kid's part sheet is already flat neon, but only a screenshot of it was saved (detailed.jpg: Google stopped the
    download): cut out, its grey veil taken off, and made as big as the other sheets."""
    im = cv2.cvtColor(cv2.imread(os.path.join(HERE, 'kid', 'detailed.jpg')), cv2.COLOR_BGR2RGB)
    im = im[282:868, 476:996].astype(np.float32)
    veil = np.median(im[200:330, 180:300].reshape(-1, 3), axis=0)
    # (the veil is a flat grey laid over the picture: the background tells how much)
    im = (im - veil) * ((255 - BG) / (255 - veil)) + BG
    big = cv2.resize(im, (928, round(586 * 928 / 520)), interpolation=cv2.INTER_CUBIC)
    soft = cv2.bilateralFilter(np.clip(big, 0, 255).astype(np.float32), 7, 22, 3)
    big = soft + 0.7 * (soft - cv2.GaussianBlur(soft, (0, 0), 1.6))
    far = np.abs(big - BG).max(axis=2)
    big = np.where((far < 14)[..., None], BG, big)
    out = np.zeros((1152, 928, 3)) + BG
    out[:len(big)] = big
    cv2.imwrite(os.path.join(HERE, 'kid', 'sheet-new.png'), cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR))
    flat_out = out
    # His skin, drawn teal like his hair: only in these places
    skin = np.zeros((1152, 928), np.uint8)
    for poly in KID_SKIN:
        cv2.fillPoly(skin, [np.array(poly, np.int32)], 1)
    v = np.maximum(out[..., 1], out[..., 2])
    teal = (skin > 0) & (out[..., 2] > out[..., 0] + 14) & (v > 34)
    # (his neon lines there become ink: tpose.py draws the outline again)
    lines = np.clip((v - 150) / 30, 0, 1)[..., None]
    out = np.where(teal[..., None], tones(v, KID_TONES, 6) * (1 - lines) + np.array((112, 60, 46), float) * lines, out)
    cv2.imwrite(os.path.join(HERE, 'kid', 'sheet-new.png'), cv2.cvtColor(np.clip(out, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR))
    out = flat_out
    # Where he is: his outline and all inside it, and the black belt's ends, which hang past it
    lit = np.abs(out - BG).max(axis=2) > 95
    grey = (out.max(axis=2) - out.min(axis=2) < 20) & (out.max(axis=2) > 36)
    wall = cv2.morphologyEx((lit | grey).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11)))
    free = (wall == 0).astype(np.uint8)
    cv2.floodFill(free, np.zeros((1154, 930), np.uint8), (464, 1100), 2)
    cv2.imwrite(os.path.join(HERE, 'kid', 'sheet-mask.png'), ((free != 2) * 255).astype(np.uint8))


HEROES = {
    'babaYaga': dict(stubble=[[(935, 470), (1080, 470), (1080, 600), (1010, 625), (930, 560)]], skins=FAIR, cloth=SUIT, warm=[]),
    'theOne': dict(skin_in=[[(880, 444), (910, 428), (956, 400), (964, 384), (1040, 372), (1096, 380), (1110, 430), (1110, 530), (1084, 580), (1010, 662), (924, 640), (890, 580), (868, 524)],
                         [(0, 640), (260, 640), (260, 900), (0, 900)], [(1590, 640), (1856, 640), (1856, 900), (1590, 900)]], skins=FAIR, cloth=LEATHER, warm=[], pale=[(860, 320, 1120, 700), (0, 690, 240, 900), (1600, 690, 1856, 900)]),
    'drunkenMaster': dict(skins=TAN, cloth=TEAL, warm=[(90, 690, 500, 900), (1340, 690, 1800, 900), (580, 610, 1300, 1330), (520, 1840, 1350, 1990)], own_edge=True,
                          bare=[(880, 560), (1045, 560), (1010, 760), (975, 880), (930, 780)]),
    'striker': dict(cloth=ARMOUR, warm=[], no_red=True,
                    glass=[[(922, 380), (1050, 424), (1072, 408), (1062, 482), (1036, 466), (1004, 486), (940, 442)],
                           [(958, 714), (984, 738), (984, 780), (958, 800), (932, 778), (932, 738)]]),
    'bride': dict(cloth=STRIPE, warm=[], skins=FAIR, lens=None, suit=True, no_red=True, blond=[[(0, 220), (1150, 220), (1150, 500), (1112, 500), (1092, 400), (1076, 392), (1030, 440), (985, 468), (940, 480), (905, 650), (862, 640), (790, 690), (0, 720)]],
                  glass=[[(944, 478), (1010, 480), (1120, 492), (1112, 556), (1084, 540), (1062, 556), (1020, 560), (984, 544), (968, 522), (940, 510)]]),
    'spartan': dict(skins=TAN, plain_skin=True, red_in=[[(600, 100), (1180, 100), (1180, 340), (1000, 380), (780, 480), (780, 640), (600, 640)]], cloth=BOOTS, warm=[], bronze=[[(780, 300), (1120, 300), (1120, 690), (1050, 690), (940, 600), (800, 600)], [(790, 1084), (870, 1112), (985, 1146), (1060, 1122), (1104, 1080), (1112, 1160), (1210, 1310), (1210, 1372), (1112, 1420), (1080, 1440), (990, 1470), (870, 1440), (690, 1372), (690, 1290)],
                                                             [(1206, 1560), (1290, 1560), (1300, 1690), (1340, 2000), (1230, 2052), (1130, 1760), (1200, 1660)], [(1240, 2090), (1290, 2030), (1370, 2060), (1370, 2110), (1240, 2130)]]),
    'dragon': dict(skins=TAN, cloth=NAVY, warm=[], gold=[(560, 660, 1020, 2000)],
                   visor=[[(952, 467), (974, 463), (992, 469), (1007, 485), (985, 486), (966, 480)], [(1052, 484), (1060, 473), (1083, 465), (1078, 480), (1066, 487)]]),
    'proWrestler': dict(skins=TAN, cloth=NAVY, warm=[], pale=[(40, 600, 200, 900), (320, 600, 1100, 920)],
                        visor=[[(722, 1106), (890, 1088), (918, 1056), (950, 1040), (995, 1040), (1030, 1058), (1058, 1086), (1130, 1106), (1130, 1212), (1062, 1226), (1035, 1252), (970, 1268), (910, 1246), (880, 1222), (722, 1206)]],
                        glass=[[(828, 462), (872, 438), (912, 430), (1052, 440), (1056, 470), (1046, 494), (1020, 478), (1004, 492), (984, 502), (940, 494), (912, 470), (880, 462), (832, 472)]]),
    'discoKing': dict(skins=BROWN, cloth=NAVY, warm=[], gold=[(850, 690, 1080, 900)], pink=[(400, 2000, 1600, 2300), (890, 450, 1130, 545), (950, 790, 1050, 880)], plain_skin=True, no_red=True,
                      hair=[[(780, 200), (1180, 200), (1180, 400), (1090, 432), (1000, 405), (955, 405), (935, 470), (925, 480), (900, 475), (870, 500), (872, 590), (780, 590)]]),
    'ballerina': dict(skins=FAIR, cloth=TEAL, warm=[], pale=[(40, 600, 850, 900)], pink=[[(500, 1000), (1420, 1000), (1420, 1240), (1240, 1262), (1120, 1268), (930, 1262), (720, 1268), (500, 1240)]],
                      rose=[[(500, 1240), (720, 1262), (930, 1262), (1120, 1262), (1420, 1240), (1500, 2250), (300, 2250)]],
                      hair=[[(720, 240), (1000, 240), (1078, 350), (1070, 374), (1010, 372), (975, 400), (955, 448), (935, 452), (900, 440), (905, 545), (880, 545), (720, 440)]]),
}
if __name__ == '__main__':
    for hero in sys.argv[1:] or [*HEROES, 'kid', 'stallion', 'sawFace', *OTHERS, *ENEMIES]:
        kid() if hero == 'kid' else stallion() if hero == 'stallion' else saw_face() if hero == 'sawFace' else OTHERS[hero]() if hero in OTHERS else enemy(hero, **ENEMIES[hero]) if hero in ENEMIES else flat(hero, **HEROES[hero])
        if hero == 'theOne':
            # (his coat's skirt, a prop: cut_props.py)
            flat(hero, LEATHER, [], src='coat.jpg', out_name='coat')
        if hero == 'babaYaga':
            guns()
        if hero == 'lion':
            lion_props()
        if hero == 'spartan':
            spartan_top()
        if hero == 'proWrestler':
            # (his bare leg, dim in the drawing of him, from Gemini's limb sheet)
            flat(hero, NAVY, [], src='limbs.jpg', out_name='limbs', skins=TAN)
            beside(hero, 'limbs', (370, 435, 625, 1120), 0.74)
        if hero == 'bride':
            # (her striped arms, thigh, and shin with its shoe, from Gemini's limb sheets, beside her at her own scale)
            for name, box, size in (('arms', (80, 110, 340, 980), 1), ('legs', (530, 550, 790, 1010), 0.74)):
                flat(hero, STRIPE, [], src=f'{name}.jpg', out_name=name, suit=True, no_red=True, skins=FAIR)
                beside(hero, name, box, size)
        if hero == 'dragon':
            # (his striped leg, which the drawing of him has only on the side turned away)
            flat(hero, NAVY, [], src='legs.jpg', out_name='legs', gold=[(0, 0, 1856, 2304)],
                 walls=[((800, 1790), (800, 1870)), ((950, 1780), (1000, 1860))], ink=[(806, 1800, 964, 1900)])
            beside(hero, 'legs', (360, 60, 620, 1030), 0.72)
