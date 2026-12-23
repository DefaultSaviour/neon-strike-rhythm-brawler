"""What the big granny shares with the two others who have her body: her limbs, and where neon.py puts them beside her
drawing: her sleeve, her bare forearm, her trousers
and her stocking, each carried on under whatever covers it in the drawing."""

# Her arms are drawn short: this much bigger, both pieces alike
ARM = 1.15
SLEEVE_BOX = (150, 285, 400, 455)
FORE_BOX = (15, 335, 230, 460)
THIGH_BOX = (440, 560, 660, 830)
SHIN_BOX = (490, 700, 720, 1060)

_lefts, _x = {}, 864
for _box, _k in ((SLEEVE_BOX, ARM), (FORE_BOX, ARM), (THIGH_BOX, 1), (SHIN_BOX, 1)):
    _lefts[_box] = (_x, _k)
    _x += round((_box[2] - _box[0]) * _k)


def at(box):
    """Turns a point of the drawing into the same point of the limb's panel."""
    left, k = _lefts[box]
    return lambda p: (round(left + (p[0] - box[0]) * k), round((p[1] - box[1]) * k))


def edge(line, wide=9):
    """The strip along a line where a cut gets no neon outline"""
    return [[(x, y - wide) for x, y in line] + [(x, y + wide) for x, y in reversed(line)]]


def tuck(line, up=24):
    """The same line, higher in its middle: a chest cut there goes on under the chin, so no gap shows when the head lifts"""
    n = len(line) - 1
    return [(x, round(y - up * min(1, 6 * (i / n) * (1 - i / n)))) for i, (x, y) in enumerate(line)]


def limbs():
    sleeve, fore, thigh, shin = (at(b) for b in (SLEEVE_BOX, FORE_BOX, THIGH_BOX, SHIN_BOX))
    put = lambda f, poly: [f(p) for p in poly]
    k = ARM
    return {
        'UpperArm': {'poly': put(sleeve, [(174, 343), (200, 330), (262, 316), (322, 296), (340, 296), (340, 436), (298, 430), (240, 448), (176, 444), (163, 418), (158, 392), (162, 364)]), 'a': sleeve((322, 368)), 'b': sleeve((180, 392)), 'ra': round(63 * k), 'mirror': True},
        'Forearm': {'poly': put(fore, [(16, 340), (150, 345), (170, 354), (196, 353), (208, 366), (213, 385), (213, 400), (208, 418), (198, 428), (176, 429), (150, 440), (16, 455)]), 'a': fore((176, 391)), 'b': fore((76, 402)), 'ra': round(35 * k), 'inked': [put(fore, [(166, 336), (230, 336), (230, 459), (166, 459)])], 'mirror': True},
        'Thigh': {'poly': put(thigh, [(442, 562), (658, 562), (658, 742), (640, 752), (632, 776), (622, 766), (610, 761), (590, 773), (562, 787), (540, 799), (522, 812), (488, 812), (488, 795), (500, 780), (442, 740)]), 'a': thigh((524, 655)), 'b': thigh((572, 797)), 'ra': 69},
        'Shin': {'poly': put(shin, [(492, 702), (718, 702), (718, 1058), (492, 1058)]), 'a': shin((570, 797)), 'b': shin((598, 1000)), 'ra': 52},
    }


# (where her arms start: a dark seam, no outline)
SEAMS = [[(284, 324), (322, 324), (322, 432), (284, 432)], [(566, 324), (604, 324), (604, 425), (566, 425)]]
SHOULDER_OVER = round(74 * ARM)


def spec(neck_line, head, collar_right, collar_left):
    """Another granny with this body. `neck_line`: where her head ends, left to right. `head`: round the rest of it, right
    to left. `collar_right`, `collar_left`: her chest from each end of that line to the shoulder. The front shows the same drawing."""
    head = {'poly': [*neck_line, *head], 'a': (446, 322), 'b': (470, 225), 'open': edge(neck_line)}
    chest = [(572, 512), (560, 530), (576, 560), (588, 600), (590, 625), (597, 655), (592, 668), (577, 678), (566, 688), (551, 691), (538, 700), (522, 702), (508, 709), (490, 709), (474, 713), (460, 710), (444, 711), (428, 706), (414, 706), (402, 700), (385, 699), (374, 691), (358, 688), (348, 675), (346, 660), (350, 634), (318, 622), (286, 608), (276, 596), (264, 612), (244, 592), (266, 560), (264, 512), (310, 500), (294, 480), (300, 430), (298, 350), (308, 318), (332, 298)]
    torso = {'poly': [*tuck(neck_line), *collar_right, *chest, *collar_left], 'a': (442, 640), 'b': (442, 425), 'open': edge(tuck(neck_line), 16), 'inked': SEAMS}
    return {
        'line': 5, 'neck': (446, 322), 'shoulders': ((330, 372), (575, 376)), 'top_shoulder_over': SHOULDER_OVER, 'shoulder_ring': 72, 'top_head_over': True,
        'top_neck': (446, 322), 'top_shoulders': ((575, 376), (330, 372)), 'top_hips': ((494, 640), (386, 640)),
        'pieces': {'head': head, 'torso': torso, **limbs(), 'topHead': dict(head), 'topTorso': dict(torso)},
    }
