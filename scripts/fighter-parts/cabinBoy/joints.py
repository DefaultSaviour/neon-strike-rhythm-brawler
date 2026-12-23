"""The cabin boy of the skeleton pirates (the highs): a paper hat and a striped shirt."""
import pirate_spec
import tpose

NECK = [(424, 283), (434, 282), (438, 300), (444, 316), (456, 326), (470, 334), (484, 341), (512, 342), (517, 328), (519, 311), (526, 304), (535, 300)]
SPEC = pirate_spec.spec(
    NECK, [(548, 285), (560, 200), (556, 100), (420, 96), (336, 170), (340, 200), (390, 230), (396, 276), (416, 284)],
    pirate_spec.SHIRT)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
