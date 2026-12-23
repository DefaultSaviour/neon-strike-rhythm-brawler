"""The bosun of the skeleton pirates (the bassline): a bandana."""
import pirate_spec
import tpose

NECK = [(410, 277), (424, 284), (434, 282), (438, 300), (444, 316), (456, 326), (470, 334), (484, 341), (512, 342), (517, 328), (519, 311), (526, 304), (535, 300)]
SPEC = pirate_spec.spec(
    NECK, [(548, 285), (560, 220), (520, 140), (390, 140), (380, 210), (325, 215), (325, 262), (345, 294), (360, 298), (396, 276)],
    pirate_spec.COAT)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
