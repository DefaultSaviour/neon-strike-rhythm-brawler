"""The shogun of the ninjas (the kicks): a horned helmet, a metal mask, and armour over the robe."""
import ninja_spec
import tpose

# (his helmet's flaps lie over his shoulders)
NECK = [(360, 290), (382, 304), (406, 309), (414, 294), (428, 292), (440, 308), (456, 324), (470, 334), (488, 339), (512, 337), (524, 324), (529, 306), (546, 308), (570, 314)]
SPEC = ninja_spec.spec([(574, 296), (558, 262), (584, 226), (572, 188), (560, 176), (588, 100), (470, 90), (396, 92), (430, 150), (396, 186), (376, 216), (346, 280)],
    ninja_spec.ARMOUR, NECK, ninja_spec.COLLAR)
SPEC = ninja_spec.chest_aside(SPEC)
globals().update(tpose.joints(SPEC))
# (his wrapped forearm lies over his sleeve)
FOREARM_UNDER = False
