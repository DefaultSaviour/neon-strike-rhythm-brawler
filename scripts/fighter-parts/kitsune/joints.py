"""The ninja in the fox's mask (the highs), with throwing stars on a strap."""
import ninja_spec
import tpose

NECK = [(400, 270), (412, 286), (428, 304), (448, 318), (466, 330), (484, 335), (504, 331), (518, 321), (530, 312), (540, 304)]
SPEC = ninja_spec.spec([(556, 284), (556, 230), (558, 120), (530, 112), (506, 146), (484, 108), (456, 106), (430, 146), (384, 186), (388, 262)],
    ninja_spec.ROBE, NECK, ninja_spec.COWL)
globals().update(tpose.joints(SPEC))
# (the wrapped forearm lies over the sleeve)
FOREARM_UNDER = False
