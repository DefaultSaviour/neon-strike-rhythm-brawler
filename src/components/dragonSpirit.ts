/**
 * The Little Dragon's top-level form, drawn from Gemini's art: a see-through gold dragon coiling round him from
 * his knees up, passing behind and in front of him, and rising behind his back so its head arches over his and
 * looks the way he faces. Its body is one straight piece of Gemini's dragon, tiled and bent slice by slice along
 * the coil, slowly sliding along it so the dragon seems to slither; the head and tail are fixed to the two ends.
 *
 * The pictures are cut by scripts/fighter-parts/dragon/cut_spirit.py; the anchors below are in their pixels.
 */
import type { Point2D, SkeletonPose } from '../types/game';

type Ctx = CanvasRenderingContext2D;

/** World units per picture pixel: the body comes out about 7 across, a quarter of his torso */
const K = 0.13;
/** How solid the dragon is drawn: 40% see-through */
const OPACITY = 0.6;
const BODY = { url: '/fighters/dragon/spirit-body.png', mid: 154 / 3, tile: 233 };
/** Each end piece: where it joins the body, and the way the body leaves it there (picture pixels) */
const HEAD = { url: '/fighters/dragon/spirit-head.png', joint: { x: 130 / 3, y: 670 / 3 }, toward: { x: 25, y: -100 } };
const TAIL = { url: '/fighters/dragon/spirit-tail.png', joint: { x: 988 / 3, y: 84 / 3 }, toward: { x: 168, y: -36 } };

const images: Record<string, HTMLImageElement> = {};
if (typeof Image !== 'undefined') {
  for (const { url } of [BODY, HEAD, TAIL]) {
    const im = new Image();
    im.src = url;
    images[url] = im;
  }
}
const ready = (url: string) => {
  const im = images[url];
  return !!im && im.complete && im.naturalWidth > 0;
};
export function dragonSpiritReady(): boolean {
  return ready(BODY.url) && ready(HEAD.url) && ready(TAIL.url);
}

export interface CoilPoint extends Point2D {
  /** In front of him (true) or behind */
  front: boolean;
}

/**
 * The coil, as if he faces right (the caller mirrors it): from behind his hips, 1.75 turns round him, ending at
 * his back at chest height going up, so the neck rises behind his head.
 */
export function dragonCoil(pose: SkeletonPose, time: number, count = 140): CoilPoint[] {
  const base = pose.pelvis.y + 34;
  const top = pose.chest.y - 2;
  const turns = 1.75;
  const end = Math.PI; // round at his back
  const bob = Math.sin(time * 2) * 1.5;
  const pts: CoilPoint[] = [];
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1);
    const a = end - (1 - s) * turns * Math.PI * 2;
    const r = 25 - 5 * s;
    pts.push({
      x: pose.chest.x + Math.cos(a) * r,
      // Round loops, not a flat helix: a flat one turns so tightly at his sides that the bent body folds over itself
      // (at his sides the loop turns with a radius of 20² / r, kept well wider than half the body)
      y: base + (top - base) * s + Math.sin(a) * 20 + bob,
      front: Math.sin(a) > 0,
    });
  }
  return pts;
}

/**
 * The dragon is drawn on a layer of its own, then laid over the scene see-through. The bent body is many slices
 * that overlap a hair; drawn see-through one by one, every overlap would show as a darker line across it. (On its
 * own layer the slices are solid inside, so an overlap changes nothing.)
 */
let layer: HTMLCanvasElement | null = null;

/** Draws a picture so its anchor sits at `at`, turned so its `toward` direction points along `dir` */
function drawEnd(g: Ctx, url: string, joint: Point2D, toward: Point2D, at: Point2D, dir: Point2D) {
  g.save();
  g.translate(at.x, at.y);
  g.rotate(Math.atan2(dir.y, dir.x) - Math.atan2(toward.y, toward.x));
  g.scale(K, K);
  g.drawImage(images[url], -joint.x, -joint.y);
  g.restore();
}

/**
 * One pass of the dragon: 'back' (the stretches behind him, with its head and tail) before his body, and 'front'
 * (the stretches across him) after it.
 */
export function drawDragonSpiritSprite(ctx: Ctx, pose: SkeletonPose, time: number, facing: 1 | -1, pass: 'back' | 'front') {
  const pts = dragonCoil(pose, time);
  const body = images[BODY.url];
  ctx.save();
  // Built facing right: mirrored round his chest when he faces left
  ctx.translate(pose.chest.x, 0);
  ctx.scale(facing, 1);
  ctx.translate(-pose.chest.x, 0);
  const m = ctx.getTransform();

  // Only the part of the layer the dragon can reach is cleared and laid over (in canvas pixels)
  const ys = pts.map((p) => p.y);
  const corners = [
    [pose.chest.x - 70, Math.min(...ys) - 45],
    [pose.chest.x + 70, Math.min(...ys) - 45],
    [pose.chest.x - 70, Math.max(...ys) + 20],
    [pose.chest.x + 70, Math.max(...ys) + 20],
  ].map(([x, y]) => m.transformPoint({ x, y }));
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))));
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))));
  const x1 = Math.min(W, Math.ceil(Math.max(...corners.map((c) => c.x))));
  const y1 = Math.min(H, Math.ceil(Math.max(...corners.map((c) => c.y))));
  if (x1 <= x0 || y1 <= y0) {
    ctx.restore();
    return;
  }
  if (!layer) layer = document.createElement('canvas');
  if (layer.width !== W || layer.height !== H) {
    layer.width = W;
    layer.height = H;
  }
  const g = layer.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(x0, y0, x1 - x0, y1 - y0);
  g.setTransform(m);

  // The body: each stretch of the coil gets the next slice of the body picture, wrapping round the tile
  let u = (time * 40) % BODY.tile; // slithering along
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1];
    const q = pts[i];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const w = len / K;
    if (p.front === (pass === 'front')) {
      g.save();
      g.translate(p.x, p.y);
      g.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      g.scale(K, K);
      // A little wider than the stretch so no seams show
      let left = w + 2;
      let from = u;
      let x = 0;
      while (left > 0) {
        const take = Math.min(left, BODY.tile - from);
        g.drawImage(body, from, 0, take, body.height, x, -BODY.mid, take, body.height);
        left -= take;
        x += take;
        from = 0;
      }
      g.restore();
    }
    u = (u + w) % BODY.tile;
  }

  if (pass === 'back') {
    const n = pts.length;
    drawEnd(g, TAIL.url, TAIL.joint, TAIL.toward, pts[0], { x: pts[1].x - pts[0].x, y: pts[1].y - pts[0].y });
    drawEnd(g, HEAD.url, HEAD.joint, HEAD.toward, pts[n - 1], { x: pts[n - 1].x - pts[n - 3].x, y: pts[n - 1].y - pts[n - 3].y });
  }

  // Lay the layer over the scene, see-through
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= OPACITY;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;
  ctx.drawImage(layer, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
}
