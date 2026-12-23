"""What the ninjas share. Gemini drew all nine in the slim OAPs' pose, with the same sleeves, wrapped arms and trousers, to
the pixel. Each one's joints.py gives its head, its chest, and the line where they meet."""
import oap_spec

ARM = oap_spec.ARM
# The sleeve (neon.py paints the wraps over its end like the sleeve: the wrapped forearm lies over it) and the wrapped
# forearm, whose round end is the elbow, bigger, beside the drawing
SLEEVE_BOX = (140, 290, 385, 450)
FORE_BOX = (15, 330, 235, 455)
sleeve = oap_spec.beside(864, SLEEVE_BOX)
_second = 864 + round((SLEEVE_BOX[2] - SLEEVE_BOX[0]) * ARM)
fore = oap_spec.beside(_second, FORE_BOX)
CHEST_LEFT = _second + round((FORE_BOX[2] - FORE_BOX[0]) * ARM)
# (a chest from another picture, with its sword's handle)
CHEST_BOX = (268, 164, 606, 720)
ELBOW = (193, 385)
ARMS = {
    'UpperArm': {'poly': [sleeve(p) for p in ((150, 295), (380, 295), (380, 416), (300, 420), (225, 432), (150, 436))], 'a': sleeve((316, 361)), 'b': sleeve(ELBOW), 'ra': round(52 * ARM), 'rb': round(35 * ARM), 'mirror': True},
    'Forearm': {'poly': [fore(p) for p in ((17, 332), (185, 332), (204, 352), (213, 364), (218, 380), (219, 396), (215, 410), (206, 420), (196, 434), (110, 452), (17, 453))], 'a': fore(ELBOW), 'b': fore((80, 403)), 'mirror': True, 'smooth': 3},
}
# Where the head and the cowl round the neck meet, left to right
COWL = [(398, 268), (408, 282), (424, 300), (444, 318), (462, 330), (484, 336), (504, 334), (516, 324), (522, 308)]
# The robe, from the right end of that line to its left end: the hem hangs over the legs
_RIGHT = [(530, 306), (566, 308), (572, 330), (560, 372), (553, 414), (546, 460), (548, 500), (532, 516)]
_HEM = [(534, 558), (548, 578), (566, 612), (560, 626), (548, 636), (540, 654), (520, 668), (490, 684), (445, 690), (400, 684), (374, 666), (345, 646), (334, 628), (306, 618), (328, 572), (342, 556), (340, 518), (328, 500), (330, 470)]
_LEFT = [(318, 432), (340, 436), (350, 408), (348, 372), (338, 340), (324, 320), (306, 316), (308, 298)]
ROBE = [*_RIGHT, *_HEM, *_LEFT, (376, 296), (394, 276)]
# (under the armour: the collar is low, and the bare neck shows in it)
ARMOUR = [*_RIGHT, *_HEM, *_LEFT]
COLLAR = [(372, 296), (396, 284), (412, 284), (426, 296), (442, 314), (462, 330), (484, 336), (504, 334), (516, 324), (522, 308)]
# (the same with a sword across the back: its scabbard sticks out below, its handle over the shoulder)
SWORD = [*_RIGHT, (546, 510), (596, 582), (596, 602), (578, 610), (560, 602), (536, 562), *_HEM, *_LEFT, (324, 298), (334, 286), (276, 196), (286, 176), (308, 172), (364, 264), (380, 262), (384, 280), (394, 276)]
# (where the arms start, up to the robe's shoulder corners: ink, or a raised arm has a bright hook on it)
SEAMS = [[(290, 288), (326, 288), (336, 318), (336, 418), (296, 418)], [(552, 298), (588, 298), (588, 418), (545, 418), (545, 322)]]
SEAT = ((546, 640), (546, 712), (326, 712), (326, 632), (340, 626), (384, 648), (445, 668), (520, 654))


def spec(head, body=ROBE, neck_line=COWL, chest_line=None):
    """`body`: ROBE, SWORD or ARMOUR. `chest_line`: where the chest ends, for a head that lies over the shoulders too."""
    made = oap_spec.spec(chest_line or neck_line, head, body, joins={'Thigh': 47}, legs=ARMS, up=10, top_shoulder_over=round(58 * ARM), seat=SEAT, side_seat=None)
    for name in ('torso', 'topTorso'):
        made['pieces'][name]['inked'] = SEAMS
    if chest_line:
        for name in ('head', 'topHead'):
            made['pieces'][name].update(poly=[*neck_line, *head], open=oap_spec.edge(neck_line))
    return made


def hanging(made, outline, inside):
    """See oap_spec.hanging"""
    return oap_spec.hanging(made, outline, inside, CHEST_LEFT, CHEST_BOX)


def chest_aside(made):
    """The chest from beside the arms (neon.py's `body`), with nothing of the head left on it."""
    head = made['pieces']['head']
    out = hanging(made, head['poly'], [])
    out['pieces'].update(head=head, topHead=dict(head))
    return out
