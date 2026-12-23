"""The fast ninja (the highs): spiky hair and goggles, and throwing stars on a strap."""
import ninja_spec
import tpose

SPEC = ninja_spec.spec([(530, 296), (556, 276), (566, 240), (552, 210), (572, 166), (550, 120), (500, 98), (450, 84), (400, 90), (374, 130), (368, 200), (384, 262)])
globals().update(tpose.joints(SPEC))
# (his wrapped forearm lies over his sleeve)
FOREARM_UNDER = False
