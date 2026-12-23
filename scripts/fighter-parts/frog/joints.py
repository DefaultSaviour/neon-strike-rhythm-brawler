"""The ninja in the frog's hood (the highs), with throwing stars on a strap."""
import ninja_spec
import tpose

NECK = [(386, 283), (400, 293), (424, 307), (444, 319), (462, 329), (484, 335), (504, 333), (517, 323), (530, 310)]
SPEC = ninja_spec.spec([(560, 284), (580, 240), (576, 190), (574, 140), (540, 116), (480, 120), (430, 106), (386, 130), (380, 170), (356, 220), (362, 264)],
    ninja_spec.ROBE, NECK, ninja_spec.COWL)
globals().update(tpose.joints(SPEC))
# (his wrapped forearm lies over his sleeve)
FOREARM_UNDER = False
