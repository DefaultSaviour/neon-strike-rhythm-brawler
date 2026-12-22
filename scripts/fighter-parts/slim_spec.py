"""What the slim enemies drawn from the fox's picture share (Gemini drew them in its pose, joint for joint): the forearms, the
legs and the chest, all from the drawing. Each one's joints.py gives its head, and whatever else differs."""
import enemy_spec

TORSO = [(274, 354), (296, 330), (335, 314), (372, 320), (388, 330), (374, 290), (394, 292), (409, 310), (414, 292), (430, 286), (486, 300), (490, 318), (530, 316), (536, 330), (566, 330), (592, 350), (598, 374), (584, 388), (562, 390), (558, 412), (544, 428), (534, 462), (512, 498), (508, 534),
         (524, 545), (530, 575), (516, 590), (512, 622), (498, 656), (470, 664), (462, 654), (432, 654), (424, 658), (408, 632), (385, 598), (364, 584), (360, 565), (378, 540), (388, 530), (384, 500), (354, 455), (338, 420), (328, 398), (322, 388), (300, 374)]
PIECES = {
    'UpperArm': enemy_spec.upper_arm(864, enemy_spec.SLIM),
    'Forearm': {'poly': [(8, 334), (238, 334), (264, 372), (264, 438), (60, 460), (36, 402)], 'a': (229, 402), 'b': (86, 416), 'ra': 21, 'mirror': True},
    'Thigh': {'poly': [(520, 576), (547, 580), (578, 660), (594, 740), (594, 752), (614, 775), (616, 822), (598, 844), (570, 840), (540, 827), (528, 830), (524, 790), (460, 665), (470, 650), (500, 655), (516, 620)], 'a': (514, 640), 'b': (576, 795), 'ra': 44, 'rb': 40},
    'Shin': {'poly': [(518, 780), (616, 770), (614, 860), (642, 950), (706, 1000), (716, 1030), (690, 1050), (560, 1034), (554, 960), (560, 920), (522, 860)], 'a': (576, 795), 'b': (600, 1000), 'ra': 38},
}


PLATE = [(272, 354), (296, 329), (335, 313), (372, 319), (384, 345), (381, 378), (355, 391), (325, 389), (302, 373)]
FAR_PLATE = [(516, 334), (545, 326), (570, 332), (593, 350), (599, 375), (560, 391), (525, 387), (514, 360)]


def spec(head, top_head, torso=None, top_torso=None, plate=PLATE, top_plate=FAR_PLATE, pieces=(), **more):
    chest = {'poly': TORSO, 'a': (445, 600), 'b': (445, 411), **(torso or {})}
    front = dict(top_neck=more.pop('top_neck', (452, 322)), top_shoulders=more.pop('top_shoulders', ((545, 393), (345, 393))), top_hips=more.pop('top_hips', ((488, 600), (402, 600))))
    return {
        'line': 5, 'neck': more.pop('neck', (452, 322)), 'shoulders': more.pop('shoulders', ((345, 393), (545, 393))), **front, **more,
        'pieces': {
            'head': {'a': (452, 322), 'b': (462, 222), **head},
            'torso': chest,
            **PIECES,
            'topHead': {'a': front['top_neck'], 'b': (front['top_neck'][0], 222), **top_head},
            'topTorso': {**chest, **(top_torso or {})},
            'plate': {'of': 'torso', 'poly': plate},
            'topPlate': {'of': 'topTorso', 'poly': top_plate},
            **dict(pieces),
        },
    }
