"""The wandering ninja (the kicks): a wide straw hat. The bow under his chin is part of his chest."""
import ninja_spec
import tpose

NECK = [(368, 294), (388, 299), (404, 290), (418, 277), (430, 284), (442, 302), (454, 317), (466, 328), (482, 334), (502, 334), (516, 324), (526, 306)]
SPEC = ninja_spec.spec([(534, 296), (600, 300), (656, 288), (656, 262), (600, 210), (500, 128), (470, 134), (296, 216), (290, 240), (330, 262), (354, 268)],
    ninja_spec.ARMOUR, NECK, ninja_spec.COLLAR)
globals().update(tpose.joints(SPEC))
# (his wrapped forearm lies over his sleeve)
FOREARM_UNDER = False
