"""The ship's cook of the skeleton pirates (the kicks): a tall hat and a neckerchief, which is part of his chest."""
import pirate_spec
import tpose

NECK = [(404, 268), (416, 277), (427, 282), (434, 290), (437, 312), (449, 330), (468, 343), (484, 348), (508, 348), (518, 342), (524, 324), (527, 304), (536, 299)]
SPEC = pirate_spec.spec(
    NECK, [(546, 290), (556, 250), (575, 200), (570, 120), (470, 95), (360, 130), (350, 230), (392, 250)],
    pirate_spec.TRIMMED)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
