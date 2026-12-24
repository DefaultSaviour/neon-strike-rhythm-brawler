/**
 * Single props drawn from Gemini's art (cut by scripts/fighter-parts/cut_props.py): the Drunken Master's dizzy star
 * and bird, the Pro Wrestler's championship belt, the White Swan's swan tutu and crown, the Kid's crane and its wing,
 * the Stallion's side of beef, the Bride's petal, the Disco King's mirror ball, the Scarecrow's post, Saw Face's meat
 * hook, Baba Yaga's coin, pistol and shotgun, and the Lion's tails. Until a picture has loaded, the caller draws its own.
 */
import type { Point2D } from '../types/game';

type Ctx = CanvasRenderingContext2D;

/** Each prop's picture, and the point it hangs by (its pixels; the middle when not given) */
export const PROP_PICTURES = {
  dizzyStar: { url: 'fighters/drunkenMaster/dizzy-star.png' },
  dizzyBird: { url: 'fighters/drunkenMaster/dizzy-bird.png' },
  championBelt: { url: 'fighters/proWrestler/champion-belt.png' },
  /** Hung by the middle, where the two wings meet */
  swanTutu: { url: 'fighters/ballerina/swan-tutu.png', anchor: { x: 127.8, y: 62 } },
  /** Hung by the middle of its band */
  swanCrown: { url: 'fighters/ballerina/swan-crown.png', anchor: { x: 52.75, y: 43.5 } },
  /** Stood on its feet; its wings join it at CRANE_WING_ROOT */
  crane: { url: 'fighters/kid/crane.png', anchor: { x: 103.25, y: 487.5 } },
  /** Hung by its root, at the left */
  craneWing: { url: 'fighters/kid/crane-wing.png', anchor: { x: 22, y: 91 } },
  /** Hung by the top of its hook */
  sideOfBeef: { url: 'fighters/stallion/side-of-beef.png', anchor: { x: 61.8, y: 9.4 } },
  petal: { url: 'fighters/bride/petal.png' },
  /** Hung by its middle; the ball itself is MIRROR_BALL_R across from there */
  mirrorBall: { url: 'fighters/discoKing/mirror-ball.png', anchor: { x: 131.7, y: 134.2 } },
  /** Hung where the crossbar crosses the post; its foot is POST_FOOT below that */
  post: { url: 'fighters/scarecrow/post.png', anchor: { x: 72.8, y: 48 } },
  /** Hung by the bottom of its hook's bowl; the chain's top is HOOK_CHAIN above that */
  meatHook: { url: 'fighters/sawFace/meat-hook.png', anchor: { x: 21.7, y: 298.3 } },
  /** Baba Yaga's gold coin, hung by its middle; the coin itself is COIN_R across from there */
  coin: { url: 'fighters/babaYaga/coin.png' },
  /** Held where the hand closes round the grip; the muzzle is GUN_BORE[name] ahead of that and GUN_RISE[name] above */
  pistol: { url: 'fighters/babaYaga/pistol.png', anchor: { x: 96, y: 164 } },
  shotgun: { url: 'fighters/babaYaga/shotgun.png', anchor: { x: 218, y: 90 } },
  /** The Lion's tail and his top form's burning one, hung by the root (at the right; the tuft is at the left) */
  lionTail: { url: 'fighters/lion/tail.png', anchor: { x: 365, y: 50 } },
  lionTailFire: { url: 'fighters/lion/tail-fire.png', anchor: { x: 365, y: 105 } },
  /** The Tin Man's axe, held by its leather grip, its head to the right and its edge down */
  tinAxe: { url: 'fighters/lion/axe.png', anchor: { x: 75, y: 46 } },
  /** The One's coat skirt, hung by the middle of its waistband; it sweeps back to the left (behind him facing right) */
  coatTail: { url: 'fighters/theOne/coat-tail.png', anchor: { x: 215.5, y: 7.75 } },
  /** The Drunken Master's wine gourd, hung by its neck; its bottom is GOURD_LENGTH below that */
  gourd: { url: 'fighters/drunkenMaster/gourd.png', anchor: { x: 82, y: 20 } },
  /** The Bride's ponytail (from her flat drawing), hung by its hair tie */
  ponytail: { url: 'fighters/bride/ponytail.png', anchor: { x: 380, y: 66 } },
} as const;
export type PropPicture = keyof typeof PROP_PICTURES;
/** Where the crane's wings join its body, in the crane picture's pixels */
export const CRANE_WING_ROOT: Point2D = { x: 103.5, y: 184 };
/** The mirror ball's radius in its picture */
export const MIRROR_BALL_R = 129;
/** From the post's crossing down to its foot, in its picture */
export const POST_FOOT = 256;
/** From the meat hook's bowl up to the top of its chain, in its picture */
export const HOOK_CHAIN = 294;
/** From the gourd's neck down to the bottom of its lower bulb, in its picture */
export const GOURD_LENGTH = 180;
/** From the coat skirt's waistband down to its front hem, in its picture */
export const COAT_LENGTH = 160;
/** The coin's radius in its picture (the rest is its glow) */
export const COIN_R = 114;
/** From each gun's grip forward to its muzzle, in its picture */
export const GUN_BORE = { pistol: 370, shotgun: 618 } as const;
/** How far each gun's bore sits above the hand holding its grip, in its picture */
export const GUN_RISE = { pistol: 113, shotgun: 53 } as const;

const images: Partial<Record<PropPicture, HTMLImageElement>> = {};
if (typeof Image !== 'undefined') {
  for (const name of Object.keys(PROP_PICTURES) as PropPicture[]) {
    const im = new Image();
    im.src = PROP_PICTURES[name].url;
    images[name] = im;
  }
}

/** (heroSprites.ts forgets the fighters' own here: see forgetOthers) */
export const recoloured = new Map<string, CanvasImageSource>();

type Surface = { canvas: OffscreenCanvas | HTMLCanvasElement; g: CanvasRenderingContext2D };
const free: Surface[] = [];

/** Frees a picture's memory now, not when the browser gets round to it. Nobody may draw it again. */
export function letGoOf(picture: unknown) {
  if (typeof ImageBitmap !== 'undefined' && picture instanceof ImageBitmap) picture.close();
}

/**
 * A picture `w` by `h` pixels that will not change any more, made by `draw`, as a plain bitmap: the browser hands that to
 * the graphics chip once, and a canvas again and again, in case it changed. Undefined where no canvas can be had.
 *
 * It is made on a canvas used again for the next one: a slow phone makes two thousand pictures before its first song, and
 * with a canvas for each the browser cleaned them up in the middle of it, a tenth of a second at a time.
 */
export function makePicture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasImageSource | undefined {
  const reuse = typeof OffscreenCanvas !== 'undefined' && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function';
  let surface = reuse ? free.pop() : undefined;
  if (!surface) {
    const canvas = reuse ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    // (kept in ordinary memory: its pixels are read)
    const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null;
    if (!g) return undefined;
    surface = { canvas, g };
  }
  const { canvas, g } = surface;
  // (this also clears it and forgets how it was moved)
  canvas.width = w;
  canvas.height = h;
  draw(g);
  if (!reuse) return canvas as HTMLCanvasElement;
  const picture = (canvas as OffscreenCanvas).transferToImageBitmap();
  // (one that is being drawn on while a part of its picture is made is not in the list: that part gets another)
  free.push(surface);
  return picture;
}

/**
 * A picture with Gemini's cyan neon (and its dark cyan fill) turned into `color` at the same brightness, for the combo
 * tiers' colours. Whites, skin, reds, yellows and blue clothes stay as drawn. Cached by `key`.
 */
export function recolourCyan(img: HTMLImageElement, color: string, key: string, outlineOnly = false): CanvasImageSource {
  const cached = recoloured.get(key);
  if (cached) return cached;
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  // (not there yet, or never: there is nothing to colour, and trying to stops whatever is being drawn)
  if (!w || !h || !img.complete) return img;
  const out = makePicture(w, h, (cx) => {
    cx.drawImage(img, 0, 0);
    const data = cx.getImageData(0, 0, w, h);
    const px = data.data;
    const n = parseInt(color.slice(1), 16);
    const [tr, tg, tb] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i];
      const g = px[i + 1];
      const b = px[i + 2];
      if (!(g > r + 12 && b > r + 12)) continue;
      // ...cyan, not blue: a blue shirt has far less green than blue (its hue is past 200 degrees)
      const hue = b >= g ? 180 + (60 * (b - g)) / (b - r) : 180 - (60 * (g - b)) / (g - r);
      if (hue < 165 || hue > 202) continue;
      // (outlineOnly: teal cloth has more red in it, or is darker, than a neon line: it keeps its colour)
      const most = Math.max(g, b);
      if (outlineOnly && most < 185 && (most < 60 || r > most * 0.3)) continue;
      const bright = most / 255;
      const white = r / 255; // the hot white core of a neon line
      px[i] = (tr * (1 - white) + 255 * white) * bright;
      px[i + 1] = (tg * (1 - white) + 255 * white) * bright;
      px[i + 2] = (tb * (1 - white) + 255 * white) * bright;
    }
    cx.putImageData(data, 0, 0);
  });
  if (!out) return img;
  recoloured.set(key, out);
  return out;
}

export function propReady(name: PropPicture): boolean {
  const im = images[name];
  return !!im && im.complete && im.naturalWidth > 0;
}

/** Draws a prop centred on (x, y), `width` across (its height to scale), turned round when `flip` */
export function drawProp(ctx: Ctx, name: PropPicture, x: number, y: number, width: number, flip = false) {
  const im = images[name]!;
  const h = (width * im.naturalHeight) / im.naturalWidth;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.shadowBlur = 0; // (the glow is in the picture)
  ctx.drawImage(im, -width / 2, -h / 2, width, h);
  ctx.restore();
}

/**
 * Draws a prop hung by its anchor at (x, y): `scale` world units per picture pixel, turned by `angle`, and
 * mirrored (left to right, before turning) when `flip`. `color`: its cyan neon drawn in this colour instead (a tier's).
 */
export function drawPropAt(ctx: Ctx, name: PropPicture, x: number, y: number, scale: number, angle = 0, flip = false, clipRadius = 0, color?: string) {
  const im = images[name]!;
  const picture = color && color.toLowerCase() !== '#00f3ff' ? recolourCyan(im, color, `${name}:${color}`) : im;
  const pic = PROP_PICTURES[name];
  const a = 'anchor' in pic ? pic.anchor : { x: im.naturalWidth / 2, y: im.naturalHeight / 2 };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(flip ? -scale : scale, scale);
  ctx.shadowBlur = 0;
  if (clipRadius) {
    // (only a circle round the anchor: the mirror ball's picture has stray rays in its corners)
    ctx.beginPath();
    ctx.arc(0, 0, clipRadius, 0, Math.PI * 2);
    ctx.clip();
  }
  ctx.drawImage(picture, -a.x, -a.y);
  ctx.restore();
}

