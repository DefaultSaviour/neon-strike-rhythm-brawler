"""The Ronin, an enemy: a slim iron fox with a blade on each arm. See slim_spec.py."""
import enemy_spec
import slim_spec
import tpose

HEAD = [(356, 236), (390, 228), (393, 180), (420, 112), (446, 112), (466, 184), (494, 170), (516, 132), (536, 136), (532, 222), (542, 252), (562, 284), (570, 304), (546, 326), (520, 328), (490, 322), (450, 312), (430, 302), (410, 307), (392, 296), (370, 278), (358, 252)]
SPEC = slim_spec.spec(head={'poly': HEAD}, top_head={'poly': HEAD},
                      pieces={'tail': enemy_spec.behind(864, enemy_spec.SLIM, enemy_spec.FOX_TAIL, (145, 470), (900, 470))})
globals().update(tpose.joints(SPEC))
