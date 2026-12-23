"""What the slim OAPs share (Gemini drew them in one pose, joint for joint): the arms, which lie bigger beside each drawing
(neon.py puts them there), and the legs. Each one's joints.py gives its own head, chest, and the line where they meet."""

from granny_spec import tuck

# Their arms are drawn short: this much bigger, both pieces alike
ARM = 1.12
SLEEVE_BOX = (150, 290, 385, 440)
FORE_BOX = (15, 330, 260, 455)
# (whose chest a head hangs over, with its beard or long hair: that chest comes from the grandad's own picture)
CHEST_BOX = (280, 270, 600, 720)


def beside(left, box):
    """Turns a point of the drawing into the same point of the arm's copy, this far right."""
    return lambda p: (round(left + (p[0] - box[0]) * ARM), round((p[1] - box[1]) * ARM))


sleeve = beside(864, SLEEVE_BOX)
fore = beside(864 + round((SLEEVE_BOX[2] - SLEEVE_BOX[0]) * ARM), FORE_BOX)


def edge(line, wide=9):
    """The strip along a line where a cut gets no neon outline"""
    return [[(x, y - wide) for x, y in line] + [(x, y + wide) for x, y in reversed(line)]]


def hanging(spec, outline, inside, left=864 + round((SLEEVE_BOX[2] - SLEEVE_BOX[0]) * ARM) + round((FORE_BOX[2] - FORE_BOX[0]) * ARM)):
    """A head that hangs over the chest (a beard, long hair): `outline` goes all round it, and has a dark ink line, no neon,
    in the area `inside`. The chest under it is the whole one of whoever shares its body, from beside the arms (CHEST_BOX):
    `left` is where that starts."""
    over = lambda p: (p[0] - CHEST_BOX[0] + left, p[1] - CHEST_BOX[1])
    head = {**spec['pieces']['head'], 'poly': outline, 'open': (), 'inked': [inside], 'smooth': 4}
    moved_piece = lambda c: {**c, 'poly': [over(p) for p in c['poly']], 'a': over(c['a']), 'b': over(c['b']), 'open': [[over(p) for p in q] for q in c['open']], 'inked': [[over(p) for p in q] for q in c['inked']]}
    chest, front = (moved_piece(spec['pieces'][name]) for name in ('torso', 'topTorso'))
    moved = {k: tuple(over(p) for p in spec[k]) if isinstance(spec[k][0], tuple) else over(spec[k]) for k in ('neck', 'shoulders', 'top_neck', 'top_shoulders', 'top_hips')}
    return {**spec, **moved, 'pieces': {**spec['pieces'], 'head': head, 'torso': chest, 'topHead': dict(head), 'topTorso': front}}


SEAMS = [[(296, 318), (336, 318), (336, 418), (296, 418)], [(545, 322), (585, 322), (585, 418), (545, 418)]]


def spec(neck_line, head, torso, legs=(), seat=((556, 642), (556, 710), (332, 710), (332, 642), (364, 660), (445, 676), (524, 660)), side_seat=((544, 616), (516, 654), (482, 680), (445, 686), (404, 680), (370, 654), (342, 618)), up=24, **more):
    """`neck_line`: where the head ends, left to right. `head`: round the rest of it, right to left. `torso`: round the rest
    of the chest, from the right end of that line to its left end. The front shows the same drawing: it is three quarters on."""
    head = {'poly': [*neck_line, *head], 'a': (450, 325), 'b': (468, 225), 'open': edge(neck_line)}
    # (the seat of the trousers goes on into the legs with no outline; where the arms start there is a dark seam)
    front = {'poly': [*tuck(neck_line, up), *torso], 'a': (442, 670), 'b': (442, 425), 'open': [*edge(tuck(neck_line, up), 16), list(seat)], 'inked': SEAMS}
    # (from the side both legs start in the middle: a narrower seat, all outlined, which the near thigh goes on over)
    # (without a `side_seat` a coat hangs over the legs: the chest is the same from the side)
    low = [i for i, (_, y) in enumerate(torso) if y > 600]
    side_view = {} if side_seat else {'thigh_over': None}
    side = {**front, 'poly': [*tuck(neck_line, up), *torso[:low[0]], *side_seat, *torso[low[-1] + 1:]], 'open': edge(tuck(neck_line, up), 16)} if side_seat else dict(front)
    return {
        'line': 5, 'neck': (450, 325), 'shoulders': ((332, 366), (540, 368)),
        'joins': {'UpperArm': round(41 * ARM), 'Thigh': 47}, 'top_shoulder_over': round(58 * ARM), 'shoulder_ring': round(52 * ARM), 'top_head_over': True, 'thigh_over': 46,
        'top_neck': (450, 325), 'top_shoulders': ((540, 368), (332, 366)), 'top_hips': ((492, 662), (392, 662)), **side_view, **more,
        'pieces': {
            'head': head,
            'torso': side,
            'UpperArm': {'poly': [sleeve(p) for p in ((160, 295), (380, 295), (380, 414), (300, 418), (160, 436))], 'a': sleeve((316, 361)), 'b': sleeve((204, 384)), 'ra': round(52 * ARM), 'rb': round(41 * ARM), 'mirror': True},
            'Forearm': {'poly': [fore(p) for p in ((17, 332), (256, 332), (256, 453), (17, 453))], 'a': fore((204, 384)), 'b': fore((80, 403)), 'ra': round(41 * ARM), 'mirror': True},
            'Thigh': {'poly': [(452, 640), (480, 590), (560, 580), (604, 700), (634, 770), (634, 850), (516, 850), (512, 770), (452, 694)], 'a': (512, 658), 'b': (573, 797), 'ra': 57, 'rb': 47},
            'Shin': {'poly': [(510, 750), (640, 750), (640, 900), (720, 960), (720, 1050), (510, 1050)], 'a': (573, 797), 'b': (598, 1000), 'ra': 44},
            **dict(legs),
            'topHead': dict(head),
            'topTorso': front,
        },
    }
