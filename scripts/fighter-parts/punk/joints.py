"""The punk of the skeleton pirates (the bassline): a green mohawk and sunglasses."""
import pirate_spec
import tpose

NECK = [(396, 276), (404, 282), (416, 292), (426, 295), (434, 286), (438, 300), (444, 316), (456, 326), (470, 334), (484, 341), (512, 342), (517, 328), (519, 311), (526, 304), (535, 300)]
SPEC = pirate_spec.spec(
    NECK, [(548, 285), (556, 240), (556, 190), (570, 90), (480, 86), (360, 140), (355, 270), (386, 284)],
    pirate_spec.COAT)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
