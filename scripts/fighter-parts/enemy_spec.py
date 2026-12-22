"""What the enemies drawn from the Titan's picture share (Gemini drew them in its pose, joint for joint): where the body's
joints are, the legs, and the arm. Each enemy's joints.py gives its own head and chest, and whatever else differs.

The upper arm is one Gemini piece in the enemy's colour, with an iron ball at each end (ball_arm in neon.py), and the
forearm is the enemy's own, resized: both lie to the right of the drawing. The forearm starts just outside the elbow's
ball, which is drawn over it, so it looks the same however the arm bends. The shoulder plate is drawn again over the near
arm ('plate'), so the arm comes out from under it."""

# The arms beside each drawing: the upper arm at this size, then a box of the drawing at that size (its forearm)
ARM_BOX = (72, 112, 602, 266)
FORE_BOX = (0, 300, 292, 460)
TITAN = (0.46, None, 1)
HEAVY = (0.47, FORE_BOX, 1.08)
GORILLA = (0.5, (60, 190, 520, 432), 0.7)
SLIM = (0.36, None, 1)
# What grows out of an enemy's back, drawn behind it: its picture, the box it is in there, and its size
BAT_WING = ('wing', (40, 50, 1310, 700), 0.36)
EAGLE_WING = ('wing', (40, 120, 1310, 645), 0.38)
FOX_TAIL = ('tail', (80, 220, 1070, 645), 0.34)
# Where the bare iron knees (and an elbow) are, in the Titan's pose and in the fox's
KNEES = [[(558, 758), (600, 752), (626, 775), (626, 822), (602, 840), (576, 834), (558, 812)], [(514, 778), (552, 774), (554, 822), (518, 828)], [(196, 340), (238, 340), (238, 442), (196, 442)]]
SLIM_KNEES = [[(560, 758), (586, 752), (600, 772), (600, 818), (588, 836), (566, 824), (560, 796)], [(530, 780), (556, 784), (558, 818), (534, 820)]]


def upper_arm(sheet_width, arms):
    """The upper arm where neon.py put it: right of a sheet this wide. Its joints are the middles of its balls."""
    k = arms[0]
    x, y = lambda v: round(sheet_width + (v - ARM_BOX[0]) * k), lambda v: round((v - ARM_BOX[1]) * k)
    return {'poly': [(x(74), 0), (x(600), 0), (x(600), y(264)), (x(74), y(264))], 'a': (x(149), y(189)), 'b': (x(525), y(189))}


def beside(sheet_width, arms):
    """Turns a point of the drawing into the same point of its forearm's copy, beside the upper arm."""
    k, (bx, by, _, _), f = arms
    left = sheet_width + int(round((ARM_BOX[2] - ARM_BOX[0]) * k))
    return lambda p: (round(left + (p[0] - bx) * f), round((p[1] - by) * f))


def behind(sheet_width, arms, what, a, b):
    """The wing or tail where neon.py put it: right of the arm. `a` is where it is joined on and `b` its tip, in its picture."""
    _, (x0, y0, x1, y1), k = what
    left = sheet_width + int(round((ARM_BOX[2] - ARM_BOX[0]) * arms[0]))
    at = lambda p: (round(left + (p[0] - x0) * k), round((p[1] - y0) * k))
    return {'poly': [at((x0 + 6, y0 + 6)), at((x1 - 6, y0 + 6)), at((x1 - 6, y1 - 6)), at((x0 + 6, y1 - 6))], 'a': at(a), 'b': at(b)}


NECK_OPEN = [[(384, 262), (404, 266), (426, 304), (470, 326), (494, 338), (482, 352), (440, 348), (412, 332), (390, 304)]]
COLLAR_OPEN = [[(384, 262), (404, 266), (420, 318), (490, 328), (558, 326), (560, 352), (440, 346), (404, 326), (386, 290)]]
TORSO = [(252, 352), (258, 322), (296, 296), (345, 286), (366, 274), (384, 268), (402, 272), (424, 304), (470, 326), (500, 336), (548, 336), (560, 306), (592, 310), (612, 344), (610, 386), (590, 386), (588, 430), (574, 440), (562, 480), (534, 532),
         (524, 560), (546, 570), (550, 602), (530, 612), (518, 655), (494, 694), (478, 704), (410, 702), (398, 690), (392, 645), (374, 622), (342, 610), (330, 600), (336, 570), (358, 558), (350, 532), (318, 490), (298, 436), (302, 400), (300, 352)]
THIGH = {'poly': [(532, 596), (562, 594), (596, 650), (614, 720), (616, 752), (636, 775), (636, 830), (614, 846), (588, 846), (565, 834), (512, 834), (504, 786), (466, 716), (468, 698), (492, 697), (518, 655), (530, 612)],
         'a': (536, 655), 'b': (574, 797), 'ra': 54, 'rb': 50}
SHIN = {'poly': [(498, 775), (644, 765), (644, 850), (640, 938), (706, 990), (712, 1050), (560, 1050), (508, 1024), (524, 950), (526, 905), (494, 870)], 'a': (574, 797), 'b': (598, 1000), 'ra': 48}


PLATE = [(248, 352), (258, 318), (296, 292), (345, 284), (368, 306), (382, 345), (380, 374), (322, 382), (302, 346)]
FAR_PLATE = [(556, 304), (592, 308), (614, 344), (612, 388), (566, 382), (556, 340)]


def forearm(poly, elbow=(218, 390), fist=(76, 402)):
    """The forearm, given in the drawing's own pixels."""
    at = beside(864, HEAVY)
    return {'poly': [at(p) for p in poly], 'a': at(elbow), 'b': at(fist), 'mirror': True}


def spec(head, top_head, torso=None, top_torso=None, fore=((0, 340), (30, 340), (192, 334), (199, 352), (199, 434), (190, 446), (0, 460)), thigh=None, shin=None, plate=PLATE, top_plate=FAR_PLATE, pieces=(), **more):
    """Without a front chest of its own, its chest is the same from the front (it is drawn three quarters on)."""
    chest = {'poly': TORSO, 'a': (442, 640), 'b': (442, 425), 'open': COLLAR_OPEN, **(torso or {})}
    front = dict(top_neck=more.pop('top_neck', (446, 322)), top_shoulders=more.pop('top_shoulders', ((582, 396), (335, 398))), top_hips=more.pop('top_hips', ((496, 640), (388, 640))))
    return {
        'line': 5, 'neck': (446, 322), 'shoulders': ((335, 398), (582, 396)), **front, **more,
        'pieces': {
            'head': {'a': (446, 322), 'b': (470, 225), 'open': NECK_OPEN, **head},
            'torso': chest,
            'UpperArm': upper_arm(864, HEAVY),
            'Forearm': fore if isinstance(fore, dict) else forearm(fore),
            'Thigh': thigh or THIGH,
            'Shin': shin or SHIN,
            'topHead': {'a': front['top_neck'], 'b': (front['top_neck'][0], 225), 'open': NECK_OPEN, **top_head},
            'topTorso': {**chest, **(top_torso or {})},
            'plate': {'of': 'torso', 'poly': plate},
            'topPlate': {'of': 'topTorso', 'poly': top_plate},
            **dict(pieces),
        },
    }
