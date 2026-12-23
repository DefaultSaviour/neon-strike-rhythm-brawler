"""A skeleton pirate (the highs) with a parrot on his head."""
import pirate_spec
import tpose

NECK = [(424, 283), (434, 282), (438, 300), (444, 316), (456, 326), (470, 334), (484, 344), (508, 346), (514, 332), (517, 313), (524, 305), (535, 300)]
SPEC = pirate_spec.spec(
    NECK, [(548, 285), (560, 220), (545, 170), (545, 60), (470, 40), (365, 110), (380, 170), (390, 210), (335, 235), (338, 262), (355, 298), (380, 298), (400, 276), (416, 284)],
    pirate_spec.SHIRT)
globals().update(tpose.joints(SPEC))
# (his bones come out of his sleeve: over it, not under it)
FOREARM_UNDER = False
