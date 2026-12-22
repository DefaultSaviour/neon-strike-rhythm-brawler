"""The Stallion: beanie, grey hoodie and joggers, red gloves, boots. Cut by tpose.py from Gemini's detailed drawing of him
(detailed.jpg), made flat neon by neon.py; his leg stands beside him on the sheet, a fifth thinner."""
import tpose

SPEC = {
    'line': 6,
    'neck': (470, 330), 'shoulders': ((354, 398), (564, 396)),
    'pieces': {
        'head': {'poly': [(376, 146), (562, 146), (570, 260), (562, 340), (546, 348), (514, 348), (508, 365), (498, 363), (470, 347), (440, 327), (414, 313), (412, 296), (400, 284), (376, 240)], 'a': (470, 330), 'b': (466, 235),
                 'open': [[(408, 304), (440, 320), (498, 354), (510, 350), (520, 380), (408, 380)]]},
        'torso': {'poly': [(328, 316), (350, 284), (375, 274), (408, 278), (418, 294), (440, 312), (500, 330), (545, 342), (572, 350), (584, 372), (590, 405), (584, 440), (588, 470), (608, 510), (622, 560), (620, 600), (608, 630), (606, 656), (598, 674),
                           (560, 706), (510, 738), (476, 750), (440, 734), (380, 704), (320, 676), (314, 640), (318, 610), (304, 580), (310, 520), (316, 456), (336, 440), (346, 400), (344, 345), (330, 336)], 'a': (470, 655), 'b': (470, 415),
                  'open': [[(424, 290), (550, 290), (550, 346), (500, 336), (440, 318)]]},
        'UpperArm': {'poly': [(180, 330), (394, 330), (394, 440), (330, 456), (180, 480)], 'a': (338, 396), 'b': (234, 408), 'ra': 57, 'rb': 48, 'mirror': True},
        'Forearm': {'poly': [(15, 370), (285, 370), (285, 480), (15, 480)], 'a': (234, 408), 'b': (90, 424), 'ra': 48, 'mirror': True},
        'Thigh': {'poly': [(896, 120), (1064, 120), (1080, 340), (896, 340)], 'a': (965, 104), 'b': (1014, 280), 'ra': 58, 'rb': 48, 'start': (990, 192), 'fill': (108, 120, 134)},
        'Shin': {'poly': [(896, 220), (1090, 220), (1136, 420), (1136, 530), (960, 530), (930, 380)], 'a': (1014, 280), 'b': (1032, 430), 'ra': 47},
    },
}
globals().update(tpose.joints(SPEC))
# His top tier: Gemini's muscular boxer in shorts, made flat neon by neon.py. No beanie, and angry (the user's
# call). W: world units per picture pixel here; each limb's scale makes it that many units from joint to joint.
NO_GREEN = True
TOP_SAME_FLAGS = True
TOP_HEAD_SCALE = 0.95
W = 31 / 720
BODY = 720 / 440


def limb(a, b, units, dim=None, across=None):
    src = {'file': 'top-flat-limbs.png', 'scale': round(units / abs(b[0] - a[0] + b[1] - a[1]) / W, 3), 'a': a, 'b': b}
    if across:
        src['across'] = across
    return {'src': src, 'rigid': True, 'flood': 90, **({'dim': dim} if dim else {})}


U, F = [(40, 210), (810, 210), (810, 630), (40, 630)], [(825, 250), (1750, 250), (1750, 600), (825, 600)]
T, S = [(215, 975), (785, 975), (785, 2085), (215, 2085)], [(1020, 975), (1640, 975), (1640, 2240), (1020, 2240)]
TOP = {
    'topHead': ([(780, 300), (1160, 300), (1160, 640), (1104, 672), (1048, 708), (982, 696), (930, 660), (894, 618), (880, 660), (860, 696), (824, 712), (770, 680)],
                {'flood': 90, 'src': {'file': 'top-flat-head.png', 'scale': BODY, 'a': (985, 840), 'b': (975, 640)}}),
    'topTorso': ([(830, 600), (900, 612), (940, 650), (990, 680), (1040, 690), (1090, 665), (1125, 672), (1200, 700), (1200, 905),
                  (1185, 1000), (1165, 1130), (1172, 1240), (1165, 1292), (1050, 1314), (950, 1318), (850, 1312), (735, 1302),
                  (718, 1240), (745, 1130), (728, 1000), (715, 905), (690, 900), (690, 690), (760, 640)],
                 {'flood': 90, 'src': {'file': 'top-flat-body.png', 'scale': BODY, 'a': (985, 1280), 'b': (985, 840),
                                       'shoulders': {'nearShoulder': (690, 790), 'farShoulder': (1170, 790)}}}),
}
for side, dim in (('Near', None), ('Far', 0.62)):
    TOP[f'top{side}UpperArm'] = (U, limb((244, 420), (618, 420), 20, dim))
    TOP[f'top{side}Forearm'] = (F, limb((984, 422), (1500, 422), 21, dim))
    TOP[f'top{side}Thigh'] = (T, limb((500, 1253), (500, 1849), 27, dim, 0.85))
    TOP[f'top{side}Shin'] = (S, limb((1247, 1201), (1247, 1880), 29, dim, 0.85))

