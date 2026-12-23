"""The woman ninja (the bass): a bun with two gold sticks, and a sword across the back. Two locks of her hair hang over her
chest, which comes from the plain ninja's picture: they share a body."""
import ninja_spec
import tpose

SPEC = ninja_spec.spec([(534, 298), (550, 270), (556, 232), (546, 180), (500, 140), (440, 140), (388, 170), (386, 200), (388, 262)], ninja_spec.SWORD)
SPEC = ninja_spec.hanging(SPEC, [
    (420, 276), (426, 284), (430, 296), (435, 310), (441, 303), (446, 318), (454, 334), (455, 322), (468, 328), (484, 332), (498, 331), (508, 326), (516, 316), (524, 300), (529, 293), (533, 306), (528, 326), (537, 314), (545, 298), (552, 280), (550, 240), (558, 228), (556, 200),
    (540, 172), (500, 150), (520, 124), (510, 106), (470, 126), (440, 106), (400, 118), (374, 118), (358, 132), (384, 158), (384, 182), (356, 208), (366, 216), (394, 200), (392, 232), (402, 262)],
    [(404, 268), (420, 268), (532, 300), (552, 300), (552, 420), (404, 420)])
globals().update(tpose.joints(SPEC))
# (her wrapped forearm lies over her sleeve)
FOREARM_UNDER = False
