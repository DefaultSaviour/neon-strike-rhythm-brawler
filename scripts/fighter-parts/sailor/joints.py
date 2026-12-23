"""The sailor woman of the skeleton pirates (the highs): a captain's cap and a plait."""
import pirate_spec
import tpose

NECK = [(424, 299), (434, 292), (438, 300), (444, 316), (456, 326), (470, 334), (484, 341), (512, 342), (517, 328), (519, 311), (526, 304), (535, 300)]
SPEC = pirate_spec.spec(
    NECK, [(548, 285), (556, 240), (580, 215), (560, 100), (480, 96), (350, 180), (355, 220), (370, 256), (330, 258), (250, 262), (250, 306), (340, 304), (405, 300), (414, 303)],
    pirate_spec.SHIRT)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
