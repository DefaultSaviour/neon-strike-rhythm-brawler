"""Saw Face, cut from the user's own exploded view (sheet.webp; build_spread.py makes it bigger and
neon.py makes it flat neon: spread.jpg). Every limb is
two rigid pieces: the forearm and shin have a joint ball, which turns under the round end of the upper arm or thigh. His
near forearm holds the whole chainsaw; his inside arm hangs from his own far shoulder and its fist goes on the saw's top
handle (see twinArmsOnHandle). Coordinates are in the pixels of the sheet, times K. His older art is kept in
zz-art/gemini/sawFace/ (v3-old, v2-old and old)."""
K = 3


def s(x, y):
    return (x * K, y * K)


def poly(*pts):
    return [s(x, y) for x, y in pts]


def box(x0, y0, x1, y1):
    return poly((x0, y0), (x1, y0), (x1, y1), (x0, y1))


def piece(a, b, **more):
    """A rigid limb piece at the sheet's own size (none is made bigger, smaller, longer or shorter)."""
    return {'src': {'file': 'spread.jpg', 'scale': 1, 'a': s(*a), 'b': s(*b)}, **more}


BG = (12, 10, 22)
GLOBAL_FLOOD = True
NO_SHOULDER_CAP = True
FOREARM_UNDER = True
CAPSULE_LEGS = True
# (his apron hangs over the tops of his trouser legs)
LEGS_UNDER = True
# (his legs keep their drawn, short shape: the game lowers him until he stands on the floor)
STAND = True
SHOULDERS = {'nearShoulder': s(173, 299), 'farShoulder': s(328, 294)}
J = {
    'head': s(270, 105),
    # (the middle of his neck's lower end, in the head's own drawing: it sits on NECK)
    'neck': s(260, 190),
    'chest': s(260, 338),
    'pelvis': s(263, 552),
    **SHOULDERS,
}
# (the middle of his neck stump: his head is joined on here and turns about it, so it never leaves his body)
NECK = s(271, 247)
# (his near arm goes in front of his head)
HEAD_UNDER = True

# His inside arm: the sheet's left arm
UPPER_LEFT = piece((412, 254), (547, 257), rigid=True)
UPPER_LEFT_BOX = box(364, 210, 582, 297)
FIST = piece((634, 253), (789, 258), rigid=True)
FIST_BOX = box(606, 216, 816, 294)
REAR = piece((634, 253), (779, 256), cap=0.3, points={'grip': s(791, 258), 'pommel': s(772, 273), 'hand': s(779, 256)})
# His outside arm: the sheet's right arm, with the chainsaw
UPPER_RIGHT = piece((438, 357), (428, 443), rigid=True)
UPPER_RIGHT_BOX = box(386, 312, 486, 478)
# (joint b is on the line from his elbow to the tip of the bar, so the tip lands where the game's hits do)
SAW = piece((449, 505), (554, 554), rigid=True, points={
    'grip': s(540, 594), 'tip': s(822, 678), 'rearGrip': s(640, 561), 'rearAlong': s(651, 557),
    # (the top edge of the engine: his inside fist shows above it, over the handle, and goes behind it below)
    'edgeA': s(611, 571), 'edgeB': s(658, 589)})
SAW_BOX = poly((424, 479), (500, 479), (560, 545), (690, 545), (842, 645), (842, 712), (770, 712), (645, 676), (560, 652), (496, 628), (424, 540))
# (both legs are the sheet's right leg: the left one's boot points backwards)
THIGH = piece((519, 701), (551, 827), rigid=True)
THIGH_BOX = poly((468, 655), (545, 655), (574, 672), (598, 720), (598, 870), (468, 870))
SHIN = piece((561, 905), (576, 1077), rigid=True)
SHIN_BOX = poly((516, 873), (620, 873), (620, 1040), (672, 1065), (672, 1130), (516, 1130))
FAR = {'dim': 0.75}
FAR_ARM = {'dim': 0.9}

PARTS = {
    # (the back of his neck keeps its drawn outline, down to where his collar's begins)
    'head': ('neck', 'head', poly((156, 16), (334, 16), (334, 190), (287, 195), (279, 189), (272, 198), (262, 201), (250, 197), (238, 189), (226, 178), (208, 178), (208, 162), (156, 162)), {}),
    'torso': ('pelvis', 'chest', poly((134, 214), (312, 214), (364, 244), (364, 644), (180, 644), (161, 507), (176, 448), (176, 396), (161, 357), (134, 338)), {}),
    'nearUpperArm': (None, None, UPPER_RIGHT_BOX, UPPER_RIGHT),
    'farUpperArm': (None, None, UPPER_LEFT_BOX, {**UPPER_LEFT, **FAR_ARM}),
    'nearForearm': (None, None, FIST_BOX, FIST),
    'farForearm': (None, None, FIST_BOX, {**FIST, **FAR_ARM}),
    'nearThigh': (None, None, THIGH_BOX, THIGH),
    'farThigh': (None, None, THIGH_BOX, {**THIGH, **FAR}),
    'nearShin': (None, None, SHIN_BOX, SHIN),
    'farShin': (None, None, SHIN_BOX, {**SHIN, **FAR}),
}
HANDS = {
    'swordHand': (SAW_BOX, SAW),
    'swordHandRear': (FIST_BOX, {**REAR, **FAR_ARM}),
}
