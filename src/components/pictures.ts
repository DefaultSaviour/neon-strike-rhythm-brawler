import { makePicture } from './propSprites';

/**
 * Ready-made pictures of things the game would otherwise draw line by line. Putting a picture on the screen is quick
 * everywhere. Drawing lines, curves, colour fades and text is not: a cheap phone with Firefox managed 10 frames a second
 * with them and 42 without. A picture is drawn once, so its glow costs nothing either.
 */
type Ctx = CanvasRenderingContext2D;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const kept = new Map<string, CanvasImageSource>();
/** The most small pictures kept (a window that keeps changing size would fill the memory) */
const MOST = 2000;
/** ...and at the start of a song's preparation: more than one song needs (about 700) are left over from others */
const MANY = 1000;
let density = 1;
let zoom = 1;
/** Inside a picture that is being made */
let making = false;
/** For the speed test on a phone: what was made, how many and in how many milliseconds */
export const made: Record<string, [number, number]> = {};
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __made?: unknown }).__made = made;

export function count(kind: string, from: number, what = kind) {
  if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __madeLog?: unknown[] }).__madeLog?.push([from, performance.now() - from, what]);
  const m = (made[kind] ??= [0, 0]);
  m[0]++;
  m[1] += performance.now() - from;
}

/** Before a song's pictures are made (never in a song): starts afresh when there are many left over from other fighters */
export function tidyPictures() {
  if (kept.size > MANY) kept.clear();
}

/** Canvas pixels for each unit things are drawn in, for the pictures from here on. Set it at the start of a frame. */
export function setPictureDensity(pixels: number) {
  // (in steps, a little too sharp rather than blurred)
  density = Math.max(0.25, Math.ceil(pixels * 4) / 4);
}

/** How far the camera is zoomed in just now. A blow zooms in for a moment: pictures are not made again for that. */
export function setPictureZoom(by: number) {
  zoom = by;
}

/** Canvas pixels for each unit on this canvas just here, but for the camera's zoom */
export function pixelsHere(ctx: Ctx): number {
  const m = ctx.getTransform();
  return Math.max(0.25, Math.ceil((Math.hypot(m.a, m.b) / zoom) * 4 - 0.02) / 4);
}

/** Draws what `draw` draws in `box`, from a picture of it. `key` must name everything that changes how it looks. */
export function drawPicture(ctx: Ctx, key: string, box: Box, draw: (g: Ctx) => void) {
  const picture = pictureOf(key, box, draw);
  if (picture) ctx.drawImage(picture, box.x, box.y, box.w, box.h);
  else draw(ctx);
}

/** The same, for something also drawn on other canvases than the game's: as sharp as this canvas is just here */
export function drawPictureHere(ctx: Ctx, key: string, box: Box, draw: (g: Ctx) => void) {
  // (a part of a picture that is being made needs none of its own)
  if (making) return draw(ctx);
  const before = density;
  density = pixelsHere(ctx);
  drawPicture(ctx, key, box, draw);
  density = before;
}

export function pictureOf(key: string, box: Box, draw: (g: Ctx) => void): CanvasImageSource | undefined {
  const name = `${key}@${density}`;
  let picture = kept.get(name);
  if (!picture) {
    picture = paint(box, density, draw, 'small', key);
    if (!picture) return undefined;
    if (kept.size >= MOST) kept.clear();
    kept.set(name, picture);
  }
  return picture;
}

/** A picture nobody keeps here: the caller does */
export function paint(box: Box, pixels: number, draw: (g: Ctx) => void, kind = 'small', what = kind): CanvasImageSource | undefined {
  const from = performance.now();
  const w = Math.max(1, Math.ceil(box.w * pixels));
  const h = Math.max(1, Math.ceil(box.h * pixels));
  const out = makePicture(w, h, (g) => {
    g.scale(w / box.w, h / box.h);
    g.translate(-box.x, -box.y);
    const nested = making;
    making = true;
    try {
      draw(g);
    } finally {
      making = nested;
    }
  });
  count(kind, from, what);
  return out;
}
