"""Makes detailed.jpg out of the user's Saw Face sheet (sheet.webp, his own Gemini
exploded view): the whole sheet K times as big, so a cut piece (cut_parts.py keeps a third) comes out at the sheet's own
size. Run from the project root, then neon.py (which makes spread.jpg from it) and cut_parts.py."""
import os
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
K = 3

im = Image.open(os.path.join(HERE, 'sheet.webp')).convert('RGB')
im = im.resize((im.width * K, im.height * K), Image.LANCZOS)
# (the flat dark top of his neck stump takes the neck's own shadowed skin: his head sits over it)
m = Image.new('L', im.size, 0)
ImageDraw.Draw(m).polygon([(x * K, y * K) for x, y in [(237, 233), (255, 231), (273, 235), (285, 243), (284, 250), (265, 251), (248, 246)]], fill=255)
m = m.filter(ImageFilter.GaussianBlur(1.3 * K))
im.paste(Image.new('RGB', im.size, (196, 118, 98)), (0, 0), m)
im.save(os.path.join(HERE, 'detailed.jpg'), quality=96)
