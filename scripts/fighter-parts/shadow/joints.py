"""The plain ninja (the bass): a hood, and a sword across the back."""
import ninja_spec
import tpose

SPEC = ninja_spec.spec([(534, 298), (550, 270), (556, 232), (546, 180), (500, 140), (440, 140), (388, 170), (386, 200), (388, 262)], ninja_spec.SWORD)
globals().update(tpose.joints(SPEC))
# (his wrapped forearm lies over his sleeve)
FOREARM_UNDER = False
