"""Joins each of Gemini's shoes (limbs.jpg draws them apart) onto the bottom of its shin, under the trouser cuff, so a
shin and its foot are one piece: writes legs.jpg (the same size as limbs.jpg, everything else as it was)."""
import os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BG = np.array([12, 9, 22], np.float32)
src = np.asarray(Image.open(os.path.join(HERE, 'limbs.jpg')).convert('RGB')).astype(np.float32)
out = src.copy()


def piece(box):
    x0, y0, x1, y1 = box
    crop = src[y0:y1, x0:x1]
    return crop, np.abs(crop - BG).max(axis=2) > 18


# (shin box, shoe box, how far to move the shoe so its opening sits just inside the trouser cuff)
for shin_box, shoe_box, (dx, dy) in [((783, 1158, 1037, 1862), (783, 1898, 1195, 2122), (-12, -100)),
                                     ((1325, 1172, 1580, 1845), (1345, 1892, 1755, 2122), (17, -118))]:
    shoe, shoe_m = piece(shoe_box)
    shin, shin_m = piece(shin_box)
    # clear where the shoe was, then the shoe, then the shin over its opening
    out[shoe_box[1]:shoe_box[3], shoe_box[0]:shoe_box[2]] = BG
    x0, y0 = shoe_box[0] + dx, shoe_box[1] + dy
    region = out[y0:y0 + shoe.shape[0], x0:x0 + shoe.shape[1]]
    region[shoe_m] = shoe[shoe_m]
    region = out[shin_box[1]:shin_box[3], shin_box[0]:shin_box[2]]
    region[shin_m] = shin[shin_m]
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(os.path.join(HERE, 'legs.jpg'), quality=95)
print('wrote legs.jpg')
