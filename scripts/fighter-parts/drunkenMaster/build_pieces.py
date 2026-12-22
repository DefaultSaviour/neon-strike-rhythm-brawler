"""The Drunken Master from the user's flat part sheet (sheet.webp), every piece at the sheet's own size. Writes
spread.jpg (near side, head and body) and pieces-far.jpg (the far side's dimmer lines). Run from the project root, then
run cut_parts.py drunkenMaster."""
import os
import sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from sheet_tools import BG, K, across, blank, closed_half, disc, line, load, mask, relit, take

TEAL, DARK, CYAN, CREAM = (10, 54, 66), (10, 42, 50), (24, 224, 236), (245, 238, 214)
s = load(os.path.join(HERE, 'sheet.webp'))
# The joint dots, painted out
disc(s, (647, 600), 13, TEAL)
disc(s, (635, 781), 12, (11, 55, 65))
disc(s, (208, 699), 12, TEAL)
disc(s, (644, 968), 11, DARK)
line(s, [(634, 968), (645, 968), (656, 965)], (34, 170, 184), 5, False)
for at, pts in [((211, 402), [(203, 388), (208, 400), (210, 414), (209, 424)]), ((132, 608), [(112, 603), (132, 608), (152, 607)]), ((281, 729), [(277, 712), (281, 726), (278, 742), (270, 758)])]:
    disc(s, at, 13, BG)
take(Image.new('RGB', s.size, TEAL), [(190, 388), (203, 388), (208, 400), (209, 424), (190, 424)], s)
take(Image.new('RGB', s.size, TEAL), [(112, 590), (152, 590), (152, 606), (132, 607), (112, 602)], s)
take(Image.new('RGB', s.size, TEAL), [(262, 712), (277, 712), (281, 726), (278, 742), (262, 750)], s)
for pts in ([(201, 385), (207, 398), (209, 412), (208, 424)], [(112, 603), (132, 607), (152, 606)], [(277, 712), (281, 726), (278, 742)]):
    line(s, pts, CYAN, 7.5)
# (a scrap of his vest on the sleeve)
take(Image.new('RGB', s.size, TEAL), [(139, 402), (182, 402), (182, 418), (137, 418)], s)

out = blank(1500, 1152)
# Body: without the sleeves' first scraps, its two armholes closed; his sash's tails flow out from behind its knot
body = s.copy()
disc(body, (855, 134), 13, TEAL)
take(Image.new('RGB', s.size, BG), [(863, 100), (900, 100), (900, 190), (853, 165), (861, 145)], body)
line(body, [(862, 112), (861, 130), (857, 148), (851, 166)], CREAM, 6)
take(Image.new('RGB', s.size, BG), [(630, 108), (650, 114), (660, 130), (668, 155), (667, 186), (630, 190)], body)
line(body, [(652, 111), (662, 130), (668, 155), (667, 185)], CREAM, 6)
disc(body, (766, 78), 12, DARK)
line(body, [(750, 76), (782, 77)], CYAN, 7, False)
disc(body, (776, 419), 12, DARK)
line(body, [(756, 418), (776, 419), (796, 416)], CYAN, 6)
SILHOUETTE = [(648, 106), (705, 98), (735, 76), (797, 76), (825, 98), (867, 108), (866, 130), (852, 168), (845, 232), (848, 280), (842, 330), (880, 388), (826, 415), (800, 420), (776, 424), (740, 420), (656, 390), (690, 326), (689, 296), (682, 280), (682, 236), (664, 188), (670, 155)]
tail = Image.new('RGB', s.size, BG)
t = s.copy()
disc(t, (600, 167), 13, BG)
take(t, [(285, 125), (612, 125), (612, 192), (540, 200), (500, 250), (400, 322), (340, 300), (345, 280), (420, 270), (420, 255), (320, 258), (285, 215)], tail, 105, 140)
both = Image.fromarray(np.maximum(np.asarray(tail), np.asarray(Image.composite(body, Image.new('RGB', s.size, BG), mask(s.size, [(640, 60), (890, 60), (890, 430), (640, 430)])))))
both.paste(body, (0, 0), mask(s.size, SILHOUETTE))
take(both, [(380, 60), (900, 60), (900, 480), (380, 480)], out, 560, 0)
take(s, [(50, 50), (290, 50), (290, 284), (50, 284)], out)  # head, down to the middle of his neck
take(s, [(50, 355), (235, 355), (235, 625), (50, 625)], out)  # sleeve
take(s, [(614, 602), (617, 586), (627, 573), (643, 565), (656, 557), (700, 548), (760, 542), (772, 512), (855, 512), (855, 612), (720, 628), (670, 642), (622, 630)], out)  # forearm and fist
take(relit(s, 1.3), [(555, 735), (765, 735), (765, 1035), (555, 1035)], out)  # shin and shoe
# Thigh: his trouser leg down to the knee, closed there
along = (-0.316, 0.949)
knee, r = across(s, (176, 862), along, 80, lambda p: p[1] > 170 and p[2] > 170 and p[0] < 100)
print('knee', knee, r)
closed_half(s, knee, along, r, (leg := blank(928, 1152)), TEAL, CYAN, 8, -1)
take(leg, [(50, 660), (310, 660), (310, 960), (50, 960)], out)
out.save(os.path.join(HERE, 'spread.jpg'), quality=96)
relit(out, 0.6).save(os.path.join(HERE, 'pieces-far.jpg'), quality=96)
# His gourd, its joint dot painted out (cut_props.py cuts it)
gourd = s.copy()
disc(gourd, (467, 595), 13, BG)
take(Image.new('RGB', s.size, (10, 42, 50)), [(459, 600), (476, 600), (476, 612), (459, 612)], gourd)
line(gourd, [(456, 612), (458, 598), (467, 596), (476, 598), (478, 612)], CYAN, 7)
gourd.save(os.path.join(HERE, 'gourd.jpg'), quality=96)
