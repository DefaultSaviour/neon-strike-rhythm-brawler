/**
 * How much drawing work this device gets. Measured on a cheap phone with Firefox: lines, curves, colour fades and text
 * drawn live are what is slow (10 frames a second with them, 42 without), and fewer pixels hardly help. So a slow
 * device keeps a sharp picture, and gets its scene from ready-made pictures (flatScene.ts).
 *
 * 0: everything drawn live. 1: from ready-made pictures. 2: and little wreckage, at 30 frames a second. 3: hardly any.
 * The sharpness is the same at every level: when it changed in a song, every picture had to be made again.
 *
 * It starts from what the device says about itself, and goes down (never up, so it can't flicker) while frames are slow.
 */
export type GraphicsLevel = 0 | 1 | 2 | 3;

/** The most canvas pixels for each CSS pixel. (Past 2 nobody sees the difference on a phone, and it is a lot more work.) */
export const MOST_PIXELS = 2;
/** The most pieces of wreckage, and sparks, at once: 100 pieces were a quarter of the work in a frame */
export const MOST_WRECKAGE = [150, 60, 28, 14] as const;
export const MOST_SPARKS = [160, 70, 28, 12] as const;
/** A frame longer than this (ms) is slow, at each level: under about 45 a second. Level 2 is only left under about 28. */
const SLOW_FRAME = [22, 22, 36];
/** Frames in one look at the speed: long enough that a hitch while something loads does not count */
const LOOK = 60;
/** ...or fewer, once they have taken this long (ms): a very slow device must not wait for all of them */
const LOOK_MS = 1200;
/** A glow this wide is a signal (an angry boss), and there are few of them: still drawn at level 1 */
const SIGNAL_GLOW = 30;

/**
 * Where to start: a touch screen with little memory is a cheap phone, and any phone with Firefox is slow. Other phones,
 * and computers with little memory or few processor threads, get pictures at full speed: on a slowed processor a frame
 * cost 6 ms with them and 14 ms drawn live, which dropped one in ten. `asked`: `?graphics=0..3`, for tests.
 */
export function firstLevel(device: { touch: boolean; memory?: number; threads?: number; firefox?: boolean; asked?: string | null }): GraphicsLevel {
  if (device.asked && /^[0-3]$/.test(device.asked)) return Number(device.asked) as GraphicsLevel;
  const small = device.memory !== undefined && device.memory <= 4;
  if (!device.touch) return small || (device.threads !== undefined && device.threads <= 4) ? 1 : 0;
  // (Firefox does not say how much memory there is, and is slow at drawing on every phone)
  return device.firefox || small ? 2 : 1;
}

/** Watches how long frames take. `note(ms, limit)` is true when the level should go down by one. */
export function speedWatch() {
  let frames: number[] = [];
  let slowLooks = 0;
  return (ms: number, limit: number): boolean => {
    // (a hidden tab or a stopped game is not a slow frame)
    if (!(ms > 0) || ms > 1000) {
      frames = [];
      slowLooks = 0;
      return false;
    }
    frames.push(ms);
    if (frames.length < LOOK && frames.reduce((a, b) => a + b, 0) < LOOK_MS) return false;
    const middle = frames.sort((a, b) => a - b)[Math.floor(frames.length / 2)];
    frames = [];
    slowLooks = middle > limit ? slowLooks + 1 : 0;
    if (slowLooks < 2) return false;
    slowLooks = 0;
    return true;
  };
}

const inBrowser = typeof window !== 'undefined';
const asked = inBrowser ? new URLSearchParams(window.location?.search ?? '').get('graphics') : null;
let level = firstLevel({
  touch: inBrowser && !!window.matchMedia?.('(pointer: coarse)').matches,
  memory: inBrowser ? (navigator as { deviceMemory?: number }).deviceMemory : undefined,
  threads: inBrowser ? navigator.hardwareConcurrency : undefined,
  firefox: inBrowser && /Firefox/.test(navigator.userAgent),
  asked,
});
const slow = speedWatch();

export const graphicsLevel = (): GraphicsLevel => level;

/** Tell it how long the last frame took (ms). Call it from one drawing loop at a time: the game's or the title's. */
export function noteFrame(ms: number) {
  // (a level asked for in the address stays)
  if (ratioAsked || asked || level >= 3 || !slow(ms, SLOW_FRAME[level])) return;
  // (from live drawing to pictures only between songs, see settleLevel: in one, all of them would have to be made at once.
  // Till then it only leaves out the glows)
  if (level === 0) wanted = Math.min(2, wanted + 1) as GraphicsLevel;
  else level = (level + 1) as GraphicsLevel;
}

/** The level this device should have from the next song on */
let wanted: GraphicsLevel = 0;

/** Call it while no song is running: a device that turned out to be slow gets its pictures from here on */
export function settleLevel() {
  if (wanted > level) level = wanted;
}

let ratioAsked = 0;

/**
 * Whether to draw now, `ms` after the last time. A slow device draws 30 times a second, steadily: left to do as many as it
 * can, it went up and down between 37 and 55, and that is seen more than fewer frames are. (Taps don't wait for a frame:
 * they count at the moment they come.)
 */
export function frameDue(ms: number, at: GraphicsLevel = level): boolean {
  // (the screen's own frames come every 16.7, 11.1 or 8.3 ms: the one nearest to 33.3)
  return at < 2 || ms > 29;
}

/** Canvas pixels for each CSS pixel */
export function pixelRatio(): number {
  return ratioAsked || Math.min((inBrowser && window.devicePixelRatio) || 1, MOST_PIXELS);
}

// Test builds only: the speed test on a phone tries one level and sharpness after another
if (import.meta.env.DEV && inBrowser) {
  (window as unknown as { __graphics?: unknown }).__graphics = {
    set: (l: GraphicsLevel, ratio = 0) => {
      level = l;
      ratioAsked = ratio;
    },
  };
}

/** Below the top level this canvas blurs no glows live, whatever asks for one (the ready-made pictures have theirs in them). */
export function glowsWhenFast(ctx: CanvasRenderingContext2D) {
  const own = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');
  if (!own?.get || !own.set || Object.prototype.hasOwnProperty.call(ctx, 'shadowBlur')) return;
  Object.defineProperty(ctx, 'shadowBlur', {
    configurable: true,
    get: () => own.get!.call(ctx),
    set: (v: number) => own.set!.call(ctx, level > 1 || (level + wanted > 0 && v < SIGNAL_GLOW) ? 0 : v),
  });
}
