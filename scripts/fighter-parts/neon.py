"""Gemini's detailed drawing of a fighter (detailed.jpg: arms out, shaded) turned into the game's flat neon: every colour
becomes two or three solid tones, skin becomes dark teal, dark cloth gets lit seams, and the shading goes. The shapes and
lines are all Gemini's.

Usage (from the project root):
  python scripts/fighter-parts/neon.py babaYaga theOne drunkenMaster
Writes sheet-new.png and sheet-mask.png next to each detailed.jpg; then tpose.py and cut_parts.py.
"""
import math
import os
import sys

import cv2
import numpy as np

import enemy_spec
import granny_spec
import oap_spec
import ninja_spec
import pirate_spec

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
                  'tan': (r - b > 26) & (r > 56), 'rosy': (r > 1.24 * g) & (b > 0.5 * r) & (r > 78), 'russet': (g < 0.63 * r) & (r > 24), 'redder': (r > 1.5 * g) & (r > 80), 'pink': (r > 1.2 * g) & (b > 0.92 * g) & (r > 70), 'flesh': (r - b > 40) & (g > 1.12 * b), 'unred': (g > 0.6 * r) & (top > 24), 'green': (g > 1.08 * r) & (top > 40), 'stripe': (g > 0.72 * r) & (top > 105)}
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


def panel(hero, box, size=1, axis=None, through=None, along=None, reach=40, hole=None):
    """A box of sheet-new.png again, on its right, at this size: a limb with what lay over it taken away. Above the line
    through `through` (square to `axis`) the limb is carried on by mirroring it there, over and over, `reach` pixels at a
    time (`along`: which way the limb runs, if not square to that line). `hole`: an area made the dark inside of a sleeve."""
    x0, y0, x1, y1 = box
    ys, xs = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    if axis:
        n = np.array(axis, float) / np.hypot(*axis)
        u = np.array(along or axis, float) / np.hypot(*(along or axis))
        up = -((xs - through[0]) * n[0] + (ys - through[1]) * n[1]) / (u @ n)
        turn = np.where(up > 0, up + (reach - np.abs(up % (2 * reach) - reach)), 0)
        xs, ys = (xs + turn * u[0]).astype(np.float32), (ys + turn * u[1]).astype(np.float32)
    for end in ('new', 'mask'):
        file = os.path.join(HERE, hero, f'sheet-{end}.png')
        sheet = cv2.imread(file)
        piece = cv2.remap(sheet, xs, ys, cv2.INTER_LINEAR)
        if hole:
            cv2.fillPoly(piece, [np.array([(x - x0, y - y0) for x, y in hole], np.int32)], (20, 8, 40) if end == 'new' else (255, 255, 255), cv2.LINE_AA)
        piece = cv2.resize(piece, None, fx=size, fy=size, interpolation=cv2.INTER_CUBIC if size > 1 else cv2.INTER_AREA)
        wide = np.zeros((sheet.shape[0], piece.shape[1], 3), np.uint8) + (np.uint8(BG[::-1]) if end == 'new' else np.uint8(0))
        wide[:len(piece)] = piece
        cv2.imwrite(file, np.hstack([sheet, wide]))


def dot(x, y, r, ry=None):
    return [(round(x + r * math.cos(t * math.pi / 8)), round(y + (ry or r) * math.sin(t * math.pi / 8))) for t in range(16)]


def granny():
    """The big granny and the two others with her body (Gemini drew all three on it, to the pixel): real skin and real
    clothes, no machine. Where her sleeve, trousers and stockings are hidden (by her arm, her apron and her frills) they
    are carried on, in panels beside the drawing (see granny/joints.py)."""
    big_granny('granny', IRON_RED)


def big_granny(name, cloth, head=None):
    """`head`: the areas of another head on her body (see flat), in place of the curlers, glasses and pearls."""
    every = [(0, 0), (864, 0), (864, 1152), (0, 1152)]
    fists = [(20, 350), (172, 350), (192, 353), (204, 364), (211, 382), (212, 400), (207, 418), (196, 428), (182, 431), (20, 460)], [(692, 350), (850, 350), (850, 460), (678, 428), (688, 408), (691, 385)]
    fists_front = [(20, 350), (170, 356), (182, 362), (192, 385), (192, 405), (186, 426), (20, 460)], [(694, 354), (850, 350), (850, 460), (680, 428), (686, 400), (688, 372)]
    views = [
        dict(src='detailed.jpg', out_name='sheet', arms=fists,
             face=[(455, 212), (470, 200), (532, 198), (540, 236), (552, 250), (536, 296), (536, 330), (516, 340), (500, 350), (478, 350), (452, 344), (428, 326), (410, 300), (402, 282), (402, 250), (412, 240), (448, 238)],
             curlers=[[(355, 125), (565, 125), (565, 246), (534, 236), (528, 200), (470, 201), (458, 212), (450, 232), (440, 244), (404, 240), (402, 284), (386, 280), (355, 262)]],
             lenses=[dot(484, 252, 19), dot(531, 253, 17)], rims=[dot(484, 252, 21), dot(531, 253, 18)],
             pearls=[(398, 284), (398, 297), (404, 310), (413, 324), (426, 338), (442, 349), (461, 358), (482, 361), (499, 356), (512, 346), (517, 337)],
             buttons=[(489, 391), (499, 436), (494, 481), (487, 526)],
             apron=[(316, 508), (340, 520), (400, 536), (450, 540), (500, 538), (556, 526), (556, 548), (572, 590), (594, 645), (592, 664), (556, 690), (500, 706), (470, 712), (430, 710), (380, 696), (346, 672), (354, 600), (354, 552), (316, 526)],
             ties=[(262, 508), (318, 506), (318, 526), (292, 550), (280, 580), (264, 606), (246, 592), (270, 552)]),
        dict(src='detailed-top.jpg', out_name='top', arms=fists_front,
             face=[(400, 214), (412, 201), (474, 201), (486, 214), (492, 250), (506, 254), (500, 284), (492, 290), (490, 312), (480, 333), (458, 351), (440, 354), (423, 351), (400, 334), (388, 313), (386, 290), (376, 286), (372, 256), (388, 250)],
             curlers=[[(340, 125), (534, 125), (534, 250), (504, 254), (490, 250), (484, 218), (474, 202), (412, 202), (402, 212), (392, 244), (376, 254), (374, 284), (340, 262)], [(504, 250), (534, 246), (528, 284), (504, 288), (510, 262)]],
             lenses=[dot(411, 253, 16), dot(468, 253, 16)], rims=[dot(411, 253, 18), dot(468, 253, 18)],
             pearls=[(379, 299), (380, 311), (384, 326), (392, 339), (403, 351), (421, 359), (440, 362), (460, 358), (477, 349), (487, 337), (494, 325), (497, 311), (496, 299)],
             buttons=[(442, 393), (442, 438), (441, 482), (440, 527)],
             apron=[(318, 520), (340, 530), (380, 538), (440, 540), (500, 538), (556, 520), (556, 532), (544, 544), (556, 600), (572, 650), (568, 676), (530, 694), (490, 706), (440, 712), (396, 704), (340, 684), (312, 664), (318, 620), (326, 570), (334, 544), (318, 532)], ties=[]),
    ]
    for v in views:
        front = v['out_name'] == 'top'
        socks = [(515, 800), (540, 797), (560, 786), (585, 770), (612, 760), (650, 780), (650, 950), (630, 952), (600, 966), (586, 1002), (520, 1000), (505, 960)], [*([(254, 961)] if front else [(240, 960)]), (225, 940), (240, 780), (272, 768), (300, 762), (330, 776), (350, 790), (372, 797), (366, 900), (336, 1000), *([(298, 1004), (292, 986), (276, 970)] if front else [(306, 1002), (296, 978), (272, 962)])]
        poms = [dot(639, 960, 23), dot(234, 960, 23)] if front else [dot(653, 952, 23), dot(247, 964, 24)]
        soles = ([(520, 990), (533, 994), (575, 1010), (610, 1022), (650, 1024), (684, 1014), (700, 1010), (700, 1050), (520, 1030)], [(170, 1010), (188, 1014), (230, 1025), (270, 1021), (300, 1007), (330, 994), (340, 990), (340, 1050), (170, 1050)]) if front else ([(515, 990), (560, 1002), (590, 1010), (620, 1017), (650, 1018), (697, 1008), (710, 1006), (710, 1050), (515, 1030)], [(185, 1014), (200, 1018), (230, 1026), (260, 1026), (290, 1018), (305, 1007), (322, 1000), (340, 995), (340, 1055), (185, 1055)])
        if head and front:
            continue
        own_head = [
            (FAIR, 'all', [v['face']]), (STEEL, 'all', v['curlers']), (FAIR, 'flesh', v['curlers']), (PINK, 'pink', v['curlers']),
            (LEATHERY, 'all', v['rims']), (FLAME, 'all', v['lenses']), (IVORY, 'all', [dot(x, y, 9) for x, y in v['pearls']])]
        flat(name, BOOTS, [], no_red=True, warm_edge=100 if head else 0, src=v['src'], out_name=v['out_name'], areas=[
            (cloth, 'all', twice(every)), (FAIR, 'all', twice(*v['arms'])), (CREAM, 'all', twice(*(dot(x, y, 9) for x, y in v['buttons']))),
            *((ramp, test, twice(*polys)) for ramp, test, polys in head or own_head),
            (None, 'all', twice(v['apron'], *([v['ties']] if v['ties'] else []))),
            (APRON, 'all', twice(*socks)), (LEATHERY, 'tan', twice(*soles)), (IVORY, 'all', twice(*poms))])
    panel(name, granny_spec.SLEEVE_BOX, granny_spec.ARM, hole=[(174, 351), (192, 353), (204, 364), (211, 382), (212, 400), (207, 418), (196, 428), (184, 431), (170, 420), (163, 392), (165, 366)])
    panel(name, granny_spec.FORE_BOX, granny_spec.ARM)
    panel(name, granny_spec.THIGH_BOX, axis=(0.26, 0.966), through=(527, 706), reach=34)
    panel(name, granny_spec.SHIN_BOX, axis=(0.25, 0.968), through=(575, 803), along=(0.12, 0.993), reach=60)

def bobble():
    """The big granny in a bobble hat and a scarf."""
    face = [(440, 238), (452, 222), (480, 212), (510, 212), (532, 222), (542, 240), (546, 280), (549, 306), (530, 330), (500, 342), (478, 338), (450, 324), (430, 306), (416, 292), (414, 262)]
    hair = [(386, 274), (404, 268), (412, 252), (452, 226), (448, 240), (436, 274), (426, 256), (414, 266), (424, 292), (418, 298)], [(538, 234), (564, 250), (554, 264), (552, 284), (542, 270)]
    brows = [(458, 242), (476, 229), (505, 246), (500, 255), (478, 244)], [(514, 254), (530, 237), (546, 233), (546, 243)]
    eyes = [(468, 250), (492, 250), (492, 260), (470, 260)], [(517, 250), (536, 250), (536, 260), (518, 260)]
    pom = [(380, 100), (468, 100), (462, 143), (436, 146), (408, 164), (398, 175), (380, 172)]
    scarf = [(350, 294), (372, 252), (384, 262), (394, 276), (420, 298), (450, 326), (480, 341), (505, 341), (528, 334), (543, 314), (545, 290), (556, 306), (556, 344), (547, 360), (568, 390), (580, 440), (590, 470), (572, 484), (530, 482), (529, 446), (512, 388), (480, 393), (440, 384), (390, 352), (360, 320)]
    big_granny('bobble', ROSE_IRON, [(FAIR, 'all', [face]), (WHITE, 'grey', [*hair, *brows, *eyes]), (IVORY, 'all', [pom]), (CREAM, 'unred', [scarf])])


def biker():
    """The big granny in an old motorbike helmet and goggles."""
    helmet = [(370, 196), (560, 196), (560, 300), (430, 306), (370, 300)]
    stripe = [(448, 136), (490, 140), (512, 160), (528, 202), (494, 202), (484, 174), (468, 151)]
    face = [(446, 222), (470, 215), (530, 215), (540, 228), (540, 290), (529, 300), (528, 322), (518, 335), (498, 337), (480, 328), (452, 314), (444, 292)]
    neck = [(400, 304), (420, 298), (440, 310), (470, 330), (514, 336), (506, 352), (484, 365), (450, 358), (414, 338)]
    straps = [(376, 213), (452, 236), (454, 258), (430, 254), (376, 236)], [(430, 294), (442, 292), (454, 316), (470, 326), (490, 330), (484, 338), (462, 333), (440, 318)], [(402, 303), (414, 301), (430, 322), (450, 334), (480, 339), (505, 339), (517, 348), (512, 361), (500, 354), (470, 359), (440, 349), (416, 331)]
    goggles = [(444, 240), (464, 226), (490, 226), (504, 242), (518, 242), (526, 231), (546, 231), (552, 250), (546, 268), (530, 272), (518, 258), (504, 258), (494, 274), (470, 276), (446, 262)]
    hair = [(350, 260), (384, 260), (400, 285), (420, 300), (412, 314), (396, 320), (368, 304), (350, 292)], [(422, 214), (464, 214), (456, 234), (440, 238)], [(530, 214), (577, 220), (572, 250), (548, 236)], [(540, 278), (562, 276), (554, 306), (542, 296)]
    big_granny('biker', AMBER_IRON, [
        (LEATHERY, 'unred', [helmet]), (CREAM, 'unred', [stripe]), (FAIR, 'all', [face, neck]), (WHITE, 'grey', hair), (LEATHERY, 'all', [*straps, goggles]),
        (STEEL, 'grey', [[(458, 335), (493, 335), (493, 361), (458, 361)]]), (FLAME, 'all', [dot(480, 251, 18), dot(535, 250, 12, 17)])])


def oap(name, cloth, areas, body=None, wisps=False):
    """A slim OAP in clothes of this colour, with bare fists. `areas`: the rest (see flat). The arms go beside the drawing.
    `body`: the areas of whoever it shares its body with (the picture is theirs): that whole chest goes beside the arms.
    `wisps`: thin hair (or a flower) breaks the outline."""
    every = [(0, 0), (864, 0), (864, 1152), (0, 1152)]
    fists = [(15, 345), (110, 362), (126, 372), (135, 384), (137, 398), (134, 405), (127, 410), (127, 422), (110, 445), (15, 455)], [(850, 350), (850, 460), (770, 440), (757, 420), (752, 410), (745, 402), (744, 392), (748, 382), (758, 375), (764, 366)]
    ready = lambda some: [(cloth, 'all', twice(every)), (FAIR, 'all', twice(*fists)), *((ramp, test, twice(*polys)) for ramp, test, polys in some)]
    flat(name, BOOTS, [], no_red=True, warm_edge=100 if wisps else 0, areas=ready(areas))
    beside(name, 'sheet', oap_spec.SLEEVE_BOX, oap_spec.ARM)
    beside(name, 'sheet', oap_spec.FORE_BOX, oap_spec.ARM)
    if body:
        picture, some = body
        flat(name, BOOTS, [], no_red=True, src=picture, out_name='body', areas=ready(some))
        beside(name, 'body', oap_spec.CHEST_BOX, 1)


def grandad_body():
    braces = [(363, 300), (383, 299), (396, 330), (404, 370), (408, 440), (410, 494), (388, 494), (389, 440), (386, 385), (376, 340)], [(503, 340), (520, 338), (529, 370), (535, 430), (543, 490), (526, 492), (521, 430), (514, 380)]
    ends = [(386, 488), (412, 488), (418, 538), (380, 538)], [(524, 486), (546, 486), (548, 526), (520, 532)]
    clips = [(390, 528), (408, 528), (408, 552), (390, 552)], [(525, 522), (541, 522), (541, 547), (525, 547)], [(382, 374), (406, 374), (406, 384), (382, 384)], [(511, 373), (531, 373), (531, 383), (511, 383)]
    slippers = [(520, 963), (545, 964), (565, 964), (582, 958), (594, 951), (606, 945), (622, 945), (650, 950), (710, 990), (710, 1040), (515, 1030)], [(180, 1050), (180, 990), (240, 960), (252, 954), (266, 954), (284, 962), (300, 970), (318, 972), (334, 972), (334, 1020), (290, 1050)]
    socks = [(562, 966), (580, 959), (592, 954), (590, 966), (594, 978), (578, 974)], [(292, 966), (300, 971), (310, 974), (298, 985)]
    return [(CREAM, 'all', braces), (LEATHERY, 'unred', ends), (STEEL, 'grey', clips), (LEATHERY, 'all', [[(478, 547), (487, 547), (488, 558), (478, 559)]]), (LEATHERY, 'all', slippers), (IVORY, 'all', socks)]


def grandad_head():
    face = [(396, 240), (410, 230), (430, 214), (470, 218), (500, 213), (531, 208), (541, 226), (546, 250), (542, 290), (530, 310), (527, 324), (518, 338), (490, 340), (476, 350), (460, 353), (444, 347), (428, 335), (416, 318), (412, 296), (404, 280), (396, 262)]
    hair = [(370, 222), (396, 224), (420, 220), (442, 211), (448, 226), (442, 250), (438, 268), (432, 262), (424, 238), (412, 230), (402, 234), (397, 246), (400, 262), (414, 286), (404, 286), (368, 280)]
    brows = [(454, 238), (462, 226), (476, 222), (490, 230), (506, 240), (502, 248), (484, 242)], [(516, 244), (530, 232), (546, 222), (554, 236), (530, 248)]
    tash = [(456, 298), (476, 286), (494, 281), (512, 291), (530, 284), (554, 290), (552, 308), (540, 314), (512, 302), (490, 310), (462, 316)]
    eyes = [(470, 246), (497, 246), (497, 256), (472, 256)], [(518, 246), (532, 246), (532, 256), (518, 256)]
    return [(FAIR, 'all', [face]), (WHITE, 'grey', [hair, *brows, tash, *eyes])]


def grandad():
    oap('grandad', VIOLET_IRON, [*grandad_head(), *grandad_body()])


def angler():
    """The grandad in a fishing hat, with a long beard."""
    face = [(396, 244), (420, 240), (440, 236), (470, 216), (530, 212), (542, 236), (541, 290), (526, 320), (500, 332), (470, 330), (455, 304), (424, 330), (412, 316), (412, 290), (398, 270)]
    beard = [(428, 238), (447, 230), (441, 262), (445, 280), (460, 303), (480, 286), (498, 282), (512, 292), (530, 285), (541, 296), (554, 306), (552, 330), (548, 376), (500, 407), (470, 392), (430, 362), (420, 310), (428, 290), (426, 262)]
    hair = [(384, 240), (402, 242), (406, 262), (418, 286), (410, 292), (384, 280)]
    brows = [(456, 238), (476, 225), (490, 234), (504, 242), (500, 248), (480, 240)], [(518, 246), (530, 236), (540, 227), (550, 230), (546, 242), (530, 246)]
    eyes = [(470, 244), (497, 244), (496, 256), (472, 256)], [(518, 244), (533, 246), (531, 256), (519, 255)]
    band = [(394, 206), (460, 179), (500, 173), (532, 178), (540, 197), (500, 193), (460, 198), (396, 224)]
    flies = [(410, 169), (420, 174), (432, 193), (424, 194)], [(422, 198), (432, 198), (431, 206), (423, 216), (418, 213)], [(442, 162), (454, 164), (464, 182), (462, 187), (446, 176)], [(456, 189), (463, 189), (460, 202), (454, 209), (448, 204)]
    oap('angler', ORCHID_IRON, [*grandad_body(), (FAIR, 'all', [face]), (WHITE, 'grey', [beard, hair, *brows, *eyes]), (CREAM, 'unred', [band]), (None, 'all', flies)],
        body=('../grandad/detailed.jpg', [*grandad_head(), *grandad_body()]), wisps=True)


def hippy():
    """The grandad as an old hippy: long hair, a headband and round green glasses."""
    face = [(452, 222), (480, 212), (530, 208), (540, 230), (541, 280), (525, 310), (522, 338), (484, 346), (460, 353), (428, 336), (414, 312), (420, 292), (402, 268), (398, 240), (420, 234)], [(416, 186), (418, 168), (450, 150), (485, 150), (515, 168), (526, 182), (480, 184), (440, 194)]
    hair = [(340, 250), (396, 232), (402, 270), (420, 290), (420, 322), (404, 360), (380, 332), (378, 304), (340, 304)], [(390, 210), (398, 184), (424, 176), (441, 188), (400, 208)], [(420, 234), (449, 219), (442, 250), (438, 270), (428, 248)]
    brows = [(458, 234), (474, 217), (502, 232), (498, 238), (476, 228)], [(518, 240), (530, 225), (549, 220), (546, 234)]
    tash = [(452, 347), (460, 292), (480, 281), (505, 288), (530, 282), (541, 300), (541, 347), (524, 326), (522, 300), (500, 298), (472, 298), (470, 322)], [(481, 332), (500, 317), (523, 326), (518, 352), (510, 382), (498, 370)]
    teeth = [(476, 294), (520, 300), (510, 313), (490, 313)]
    band = [(388, 218), (440, 188), (500, 176), (532, 180), (541, 213), (500, 207), (440, 219), (390, 242)]
    oap('hippy', PINK_IRON, [
        *grandad_body(), (FAIR, 'all', face), (PINK_IRON, 'all', [band]), (CREAM, 'unred', [band]), (WHITE, 'grey', [*hair, *brows, *tash, teeth]),
        (STEEL, 'all', [dot(485, 251, 19), dot(533, 251, 15, 19)]), (STEEL, 'grey', [[(424, 240), (468, 248), (468, 257), (424, 249)], [(500, 244), (520, 244), (520, 253), (500, 253)]]), (LIME, 'all', [dot(485, 251, 15), dot(534, 251, 12, 15)])],
        body=('../grandad/detailed.jpg', [*grandad_head(), *grandad_body()]), wisps=True)


# (the background, seen through a gap)
GAP = [(0, (12, 10, 22))]


def jogger_body():
    every = [(144, 280), (735, 280), (735, 1152), (144, 1152)]
    zip_ = [(463, 364), (480, 364), (478, 384), (478, 404), (476, 424), (470, 424), (468, 384)], [(477, 442), (483, 440), (484, 480), (479, 520), (486, 560), (481, 588), (479, 612), (468, 612), (470, 588), (478, 558), (471, 520), (476, 480)]
    bag = [(268, 648), (268, 610), (285, 545), (302, 536), (322, 539), (384, 556), (394, 560), (496, 384), (512, 388), (406, 570), (404, 584), (396, 610), (390, 648), (380, 659), (330, 653)]
    strap = [(300, 540), (332, 464), (341, 482), (318, 540)]
    clasp = [(310, 588), (326, 590), (320, 614), (305, 610)]
    shoes = [(520, 1040), (520, 990), (536, 942), (548, 940), (566, 944), (580, 943), (583, 934), (604, 929), (616, 934), (640, 944), (710, 1000), (710, 1040)], [(190, 1050), (190, 1000), (232, 965), (228, 950), (254, 944), (260, 939), (272, 938), (288, 941), (294, 952), (322, 950), (332, 1000), (330, 1030)]
    soles = [(656, 1026), (668, 1012), (678, 1002), (690, 998), (700, 1010), (690, 1030), (650, 1034)], [(200, 1032), (214, 1024), (222, 1014), (240, 1016), (248, 1030), (270, 1042), (200, 1050)]
    return [(WHITE, 'stripe', [every]), (STEEL, 'grey', zip_), (LEATHERY, 'all', [bag, strap]), (GAP, 'all', [[(342, 482), (347, 492), (335, 520), (334, 543), (315, 541)]]), (BRONZE, 'all', [clasp]), (WHITE, 'all', shoes), (APRON, 'all', soles)]


def jogger():
    scarf = [(340, 284), (420, 140), (530, 140), (535, 166), (520, 168), (500, 160), (470, 176), (446, 206), (434, 240), (434, 270), (442, 300), (458, 322), (468, 328), (482, 336), (496, 342), (510, 352), (524, 404), (488, 382), (478, 352), (468, 350), (460, 376), (426, 406), (434, 356), (446, 338), (396, 302), (360, 305)]
    face = [(448, 222), (480, 206), (500, 196), (524, 196), (536, 214), (546, 236), (542, 262), (538, 284), (528, 304), (523, 322), (515, 332), (500, 336), (482, 332), (464, 324), (446, 302), (437, 272), (437, 252)]
    hair = [(434, 250), (424, 238), (440, 206), (460, 184), (484, 166), (504, 158), (530, 166), (548, 164), (556, 184), (560, 214), (575, 212), (568, 232), (548, 228), (536, 216), (526, 197), (500, 197), (482, 202), (474, 214), (456, 218), (448, 238)]
    brows = [(462, 234), (476, 226), (490, 232), (504, 243), (498, 246), (480, 236)], [(520, 244), (530, 234), (544, 230), (544, 236), (528, 245)]
    eyes = [(471, 246), (494, 246), (494, 256), (474, 255)], [(519, 246), (536, 246), (535, 256), (521, 256)]
    neck = [(464, 350), (482, 350), (480, 362), (464, 364)]
    oap('jogger', CYAN_IRON, [*jogger_body(), (CREAM, 'unred', [scarf]), (FAIR, 'all', [face, neck]), (WHITE, 'grey', [hair, *brows, *eyes])])


# (without the headscarf: the top of her zip and of the bag's strap)
OPEN_COLLAR = [(STEEL, 'grey', [[(466, 340), (482, 340), (482, 372), (478, 420), (466, 420), (468, 372)]]), (LEATHERY, 'all', [[(503, 338), (517, 334), (516, 350), (506, 400), (488, 400), (500, 368)]])]


def swimmer():
    """The jogger in a swimming cap with rubber flowers, and goggles."""
    cap = [(362, 128), (560, 128), (560, 232), (544, 232), (530, 209), (500, 205), (465, 213), (440, 238), (428, 262), (428, 290), (447, 324), (430, 316), (412, 298), (395, 292), (362, 272)]
    face = [(438, 242), (460, 215), (500, 207), (530, 211), (542, 232), (547, 280), (539, 306), (520, 332), (490, 337), (472, 345), (440, 330), (429, 300), (429, 262)]
    goggles = [(384, 234), (440, 246), (462, 232), (486, 230), (502, 240), (506, 248), (518, 248), (526, 234), (550, 232), (558, 252), (548, 272), (524, 272), (516, 259), (503, 261), (490, 276), (466, 275), (442, 262), (384, 247)]
    middles = [dot(x, y, 5) for x, y in ((446, 152), (401, 180), (450, 188), (503, 176), (379, 225), (415, 222), (395, 265))]
    oap('swimmer', MINT_IRON, [
        *jogger_body(), *OPEN_COLLAR, (CREAM, 'unred', [cap]), (FAIR, 'all', [face]), (GOLD, 'all', middles), (LEATHERY, 'all', [goggles]),
        (DENIM, 'all', [dot(481, 252, 20, 15), dot(538, 252, 15, 15), [(449, 249), (463, 239), (460, 252), (464, 266)]])], wisps=True)


def tennis():
    """The jogger with a big perm, a sun visor and sunglasses."""
    visor = [(380, 234), (404, 200), (440, 182), (458, 178), (480, 164), (512, 164), (530, 186), (580, 200), (595, 216), (575, 227), (545, 223), (530, 207), (500, 217), (470, 222), (430, 212), (395, 232), (384, 242)]
    curls = [(330, 95), (580, 95), (560, 190), (536, 190), (524, 168), (500, 163), (468, 170), (460, 182), (436, 180), (400, 204), (404, 212), (380, 238), (420, 214), (446, 214), (440, 262), (404, 262), (418, 292), (395, 300), (340, 262)], [(530, 206), (546, 210), (554, 232), (536, 232)]
    face = [(444, 216), (480, 222), (530, 208), (540, 230), (541, 275), (529, 300), (524, 322), (514, 335), (494, 335), (472, 344), (440, 330), (420, 308), (420, 292), (400, 262), (440, 258)]
    glasses = [(430, 241), (454, 241), (462, 232), (494, 231), (508, 243), (520, 243), (528, 234), (556, 233), (563, 245), (553, 274), (530, 277), (519, 252), (508, 252), (498, 274), (476, 279), (458, 272), (452, 251), (430, 251)]
    glass = [(461, 240), (492, 236), (505, 244), (502, 262), (492, 274), (470, 274), (460, 258)], [(522, 244), (532, 238), (553, 236), (554, 250), (546, 271), (530, 273), (523, 258)]
    oap('tennis', ICE_IRON, [
        *jogger_body(), *OPEN_COLLAR, (FAIR, 'all', [face]), (DENIM, 'all', [visor]), (WHITE, 'grey', curls), (WHITE, 'grey', [[(458, 232), (474, 222), (504, 236), (500, 243), (478, 232)], [(520, 240), (532, 226), (544, 224), (542, 232)]]),
        (WHITE, 'all', [glasses, dot(423, 289, 8)]), (BOOTS, 'all', glass), (RED, 'all', [[(499, 301), (508, 298), (521, 298), (518, 310), (508, 313)]])])


def pirate(name, cloth, areas, body=None):
    """A skeleton pirate in clothes of this colour. `areas`: the rest (see flat). His arms go beside the drawing, the sleeve
    with a dark inside. `body`: the areas of whoever he shares his body with (the picture is theirs), for a whole chest."""
    every = [(0, 0), (864, 0), (864, 1152), (0, 1152)]
    skull = [(396, 205), (550, 195), (552, 275), (530, 300), (524, 345), (478, 348), (436, 320), (430, 286), (398, 268)]
    bones = [(10, 338), (120, 352), (206, 358), (220, 392), (206, 412), (125, 418), (100, 456), (10, 462)], [(540, 742), (612, 742), (612, 832), (560, 832)], [(550, 836), (612, 836), (616, 950), (720, 985), (720, 1045), (530, 1040), (540, 960)]
    eyes = dot(482, 246, 17), dot(523, 247, 12, 16)
    between = [(136, 388), (165, 383), (200, 380), (204, 385), (165, 390), (142, 392)]
    ready = lambda some: [(cloth, 'all', twice(every)), (IVORY, 'bone', twice(every)), (IVORY, 'unred', twice(skull, *bones)), (GAP, 'all', twice(between)), (FLAME, 'strong', twice(*eyes)), *((ramp, test, twice(*polys)) for ramp, test, polys in some)]
    lines = [(2 * 150, 2 * 378, 2 * 172, 2 * 393), (2 * 583, 2 * 846, 2 * 598, 2 * 930)]
    flat(name, BOOTS, [], no_red=True, warm_edge=100, ink=lines, areas=ready(areas))
    panel(name, pirate_spec.SLEEVE_BOX, pirate_spec.ARM, hole=pirate_spec.SLEEVE_HOLE)
    panel(name, pirate_spec.FORE_BOX, pirate_spec.ARM)
    if body:
        picture, some = body
        flat(name, BOOTS, [], no_red=True, warm_edge=100, src=picture, out_name='body', areas=ready(some))
        beside(name, 'body', oap_spec.CHEST_BOX, 1)


# (the open coats: the ribs, the belt with its buckle, and the buttons)
RIBS = [(IVORY, 'unred', [[(406, 280), (444, 300), (460, 326), (520, 338), (532, 480), (524, 536), (396, 536), (404, 490), (418, 400)]])]
BELT = [(LEATHERY, 'unred', [[(328, 518), (400, 536), (440, 538), (505, 534), (548, 518), (548, 570), (505, 586), (462, 588), (398, 616), (388, 612), (400, 582), (328, 556)]]), (GOLD, 'unred', [[(438, 532), (504, 530), (504, 592), (440, 594), (440, 576), (490, 580), (492, 546), (452, 546), (452, 578), (440, 578)]])]
PLAIN_COAT = [*RIBS, *BELT, (GOLD, 'unred', [dot(403, 390, 9), dot(400, 428, 9), dot(394, 465, 9), dot(386, 502, 9), dot(377, 594, 9)])]
TRIMMED_COAT = [*RIBS, *BELT, (GOLD, 'unred', [dot(387, 395, 9), dot(393, 428, 9), dot(398, 464, 8), dot(543, 394, 8, 9), dot(541, 428, 7, 9), dot(536, 462, 6, 8)])]
STRIPED_SHIRT = [(CREAM, 'unred', [[(170, 340), (300, 300), (420, 306), (480, 372), (560, 306), (600, 420), (545, 420), (545, 548), (345, 548), (340, 420), (200, 430)]]), (IVORY, 'unred', [[(398, 312), (420, 284), (440, 290), (505, 338), (488, 354), (460, 366), (430, 356), (408, 336)]]),
                 (APRON, 'unred', [[(342, 540), (460, 556), (540, 540), (540, 572), (515, 580), (512, 618), (490, 618), (478, 584), (456, 590), (452, 638), (430, 638), (440, 584), (342, 566)]])]


def gunner():
    tash = [(434, 306), (452, 304), (464, 290), (480, 279), (500, 277), (522, 277), (538, 288), (548, 304), (560, 314), (546, 326), (530, 318), (516, 298), (504, 298), (490, 302), (476, 316), (456, 324), (438, 318)]
    brows = [(456, 228), (468, 216), (482, 218), (494, 230), (507, 234), (500, 246), (486, 238), (472, 230)], [(516, 242), (528, 230), (546, 222), (548, 238), (534, 240), (520, 248)]
    return [*TRIMMED_COAT, (WHITE, 'all', [tash]), (WHITE, 'strong', brows)]


def captain():
    beard = [(416, 290), (430, 278), (438, 286), (448, 306), (462, 320), (478, 332), (490, 334), (500, 324), (514, 332), (520, 308), (524, 290), (536, 300), (540, 330), (532, 360), (536, 392), (526, 408), (518, 390), (516, 412), (506, 432), (494, 408), (498, 384), (488, 354), (478, 364), (480, 400), (468, 418), (460, 398), (466, 384), (460, 354), (442, 352), (426, 330)]
    ties = [(464, 380), (478, 380), (478, 391), (464, 391)], [(496, 392), (514, 392), (514, 404), (496, 404)], [(518, 374), (532, 374), (532, 384), (518, 384)]
    pirate('captain', IRON_RED, [*TRIMMED_COAT, (BOOTS, 'dull', [beard]), (GOLD, 'strong', ties), (GOLD, 'strong', [dot(489, 307, 6, 9)])], body=('../gunner/detailed.jpg', gunner()))


def cook():
    hat = [(350, 100), (580, 100), (575, 205), (540, 216), (500, 204), (450, 212), (408, 240), (396, 232), (350, 230)]
    pirate('cook', ROSE_IRON, [*TRIMMED_COAT, (WHITE, 'all', [hat])])


def corsair():
    patch = [(462, 204), (478, 206), (516, 230), (540, 228), (544, 250), (532, 266), (516, 258), (514, 238)]
    tash = [(466, 276), (480, 274), (482, 282), (506, 276), (514, 278), (532, 280), (540, 274), (552, 280), (546, 294), (530, 294), (512, 286), (494, 294), (474, 292)]
    pirate('corsair', ORCHID_IRON, [*PLAIN_COAT, (BOOTS, 'dull', [patch, tash]), (GOLD, 'strong', [dot(422, 284, 17, 22)])])


def punk():
    hair = [(350, 90), (570, 90), (570, 176), (530, 176), (510, 200), (490, 186), (462, 170), (430, 180), (406, 204), (400, 232), (402, 252), (396, 284), (350, 270)]
    glasses = [(412, 236), (424, 234), (464, 238), (472, 226), (490, 226), (506, 238), (516, 238), (526, 228), (540, 228), (552, 246), (544, 264), (526, 266), (516, 252), (504, 250), (494, 266), (474, 266), (462, 248), (424, 244), (412, 254)]
    pirate('punk', PINK_IRON, [*PLAIN_COAT, (LIME, 'all', [hair]), (BOOTS, 'all', [glasses]), (GOLD, 'strong', [[(396, 246), (410, 246), (418, 256), (440, 262), (434, 294), (414, 290), (400, 276)]])])


def cabin_boy():
    hat = [(340, 90), (560, 90), (546, 170), (528, 188), (470, 210), (398, 226), (340, 196)]
    pirate('cabinBoy', CYAN_IRON, [*STRIPED_SHIRT, (WHITE, 'all', [hat])])


def parrot():
    bird = [(365, 40), (545, 40), (540, 135), (510, 170), (510, 180), (492, 180), (478, 172), (482, 184), (460, 182), (452, 170), (430, 166), (365, 166)]
    pirate('parrot', MINT_IRON, [*STRIPED_SHIRT, (FLAME, 'strong', [dot(523, 246, 15, 20)]), (None, 'all', [bird])])


def sailor():
    cap = [(355, 95), (580, 95), (585, 222), (540, 224), (530, 214), (470, 216), (430, 208), (392, 230), (385, 218), (355, 216)]
    band = [(386, 204), (420, 186), (470, 170), (520, 168), (545, 180), (545, 192), (575, 214), (560, 224), (530, 214), (480, 218), (430, 200), (390, 230)]
    hair = [(255, 262), (340, 264), (380, 256), (386, 236), (396, 222), (430, 204), (460, 212), (452, 228), (436, 254), (416, 262), (410, 276), (390, 290), (360, 304), (255, 308)]
    pirate('sailor', ICE_IRON, [*STRIPED_SHIRT, (WHITE, 'all', [cap]), (BOOTS, 'dull', [band]), (GOLD, 'strong', [cap]), (BLOND, 'all', [hair]), (PINK, 'redder', [[(285, 280), (330, 280), (330, 305), (285, 305)]]), (GOLD, 'strong', [dot(420, 286, 17, 22)])])


# (a ninja's wraps, belt and shoes: slate, whatever the colour of the clothes)
WRAPS = [(0, INK), (32, (34, 40, 54)), (58, (66, 76, 96)), (86, (106, 118, 142)), (122, (158, 170, 192))]


def ninja(name, cloth, areas, body=None, wisps=False):
    """A ninja in clothes of this colour. `areas`: the rest (see flat). The arms go beside the drawing: the sleeve once more
    with its cloth carried on under the wraps. `body`, `wisps`: see oap()."""
    every = [(0, 0), (864, 0), (864, 1152), (0, 1152)]
    fists = [(15, 345), (62, 366), (76, 367), (96, 379), (117, 383), (128, 398), (124, 416), (110, 440), (90, 455), (15, 455)]
    arms = [(60, 355), (76, 366), (96, 378), (117, 383), (128, 398), (126, 425), (208, 425), (217, 408), (219, 394), (214, 372), (196, 350), (180, 345)]
    right = lambda poly: [(862 - x, y) for x, y in poly]
    legs = [(520, 844), (560, 847), (590, 846), (616, 838), (612, 930), (700, 985), (700, 1035), (525, 1020)], [(255, 832), (290, 845), (330, 850), (350, 846), (330, 960), (325, 1010), (240, 1050), (190, 1050), (190, 1000), (245, 950)]
    belt = [(344, 512), (350, 514), (400, 526), (450, 528), (490, 525), (526, 516), (526, 548), (500, 560), (460, 566), (410, 564), (370, 556), (344, 546)]
    ready = lambda some, sleeve=False: [(cloth, 'all', twice(every)), *([] if sleeve else [(WRAPS, 'grey', twice(arms, right(arms)))]), (WRAPS, 'all', twice(*legs, belt)), (FAIR, 'flesh' if sleeve else 'all', twice(fists, right(fists))), *((ramp, test, twice(*polys)) for ramp, test, polys in some)]
    flat(name, BOOTS, [], no_red=True, warm_edge=100 if wisps else 0, areas=ready(areas))
    flat(name, BOOTS, [], no_red=True, warm_edge=100 if wisps else 0, out_name='sleeve', areas=ready([], True))
    beside(name, 'sleeve', ninja_spec.SLEEVE_BOX, ninja_spec.ARM)
    beside(name, 'sheet', ninja_spec.FORE_BOX, ninja_spec.ARM)
    if body:
        picture, some = body
        flat(name, BOOTS, [], no_red=True, src=picture, out_name='body', areas=ready(some))
        beside(name, 'body', ninja_spec.CHEST_BOX, 1)


# (the mesh shirt under the robe)
MESH = [(WRAPS, 'grey', [[(446, 368), (475, 378), (492, 372), (468, 414)]])]
SWORD = [(BOOTS, 'all', [[(272, 190), (285, 172), (312, 172), (378, 262), (384, 280), (370, 300), (345, 306), (325, 298)]]), (GOLD, 'pale', [[(290, 190), (308, 190), (362, 268), (344, 282)]]), (GOLD, 'all', [[(326, 296), (336, 284), (358, 276), (374, 266), (382, 272), (378, 282), (350, 296), (334, 304)], [(280, 194), (288, 182), (306, 178), (314, 188), (298, 194), (292, 206)]]),
         (WRAPS, 'all', [[(526, 512), (536, 510), (600, 585), (596, 606), (572, 606), (550, 580), (526, 545)]]),
         # (the background, between the scabbard and the hip)
         (GAP, 'all', [[(527, 547), (531, 545), (558, 592), (562, 606), (550, 584), (536, 562)]])]


# (the shogun's armour: its gold cords and edges, and the skin at the neck)
ARMOURED = [(GOLD, 'unred', [[(300, 325), (560, 325), (560, 516), (300, 516)]]), (FAIR, 'flesh', [[(414, 286), (424, 288), (478, 350), (472, 366), (440, 338), (416, 300)]])]
# (the shogun's jaw, on his chest: only shade under another chin)
UNDER_CHIN = [([(0, INK)], 'all', [[(426, 286), (440, 306), (462, 332), (474, 342), (496, 344), (514, 342), (528, 322), (530, 296), (520, 270), (440, 260)]])]


def shogun_head():
    face = [(446, 236), (470, 231), (540, 236), (543, 266), (522, 274), (510, 264), (498, 272), (478, 274), (456, 266), (446, 256)]
    mask = [(436, 252), (452, 254), (470, 266), (496, 268), (510, 254), (522, 268), (542, 256), (544, 284), (528, 300), (520, 336), (492, 338), (466, 328), (442, 300), (432, 280)]
    tash = [(457, 290), (470, 288), (490, 284), (504, 282), (520, 282), (534, 288), (544, 290), (536, 300), (516, 298), (500, 294), (488, 300), (466, 298)]
    teeth = [(474, 294), (524, 296), (522, 316), (474, 316)]
    rope = [(428, 246), (438, 248), (442, 280), (456, 306), (468, 318), (462, 328), (444, 306), (430, 276)]
    return [(GOLD, 'unred', [[(396, 96), (450, 104), (482, 128), (468, 160), (480, 185), (500, 197), (530, 194), (540, 180), (540, 150), (518, 135), (560, 104), (592, 104), (556, 170), (546, 200), (520, 221), (490, 216), (456, 190), (436, 150)], [(380, 184), (452, 216), (450, 262), (380, 232)], [(546, 196), (575, 190), (588, 230), (548, 264)]]),
            # (the background, between the far flap and his shoulder)
            (GAP, 'all', [[(520, 297), (530, 294), (548, 300), (564, 306), (560, 315), (530, 312)]]), (FAIR, 'all', [face]), (STEEL, 'dull', [mask]), (APRON, 'unred', [rope]), (IVORY, 'unred', [teeth]), (WHITE, 'all', [tash]),
            (WHITE, 'grey', [[(468, 242), (494, 242), (494, 258), (470, 258)], [(514, 242), (536, 242), (534, 258), (514, 258)]])]


def drifter():
    hat = [(290, 120), (660, 120), (660, 300), (536, 296), (540, 246), (500, 236), (462, 230), (412, 225), (414, 258), (400, 262), (380, 268), (290, 268)]
    face = [(412, 234), (428, 232), (430, 270), (440, 270), (440, 250), (452, 226), (506, 232), (516, 258), (514, 264), (480, 270), (450, 275), (420, 280), (412, 262)]
    hair = [(410, 222), (430, 224), (430, 240), (418, 238), (412, 246)], [(436, 224), (462, 226), (448, 246), (446, 264), (440, 262)], [(504, 232), (544, 242), (536, 280), (520, 266), (508, 244)]
    ninja('drifter', ROSE_IRON, [*ARMOURED, (STRAW, 'unred', [hat]), (FAIR, 'flesh', [face]), (BOOTS, 'dull', hair), (WHITE, 'grey', [[(466, 244), (496, 246), (494, 260), (472, 260)]])])


def oni():
    mane = [(320, 85), (580, 85), (580, 300), (545, 300), (546, 330), (530, 360), (518, 330), (524, 300), (544, 260), (540, 200), (505, 206), (480, 190), (452, 206), (440, 240), (440, 330), (432, 362), (400, 320), (396, 300), (320, 300)]
    horns = [(456, 156), (468, 164), (480, 198), (478, 212), (460, 216), (452, 206), (450, 176)], [(526, 206), (546, 190), (556, 164), (562, 172), (554, 200), (538, 220), (528, 214)]
    brows = [(450, 232), (462, 224), (486, 230), (504, 242), (500, 252), (482, 246), (454, 242)], [(514, 250), (522, 238), (536, 226), (548, 230), (540, 242), (520, 252)]
    ear = [(410, 236), (420, 228), (432, 240), (432, 262), (424, 276), (414, 262)]
    ninja('oni', AMBER_IRON, [*ARMOURED, (WHITE, 'unred', [mane]), (FAIR, 'flesh', [ear]), (IVORY, 'unred', [*horns, [(446, 278), (480, 276), (546, 280), (546, 304), (524, 322), (476, 324), (446, 304)]]), (BOOTS, 'dull', brows), (GOLD, 'strong', [dot(479, 252, 15, 10), dot(525, 253, 10, 10)])],
          body=('../shogun/detailed.jpg', [*ARMOURED, *shogun_head(), *UNDER_CHIN]), wisps=True)


def shadow_head():
    eyes = [(445, 236), (480, 228), (530, 230), (542, 240), (537, 266), (520, 272), (505, 264), (480, 271), (445, 262)]
    return [(FAIR, 'all', [eyes]), (WHITE, 'grey', [[(466, 244), (494, 244), (494, 258), (470, 258)], [(516, 246), (534, 246), (532, 258), (516, 256)]])]


def kunoichi():
    hair = [(385, 112), (475, 112), (472, 152), (530, 172), (552, 200), (552, 236), (538, 232), (532, 200), (520, 188), (500, 186), (492, 226), (446, 226), (450, 200), (430, 206), (400, 222), (402, 190), (412, 176), (386, 176)], [(426, 234), (450, 230), (446, 262), (446, 280), (442, 304), (454, 332), (440, 310), (432, 300), (426, 270)], [(400, 242), (412, 238), (412, 262), (424, 274), (414, 268)], [(534, 262), (548, 258), (546, 296), (528, 326), (534, 300), (526, 306), (532, 284)]
    band = [(400, 222), (430, 206), (448, 198), (446, 226), (492, 226), (498, 188), (528, 190), (540, 230), (480, 230), (430, 236), (402, 244)]
    skin = [(448, 232), (480, 228), (538, 230), (540, 262), (530, 272), (514, 262), (480, 271), (448, 264)], [(410, 240), (420, 234), (428, 244), (428, 270), (420, 272), (410, 256)], [(422, 274), (428, 272), (434, 300), (424, 300), (416, 294)]
    sticks = [(364, 126), (376, 126), (428, 162), (424, 168), (364, 142)], [(466, 152), (466, 144), (508, 114), (514, 120), (480, 152)], [(360, 214), (358, 206), (404, 176), (412, 180), (396, 196)]
    ninja('kunoichi', ORCHID_IRON, [
        *MESH, *SWORD, (BOOTS, 'dull', hair), (GOLD, 'flesh', sticks), (ORCHID_IRON, 'strong', [band]), (GOLD, 'strong', [dot(512, 207, 15, 17)]), (FAIR, 'flesh', skin),
        (WHITE, 'grey', [[(466, 244), (492, 246), (490, 260), (472, 258)], [(514, 246), (534, 246), (530, 260), (516, 260)]]), (GAP, 'all', [[(531, 274), (534, 270), (534, 290), (527, 306), (518, 310), (526, 294)]])],
        body=('../shadow/detailed.jpg', [*MESH, *SWORD, *shadow_head()]))


# (the strap with the throwing stars)
STARS = [(LEATHERY, 'unred', [[(338, 300), (372, 296), (420, 366), (536, 498), (526, 520), (500, 506), (440, 444), (384, 370)]]),
         (STEEL, 'grey', [[(384, 332), (420, 344), (412, 384), (372, 372)], [(414, 384), (452, 390), (440, 430), (402, 422)], [(446, 428), (486, 430), (476, 472), (440, 464)], [(514, 460), (524, 498), (490, 510), (478, 472)]])]


def spark():
    hair = [(370, 85), (575, 85), (575, 160), (542, 200), (500, 190), (450, 196), (406, 216), (370, 212)], [(392, 246), (410, 250), (410, 268), (420, 274), (420, 286), (412, 278), (396, 272)], [(428, 244), (442, 238), (446, 230), (440, 268), (434, 266)]
    rims = [(406, 228), (450, 236), (470, 226), (488, 226), (502, 242), (518, 242), (526, 232), (540, 230), (552, 250), (546, 270), (528, 274), (516, 258), (502, 258), (492, 274), (468, 274), (448, 256), (406, 242)]
    skin = [(410, 238), (424, 236), (436, 260), (444, 236), (450, 256), (470, 276), (446, 280), (430, 276), (420, 276), (410, 256)], [(440, 226), (500, 226), (518, 228), (518, 244), (500, 242), (488, 228), (450, 236)], [(498, 256), (520, 254), (520, 268), (500, 272)], [(418, 276), (430, 276), (448, 306), (466, 330), (440, 316), (420, 296)]
    ninja('spark', CYAN_IRON, [*MESH, *STARS, (ORANGE, 'dull', hair), (ORANGE, 'all', [[(426, 240), (450, 246), (448, 262), (440, 272), (430, 262)]]), (FAIR, 'flesh', skin), (BRONZE, 'unred', [rims]), (AQUA, 'all', [dot(483, 251, 16, 17), dot(535, 252, 11, 16)])])


def frog():
    face = [(446, 240), (470, 234), (500, 230), (532, 234), (538, 246), (531, 274), (514, 264), (480, 274), (443, 275)]
    ninja('frog', MINT_IRON, [
        *MESH, *STARS, (FAIR, 'flesh', [face]), (WHITE, 'grey', [[(462, 250), (490, 250), (488, 262), (468, 262)], [(512, 250), (530, 250), (528, 264), (514, 262)]]),
        (GOLD, 'unred', [dot(433, 156, 25, 26), dot(549, 161, 14, 23)]), (GOLD, 'flesh', [dot(x, y, 3, 7) for x, y in ((427, 217), (440, 219), (456, 215), (472, 209), (487, 206), (504, 204), (532, 207), (545, 213), (554, 219), (562, 221))])])


def kitsune():
    mask = [(440, 160), (466, 118), (474, 118), (486, 150), (488, 168), (506, 168), (536, 122), (546, 126), (548, 200), (544, 240), (540, 280), (542, 300), (530, 314), (504, 328), (478, 326), (452, 310), (434, 282), (430, 240), (434, 196)]
    eyes = [(456, 236), (480, 242), (496, 254), (502, 262), (484, 260), (464, 248)], [(522, 262), (524, 250), (536, 240), (540, 244), (538, 254), (526, 264)], [(514, 286), (536, 284), (536, 292), (524, 300)]
    ninja('kitsune', ICE_IRON, [
        *MESH, *STARS, (WHITE, 'unred', [mask]), (RED, 'redder', [mask]), (BOOTS, 'dull', eyes), (GOLD, 'strong', [dot(427, 281, 13, 14)]), (GOLD, 'strong', [[(476, 276), (490, 274), (508, 292), (506, 300), (480, 298)]]),
        (RED, 'redder', [[(398, 220), (436, 234), (436, 230), (444, 240), (432, 268), (424, 268), (430, 242), (398, 228)]])])


def sneaky():
    twigs = [(340, 70), (590, 70), (590, 180), (536, 186), (526, 180), (500, 148), (440, 150), (440, 160), (456, 162), (450, 184), (440, 190), (442, 236), (424, 236), (424, 190), (412, 164), (388, 172), (340, 172)]
    rope = [(372, 200), (384, 200), (396, 214), (440, 198), (500, 192), (546, 200), (544, 212), (500, 206), (440, 211), (400, 224), (384, 246), (374, 240), (388, 220), (374, 214)]
    face = [(446, 236), (462, 230), (482, 238), (500, 228), (522, 228), (534, 236), (536, 270), (528, 276), (518, 256), (500, 254), (488, 272), (464, 266), (446, 258)]
    brows = [(454, 230), (460, 218), (480, 214), (500, 222), (502, 236), (480, 230), (458, 234)], [(518, 236), (524, 222), (540, 218), (556, 228), (554, 234), (536, 230)]
    tash = [(460, 294), (480, 294), (494, 286), (520, 296), (528, 288), (546, 300), (536, 310), (522, 314), (510, 304), (494, 312), (470, 308)]
    nose = [(506, 250), (514, 250), (524, 262), (530, 284), (522, 296), (508, 294), (500, 290), (490, 286), (490, 276), (500, 270)]
    rims = [(446, 240), (464, 240), (472, 230), (484, 228), (498, 236), (504, 246), (516, 244), (524, 234), (538, 230), (552, 240), (560, 246), (558, 258), (550, 268), (534, 274), (522, 266), (514, 252), (502, 254), (494, 268), (480, 273), (464, 264), (458, 250), (446, 250)]
    ninja('sneaky', PINK_IRON, [
        *MESH, *SWORD, (LEATHERY, 'unred', [twigs]), (LIME, 'green', [twigs]), (APRON, 'unred', [rope]), (FAIR, 'flesh', [face]), (GAP, 'all', [[(538, 240), (552, 244), (550, 266), (536, 272)]]), (BOOTS, 'dull', [rims]), (BROWN, 'unred', [*brows, tash]), (RED, 'all', [nose]),
        (WHITE, 'grey', [[(476, 246), (490, 250), (490, 258), (476, 254)], [(520, 250), (532, 248), (530, 260), (522, 258)]])])


ENEMIES = {
    'breaker': dict(metal=ROSE_IRON, arms=enemy_spec.GORILLA, knees=[[(808, 545), (846, 536), (872, 562), (868, 596), (842, 606), (810, 598), (798, 572)], [(760, 556), (796, 556), (796, 598), (760, 598)]]), 'rammer': dict(metal=AMBER_IRON), 'warlord': dict(metal=VIOLET_IRON, walls=[('sheet', (563, 270), (565, 302))]), 'ronin': dict(metal=ORCHID_IRON, behind=enemy_spec.FOX_TAIL, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES),
    'acidDancer': dict(metal=PINK_IRON, lamp=LIME, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES), 'speeder': dict(metal=CYAN_IRON, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES), 'wraith': dict(metal=MINT_IRON, lamp=AQUA, behind=enemy_spec.BAT_WING, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES), 'seraph': dict(metal=ICE_IRON, lamp=AQUA, behind=enemy_spec.EAGLE_WING, arms=enemy_spec.SLIM, knees=enemy_spec.SLIM_KNEES),
}
OTHERS = {'lion': lion, 'tinMan': tin_man, 'scarecrow': scarecrow, 'titan': titan, 'granny': granny, 'bobble': bobble, 'biker': biker, 'grandad': grandad, 'angler': angler, 'hippy': hippy, 'jogger': jogger, 'swimmer': swimmer, 'tennis': tennis,
          'captain': captain, 'cook': cook, 'gunner': lambda: pirate('gunner', AMBER_IRON, gunner()), 'bosun': lambda: pirate('bosun', VIOLET_IRON, PLAIN_COAT), 'corsair': corsair, 'punk': punk, 'cabinBoy': cabin_boy, 'parrot': parrot, 'sailor': sailor,
          'shogun': lambda: ninja('shogun', IRON_RED, [*ARMOURED, *shogun_head()], body=('detailed.jpg', [*ARMOURED, *shogun_head(), *UNDER_CHIN])), 'drifter': drifter, 'oni': oni, 'shadow': lambda: ninja('shadow', VIOLET_IRON, [*MESH, *SWORD, *shadow_head()]), 'kunoichi': kunoichi, 'spark': spark, 'frog': frog, 'kitsune': kitsune,
          'sneaky': sneaky}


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
