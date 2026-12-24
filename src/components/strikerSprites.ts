import { SkeletonPose } from '../types/game';
import { HERO_PARTS } from '../game/heroParts';
import { STRIKER_SCARF } from '../game/strikerParts';
import { heroHeadMiddle, heroSpritesReady, heroTorsoPoint } from './heroSprites';
import { Pt } from './neonBody';
import { graphicsLevel } from './graphicsLevel';
import { drawPictureHere } from './pictures';

/**
 * What only the Neon Striker has: his flowing headband and the gem in his chest plate that glows with the music. His
 * body is drawn from Gemini's art like every other fighter's (heroSprites.ts).
 */

type Ctx = CanvasRenderingContext2D;

/** World units per pixel of the headband picture */
const ACROSS = 0.173;
/** The middle of his gem on the torso picture, from its chest joint (pixels) */
const GEM = { x: 7, y: 49 };

/** Where the middle of the helmet is drawn: up the neck from his collar, toward the head joint. */
export function helmetCentre(pose: Pick<SkeletonPose, 'chest' | 'head' | 'pelvis'>, facing: 1 | -1 = 1): Pt {
  return heroHeadMiddle('striker', pose, facing);
}

let image: HTMLImageElement | null = null;
let loaded = false;
if (typeof Image !== 'undefined') {
  image = new Image();
  image.onload = () => (loaded = true);
  image.src = 'fighters/striker/scarf.png';
}

/** True once he and his headband have loaded. */
export function strikerSpritesReady(): boolean {
  return loaded && heroSpritesReady('striker');
}

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** How many strips the headband is cut into along its length, so it can bend */
const BAND_STRIPS = 16;
/** Spare picture on each end of the straightened headband (pixels) */
const BAND_MARGIN = 30;
const BAND_HEIGHT = 240;

let bandCanvas: HTMLCanvasElement | null = null;

/** The headband picture turned so it runs left to right from the knot (at x = BAND_MARGIN) to the tip. */
function straightBand(): HTMLCanvasElement | null {
  if (bandCanvas) return bandCanvas;
  if (typeof document === 'undefined') return null;
  const p = STRIKER_SCARF;
  const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
  const c = document.createElement('canvas');
  c.width = Math.ceil(len + BAND_MARGIN * 2);
  c.height = BAND_HEIGHT;
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.translate(BAND_MARGIN, BAND_HEIGHT / 2);
  cx.rotate(-Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));
  cx.translate(-p.a[0], -p.a[1]);
  cx.drawImage(image!, 0, 0);
  bandCanvas = c;
  return c;
}

/**
 * The line the headband follows, from the knot to the tip: a smooth curve
 * through the pose's scarf points, with a wave running down it like cloth in
 * the wind. The wave is nothing at the knot and biggest at the tip.
 */
export function headbandPath(scarf: Pt[], time: number, count = BAND_STRIPS): Pt[] {
  const at = (i: number) => scarf[Math.max(0, Math.min(scarf.length - 1, i))];
  const dx = scarf[scarf.length - 1].x - scarf[0].x;
  const dy = scarf[scarf.length - 1].y - scarf[0].y;
  const len = Math.hypot(dx, dy) || 1;
  const out: Pt[] = [];
  for (let n = 0; n <= count; n++) {
    const u = n / count;
    const f = u * (scarf.length - 1);
    const i = Math.min(scarf.length - 2, Math.floor(f));
    const t = f - i;
    // Catmull-Rom through the scarf points
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const cr = (a: number, b: number, c: number, d: number) =>
      0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    // The wave pushes across the band's overall direction
    const wave = (Math.sin(time * 9 - u * 5) * 6 + Math.sin(time * 14.5 - u * 9) * 2) * u;
    out.push({ x: cr(p0.x, p1.x, p2.x, p3.x) + (-dy / len) * wave, y: cr(p0.y, p1.y, p2.y, p3.y) + (dx / len) * wave });
  }
  return out;
}

/**
 * The headband, as drawn, flowing from the knot at the back of his head along
 * the pose's scarf and waving in the wind (behind the body). It is cut into
 * strips across its length and each strip is laid along the curve.
 */
export function drawStrikerSpriteScarf(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number) {
  const s = pose.scarf;
  const band = straightBand();
  if (!s || s.length < 2 || !band) return;
  const pts = headbandPath(s, time);
  const stripPx = (band.width - BAND_MARGIN * 2) / BAND_STRIPS;
  const flip = facing > 0 ? 1 : -1;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  for (let i = 0; i < BAND_STRIPS; i++) {
    const A = pts[i];
    const B = pts[i + 1];
    // The first and last strips carry the spare picture past the knot and the tip
    const sx = i === 0 ? 0 : BAND_MARGIN + stripPx * i;
    const ex = i === BAND_STRIPS - 1 ? band.width : BAND_MARGIN + stripPx * (i + 1) + 4;
    ctx.save();
    ctx.translate(A.x, A.y);
    ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
    ctx.scale(Math.hypot(B.x - A.x, B.y - A.y) / stripPx, ACROSS * flip);
    ctx.drawImage(band, sx, 0, ex - sx, BAND_HEIGHT, sx - (BAND_MARGIN + stripPx * i), -BAND_HEIGHT / 2, ex - sx, BAND_HEIGHT);
    ctx.restore();
  }
  ctx.restore();
}

/** A soft glow over the core gem, pulsing with the bass and growing with the combo. */
export function drawGemGlow(ctx: Ctx, pose: SkeletonPose, gemColor: string, facing: 1 | -1, pulse: number) {
  if (pulse <= 0.02) return;
  const torso = HERO_PARTS.striker.torso;
  const at = heroTorsoPoint('striker', pose, [torso.b[0] + GEM.x, torso.b[1] + GEM.y], facing);
  ctx.save();
  ctx.translate(at.x, at.y);
  const r = 3 + 3.8 * pulse;
  if (graphicsLevel() > 0) {
    // (one picture, as bright and as big as it is just now)
    ctx.globalAlpha *= Math.min(1, pulse);
    ctx.scale(r / 7, r / 7);
    drawPictureHere(ctx, `gem,${gemColor}`, { x: -7, y: -7, w: 14, h: 14 }, (p) => {
      const [red, green, blue] = hexRgb(gemColor);
      const light = p.createRadialGradient(0, 0, 0, 0, 0, 7);
      light.addColorStop(0, `rgba(${red},${green},${blue},0.75)`);
      light.addColorStop(1, `rgba(${red},${green},${blue},0)`);
      p.fillStyle = light;
      p.fillRect(-7, -7, 14, 14);
    });
    ctx.restore();
    return;
  }
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  const [cr, cg, cb] = hexRgb(gemColor);
  g.addColorStop(0, `rgba(${cr},${cg},${cb},${0.55 * pulse})`);
  g.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
