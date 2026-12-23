"""The gunner of the skeleton pirates (the kicks): a knitted cap and a huge moustache."""
import pirate_spec
import tpose

NECK = [(404, 268), (414, 277), (428, 282), (437, 285), (439, 300), (435, 308), (440, 318), (452, 323), (467, 321), (470, 333), (486, 339), (518, 339), (522, 326), (524, 309), (534, 319), (546, 324), (558, 318), (554, 306), (546, 300)]
SPEC = pirate_spec.spec(
    NECK, [(546, 290), (560, 250), (560, 190), (520, 125), (400, 125), (380, 190), (384, 240), (400, 262)],
    pirate_spec.TRIMMED)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
