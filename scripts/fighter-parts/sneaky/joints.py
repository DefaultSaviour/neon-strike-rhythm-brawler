"""The ninja in a bad disguise (the bass): joke glasses with a false nose, and twigs on the hood. A sword across the back."""
import ninja_spec
import tpose

NECK = [(394, 266), (408, 282), (424, 300), (444, 318), (462, 330), (484, 336), (504, 334), (516, 324), (522, 312), (548, 312)]
SPEC = ninja_spec.spec([(554, 300), (570, 256), (562, 214), (550, 184), (590, 180), (604, 130), (580, 90), (530, 90), (494, 116), (494, 148), (470, 140), (430, 144), (462, 106), (430, 80), (380, 72), (344, 120), (360, 176), (388, 180), (394, 200), (366, 192), (364, 246), (388, 238)],
    ninja_spec.SWORD, NECK, ninja_spec.COWL)
globals().update(tpose.joints(SPEC))
# (his wrapped forearm lies over his sleeve)
FOREARM_UNDER = False
