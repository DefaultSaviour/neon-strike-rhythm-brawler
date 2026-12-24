import { type DependencyList, type RefObject, useEffect, useRef } from 'react';
import { glowsWhenFast, graphicsLevel, pixelRatio } from '../graphicsLevel';

/**
 * The figures on the menus (fighters, enemies, stances), without a jerk on a slow phone. There, only the one in focus
 * moves: the others stand still, each drawn once. And nobody is drawn before his colours are made, a few milliseconds a
 * frame: a whole set of enemies made in the frame that first showed it stopped the unlock popup for half a second.
 * A fast computer draws everything live, as ever.
 */

/** One small piece of work, as in heroSprites' colourTasks. False: a picture it needs is still loading. */
type Piece = () => boolean;
/** What a job did just now: all of it, some of it, or nothing, as something is still loading */
export type Did = 'done' | 'more' | 'waiting';

/** The most of each frame (ms) that goes on this while somebody waits for it */
const BUDGET = 14;
/** Work nobody waits for gets one piece in this many frames */
const EVERY = 3;
const soon = new Set<() => Did>();
const later = new Set<() => Did>();
let raf = 0;
let frames = 0;

/** One frame's worth of the work */
export function workOnFigures(now: () => number = () => performance.now()) {
  const from = now();
  for (const job of [...soon]) {
    let did: Did = 'more';
    while (did === 'more' && now() - from < BUDGET) did = job();
    if (did === 'done') soon.delete(job);
    if (now() - from >= BUDGET) return;
  }
  if (soon.size > 0 || ++frames % EVERY > 0) return;
  for (const job of [...later]) {
    const did = job();
    if (did === 'done') later.delete(job);
    if (did !== 'waiting') return;
  }
}

function run() {
  if (raf || typeof requestAnimationFrame === 'undefined') return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    workOnFigures();
    if (soon.size + later.size > 0) run();
  });
}

function queue(to: Set<() => Did>, job: () => Did): () => void {
  to.add(job);
  run();
  return () => void to.delete(job);
}
/** Do this in the next frames, a little in each. Returns a way to stop. */
export const drawSoon = (job: () => Did) => queue(soon, job);
/** The same, but slowly, and after everything that is wanted soon */
export const drawLater = (job: () => Did) => queue(later, job);
/** Somebody is not drawn yet (the unlock popup starts to spin when all are) */
export const figuresWaiting = () => soon.size > 0;

/** These pieces, one after another, as a job */
export function inPieces(pieces: Piece[], then: () => void = () => {}): () => Did {
  let at = 0;
  return () => {
    if (at < pieces.length) {
      if (!pieces[at]()) return 'waiting';
      at++;
      if (at < pieces.length) return 'more';
    }
    then();
    return 'done';
  };
}

/** On a slow device only the one in focus moves */
export const sidesStandStill = () => graphicsLevel() > 0;

let shape: HTMLCanvasElement | null = null;
/** What is on the canvas, in black with a faint outline: a locked one. (The same look as a CSS filter is far slower.) */
function blacken(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, ratio: number) {
  shape ??= document.createElement('canvas');
  const { width: w, height: h } = canvas;
  if (shape.width !== w || shape.height !== h) {
    shape.width = w;
    shape.height = h;
  }
  const g = shape.getContext('2d');
  if (!g) return;
  const fill = (color: string) => {
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  };
  g.clearRect(0, 0, w, h);
  g.drawImage(canvas, 0, 0);
  fill('rgb(160,170,210)');
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, w, h);
  for (const [r, alpha] of [[3.5, 0.1], [1.2, 0.6]])
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(shape, x * r * ratio, y * r * ratio);
    }
  fill('#000');
  ctx.globalAlpha = 1;
  ctx.drawImage(shape, 0, 0);
  ctx.restore();
}

/** The black look of a locked one where everything is drawn live */
export const LOCKED_LOOK: React.CSSProperties = { filter: `brightness(0) drop-shadow(0 0 1px rgba(160,170,210,0.9)) drop-shadow(0 0 calc(var(--u) * 1.2) rgba(160,170,210,0.35))` };

export interface Figure {
  /** It moves now (else it is drawn once, and again when its size changes) */
  moving: boolean;
  /** Up to 60 frames a second, so it lands on the beat. The rest get 30, plenty for a menu. */
  smooth: boolean;
  locked: boolean;
  /** Its pictures are still on the way */
  loading: () => boolean;
  /** What a slow device makes before he is first drawn */
  pieces: () => Piece[];
  /** Draws him, with the origin at the top left, in CSS pixels */
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, now: number) => void;
}

/** Keeps the figure drawn on this canvas. It starts again when one of `deps` changes. */
export function useFigure(ref: RefObject<HTMLCanvasElement | null>, figure: Figure, deps: DependencyList) {
  const latest = useRef(figure);
  latest.current = figure;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    glowsWhenFast(ctx);
    const slow = sidesStandStill();
    // (asked for once, not in every frame: with the screen changing round it, each time laid the whole of it out again)
    let w = canvas.clientWidth;
    let h = canvas.clientHeight;
    const paint = (now: number) => {
      if (w <= 0 || h <= 0) return;
      const dpr = pixelRatio();
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      latest.current.draw(ctx, w, h, now);
      if (slow && latest.current.locked) blacken(canvas, ctx, dpr);
    };
    let frame = 0;
    let ready = false;
    const start = () => {
      ready = true;
      if (!latest.current.moving) return paint(performance.now());
      // (a little under the time between two frames, which is never quite the same)
      const frameMs = latest.current.smooth && graphicsLevel() < 2 ? 15 : 29;
      let last = -Infinity;
      const loop = (t: number) => {
        frame = requestAnimationFrame(loop);
        if (t - last < frameMs) return;
        last = t;
        paint(t);
      };
      frame = requestAnimationFrame(loop);
    };
    let stop = () => {};
    if (slow) {
      const make = inPieces(latest.current.pieces(), start);
      stop = drawSoon(() => (latest.current.loading() ? 'waiting' : make()));
    } else if (latest.current.moving || !latest.current.loading()) start();
    else
      stop = drawSoon(() => {
        if (latest.current.loading()) return 'waiting';
        start();
        return 'done';
      });
    const resized = new ResizeObserver(() => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (ready) paint(performance.now());
    });
    resized.observe(canvas);
    return () => {
      stop();
      cancelAnimationFrame(frame);
      resized.disconnect();
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}
