"""The big granny in a bobble hat. Her scarf is part of her chest: her head ends at its upper edge."""
import granny_spec
import tpose

NECK = [(372, 255), (386, 262), (392, 274), (404, 283), (420, 298), (436, 312), (452, 326), (470, 336), (490, 341), (508, 340), (526, 332), (538, 321), (546, 306), (543, 290)]
SPEC = granny_spec.spec(
    NECK, [(556, 284), (572, 256), (566, 150), (470, 90), (370, 90), (370, 200)],
    [(553, 298), (572, 312), (584, 340), (582, 420), (592, 440), (594, 470), (574, 488)], [(345, 292), (356, 272)])
globals().update(tpose.joints(SPEC))
FOREARM_UNDER = False
