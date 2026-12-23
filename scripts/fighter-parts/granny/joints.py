"""The Granny, the first of the OAPs (the second set of enemies): curlers, pearls, a cardigan, an apron and slippers.
She stands like the Titan (Gemini drew her from him). Her limbs lie beside the drawing (granny_spec.py), whole under
whatever covers them there. Her apron and cardigan are her chest, and hang over the tops of her legs."""
import granny_spec
import tpose

# (the inner edge of her pearls: her head ends there)
NECK = [(390, 274), (404, 276), (408, 292), (414, 306), (424, 320), (438, 333), (452, 342), (468, 348), (484, 351), (496, 346), (505, 339), (509, 333), (526, 332), (532, 324), (533, 300)]
FRONT_NECK = [(372, 284), (388, 290), (390, 312), (394, 323), (402, 333), (413, 343), (425, 349), (440, 352), (456, 349), (468, 341), (478, 331), (485, 320), (488, 310), (488, 290), (504, 284)]


edge = granny_spec.edge
SPEC = {
    'line': 5, 'neck': (446, 322), 'shoulders': ((330, 372), (575, 376)), 'top_shoulder_over': granny_spec.SHOULDER_OVER, 'shoulder_ring': 72, 'top_head_over': True,
    'top_neck': (440, 326), 'top_shoulders': ((560, 376), (320, 376)), 'top_hips': ((494, 640), (386, 640)),
    'pieces': {
        'head': {'poly': [(355, 126), (566, 126), (566, 256), (548, 274), (536, 296), *reversed(NECK), (376, 272), (355, 256)], 'a': (446, 322), 'b': (470, 225), 'open': edge(NECK)},
        'torso': {'poly': [(300, 430), (298, 350), (308, 318), (332, 298), (372, 284), *granny_spec.tuck(NECK), (548, 300), (572, 312), (584, 340), (582, 420), (588, 450), (572, 486), (572, 512), (560, 530), (576, 560), (588, 600), (590, 625), (597, 655), (592, 668), (577, 678), (566, 688), (551, 691), (538, 700), (522, 702), (508, 709), (490, 709), (474, 713), (460, 710), (444, 711), (428, 706), (414, 706), (402, 700), (385, 699), (374, 691), (358, 688), (348, 675), (346, 660), (350, 634), (318, 622), (286, 608), (276, 596), (264, 612), (244, 592), (266, 560), (264, 512), (310, 500), (294, 480)],
                  'a': (442, 640), 'b': (442, 425), 'open': edge(granny_spec.tuck(NECK), 16), 'inked': granny_spec.SEAMS},
        **granny_spec.limbs(),
        'topHead': {'poly': [(334, 126), (540, 126), (540, 262), (516, 280), *reversed(FRONT_NECK), (360, 280), (334, 262)], 'a': (440, 326), 'b': (440, 225), 'open': edge(FRONT_NECK)},
        'topTorso': {'poly': [(314, 430), (292, 400), (292, 340), (306, 314), (330, 300), (360, 290), *granny_spec.tuck(FRONT_NECK), (520, 290), (550, 300), (576, 314), (590, 340), (590, 400), (566, 430), (572, 500), (562, 524), (584, 556), (594, 596), (582, 614), (562, 624), (576, 650), (570, 678), (530, 698), (490, 712), (440, 718), (394, 710), (340, 690), (308, 664), (316, 624), (296, 614), (280, 598), (292, 556), (312, 524), (302, 500)],
                     'a': (440, 640), 'b': (440, 425), 'open': edge(granny_spec.tuck(FRONT_NECK), 16), 'inked': [[(276, 324), (312, 324), (312, 432), (276, 432)], [(570, 324), (606, 324), (606, 432), (570, 432)]]},
    },
}
globals().update(tpose.joints(SPEC))
# (her forearm comes out of her sleeve: over it, not under it)
FOREARM_UNDER = False
