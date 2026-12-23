"""The corsair of the skeleton pirates (the bassline): a three-cornered hat, an eye patch and a gold earring."""
import pirate_spec
import tpose

NECK = [(404, 272), (408, 290), (414, 303), (428, 304), (437, 292), (438, 300), (444, 316), (456, 326), (470, 334), (484, 341), (512, 342), (517, 328), (519, 311), (526, 304), (535, 300)]
SPEC = pirate_spec.spec(
    NECK, [(546, 296), (556, 280), (548, 250), (604, 215), (604, 180), (560, 110), (470, 108), (322, 180), (322, 220), (392, 256)],
    pirate_spec.COAT)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
