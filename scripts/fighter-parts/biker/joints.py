"""The big granny in an old motorbike helmet, with goggles and a leather collar."""
import granny_spec
import tpose

NECK = [(366, 292), (374, 302), (386, 301), (396, 319), (403, 318), (410, 331), (424, 344), (442, 355), (462, 362), (484, 365), (500, 356), (512, 361), (518, 348), (510, 339), (520, 332), (527, 318), (529, 300), (538, 299)]
SPEC = granny_spec.spec(
    NECK, [(566, 306), (584, 260), (580, 210), (560, 120), (365, 120), (350, 250), (344, 292)],
    [(548, 300), (572, 312), (584, 340), (582, 420), (588, 450), (572, 486)], [(352, 292)])
globals().update(tpose.joints(SPEC))
FOREARM_UNDER = False
