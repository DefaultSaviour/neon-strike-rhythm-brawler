import type { GameEngine } from '../game/gameEngine';
import { HIT_WINDOWS } from '../game/timing';
import type { DebrisPiece } from '../game/debrisPhysics';
import { FLOOR_Y } from '../game/layout';
import { neonShape } from './neonBody';
import type { SkeletonPose } from '../types/game';
import { drawSlashCrescent } from './fighterArt';
import { type Box, drawPicture, paint } from './pictures';
import { drawConveyors, drawPit, type StageFrame } from './stageArt';

/**
 * The scene for a slow device, put together from ready-made pictures only (see pictures.ts). It looks the same as the
 * drawn one, glows and all, except that the backdrop itself stands still (it still lights up on the beat).
 */
type Ctx = CanvasRenderingContext2D;

const LANE_COLORS = { left: '#00f3ff', right: '#ff007f' } as const;
const rgba = (hex: string, alpha: number) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${alpha})`;

/** Two pictures of the same thing, between beats and on the beat: laid over each other, as strongly as the beat is */
interface Pulsing {
  calm: CanvasImageSource;
  beat: CanvasImageSource;
}

function drawPulsing(ctx: Ctx, two: Pulsing, pulse: number, x: number, y: number, w: number, h: number) {
  ctx.drawImage(two.calm, x, y, w, h);
  if (pulse < 0.04) return;
  ctx.save();
  ctx.globalAlpha *= pulse;
  ctx.drawImage(two.beat, x, y, w, h);
  ctx.restore();
}

/** Keeps the last thing made for as long as `key` stays the same */
function keep<T>() {
  let had: { key: string; value: T } | undefined;
  return (key: string, make: () => T | undefined): T | undefined => {
    if (had?.key === key) return had.value;
    const value = make();
    if (value !== undefined) had = { key, value };
    return value;
  };
}

/** The backdrop, the belts and the pit. One of these for each game canvas. */
export function flatStage() {
  const backdrop = keep<Pulsing>();
  const still = keep<Pulsing>();
  const moving = keep<{ left: CanvasImageSource; right: CanvasImageSource }>();
  return {
    /** The whole backdrop, in CSS pixels. `draw(g, pulse)` draws it. False when it could not be made. */
    backdrop(ctx: Ctx, key: string, width: number, height: number, pixels: number, pulse: number, draw: (g: Ctx, pulse: number) => void): boolean {
      const box = { x: 0, y: 0, w: width, h: height };
      const two = backdrop(`${key},${width},${height},${pixels}`, () => {
        const calm = paint(box, pixels, (g) => draw(g, 0));
        const beat = paint(box, pixels, (g) => draw(g, 1));
        return calm && beat && { calm, beat };
      });
      if (two) drawPulsing(ctx, two, pulse, 0, 0, width, height);
      return !!two;
    },
    /** The belts and the pit, in world units. `pixels`: canvas pixels for each of them. */
    floor(ctx: Ctx, f: StageFrame, floor: string, pixels: number) {
      const key = `${floor},${f.halfW.toFixed(1)},${f.worldBottom.toFixed(1)},${pixels.toFixed(3)}`;
      // (a little room above for the glow of the back edge)
      const box = { x: -f.halfW, y: f.top - 14, w: f.halfW * 2, h: f.worldBottom - f.top + 14 };
      const two = still(key, () => {
        const at = (pulse: number) =>
          paint(box, pixels, (g) => {
            drawConveyors({ ...f, ctx: g, pulse, conveyorOffset: 0, part: 'still' }, floor);
            drawPit({ ...f, ctx: g, pulse }, floor, FLOOR_Y);
          });
        const calm = at(0);
        const beat = at(1);
        return calm && beat && { calm, beat };
      });
      // What moves with the belts: a strip one round longer than the belt, of which another stretch shows each frame
      const deep = f.front - f.top;
      const long = f.halfW - f.pitRadius;
      const belts = moving(key, () => {
        const strip = (x: number) => paint({ x, y: f.top, w: long + ROUND, h: deep }, pixels, (g) => drawConveyors({ ...f, ctx: g, halfW: f.halfW + ROUND, pulse: 1, conveyorOffset: 0, part: 'moving' }, floor));
        const left = strip(-f.halfW - ROUND);
        const right = strip(f.pitRadius);
        return left && right && { left, right };
      });
      if (!two || !belts) return;
      drawPulsing(ctx, two, f.pulse, box.x, box.y, box.w, box.h);
      ctx.save();
      ctx.globalAlpha *= 0.5 + 0.5 * f.pulse;
      const o = f.conveyorOffset % ROUND;
      const cut = (strip: CanvasImageSource, from: number, x: number) => ctx.drawImage(strip, from * pixels, 0, long * pixels, deep * pixels, x, f.top, long, deep);
      cut(belts.left, ROUND - o, -f.halfW);
      cut(belts.right, o, f.pitRadius);
      ctx.restore();
    },
  };
}
/** The belts look the same again after this many units */
const ROUND = 40;

/** The bracket and the ring on the floor where each lane is hit */
export function flatStrikeZones(ctx: Ctx, engine: GameEngine) {
  for (const lane of ['left', 'right'] as const) {
    const hot = engine.enemies.some((e) => !e.defeated && e.lane === lane && Math.abs(e.targetTime - engine.songTime) < HIT_WINDOWS.GOOD);
    flatStrikeZone(ctx, lane, (lane === 'left' ? -1 : 1) * engine.hitLineOffset, hot);
  }
}

export function flatStrikeZone(ctx: Ctx, lane: 'left' | 'right', x: number, hot: boolean) {
  const side = lane === 'left' ? -1 : 1;
  const color = LANE_COLORS[lane];
  ctx.save();
  ctx.translate(x, 0);
  drawPicture(ctx, `zone,${lane},${hot}`, { x: -32, y: -76, w: 64, h: FLOOR_Y + 96 }, (g) => {
    g.strokeStyle = rgba(color, hot ? 0.95 : 0.4);
    g.shadowColor = color;
    g.shadowBlur = hot ? 18 : 6;
    g.lineWidth = hot ? 2.2 : 1.4;
    g.beginPath();
    g.moveTo(side * 12, -62);
    g.lineTo(0, -62);
    g.lineTo(0, FLOOR_Y + 4);
    g.lineTo(side * 12, FLOOR_Y + 4);
    g.stroke();
    g.beginPath();
    g.ellipse(0, FLOOR_Y + 2, 18, 5, 0, 0, Math.PI * 2);
    g.stroke();
  });
  ctx.restore();
}

/** Steps the closing ring is drawn in: it closes in 0.19 seconds, so a frame passes more than one */
export const RING_STEPS = 18;

/** One lane's closing ring, `progress` 1 when it appears and 0 on the beat, and the ring it closes onto */
export function flatTimingRing(ctx: Ctx, lane: 'left' | 'right', x: number, y: number, progress: number, perfect: boolean) {
  const color = LANE_COLORS[lane];
  const step = Math.round(progress * RING_STEPS);
  const p = step / RING_STEPS;
  const r = 22 + p * 36;
  const reach = r + 14;
  ctx.save();
  ctx.translate(x, y);
  drawPicture(ctx, `ring,${lane},${step},${perfect}`, { x: -reach, y: -reach, w: reach * 2, h: reach * 2 }, (g) => {
    g.strokeStyle = rgba(color, 0.75 + (1 - p) * 0.25);
    g.shadowColor = color;
    g.shadowBlur = 14;
    g.lineWidth = 2.5 + (1 - p) * 1.5;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = rgba('#ffffff', perfect ? 0.9 : 0.22);
    g.lineWidth = 1;
    g.shadowBlur = 0;
    g.beginPath();
    g.arc(0, 0, 22, 0, Math.PI * 2);
    g.stroke();
  });
  ctx.restore();
}

/**
 * The pool of coloured shadow under someone, round the origin. The fade itself is squashed flat: a round one behind a flat
 * oval was cut off along its top and bottom, and looked like a box under their feet.
 */
export function paintFloorShadow(g: Ctx, w: number, flat: number, stops: [number, string][]) {
  g.save();
  g.scale(1, flat);
  const fade = g.createRadialGradient(0, 0, 1, 0, 0, w);
  for (const [at, color] of stops) fade.addColorStop(at, color);
  g.fillStyle = fade;
  g.beginPath();
  g.arc(0, 0, w, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** Someone's shadow: their colour in the middle, dark round it */
export const shadowStops = (color: string): [number, string][] => [
  [0, rgba(color, 0.5)],
  [0.6, 'rgba(0, 0, 0, 0.3)'],
  [1, 'rgba(0, 0, 0, 0)'],
];

/** The same from a ready-made picture */
export function flatFloorShadow(ctx: Ctx, x: number, color: string, w: number, strength = 1) {
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.translate(x, FLOOR_Y + 2);
  drawPicture(ctx, `shadow,${color},${w}`, { x: -w, y: -w * 0.24, w: w * 2, h: w * 0.48 }, (g) => paintFloorShadow(g, w, 0.22, shadowStops(color)));
  ctx.restore();
}

type Spark = Pick<GameEngine['particles'][number], 'sparkType' | 'color' | 'x' | 'y' | 'vx' | 'vy' | 'size' | 'alpha'>;

export function flatParticles(ctx: Ctx, sparks: Spark[]) {
  for (const p of sparks) {
    ctx.save();
    ctx.globalAlpha *= p.alpha;
    ctx.translate(p.x, p.y);
    if (p.sparkType === 'line') {
      const dx = p.vx * 0.025;
      const dy = p.vy * 0.025;
      ctx.rotate(Math.atan2(-dy, -dx));
      // (a streak 20 long, made as long as this one)
      ctx.scale(Math.max(1, Math.hypot(dx, dy)) / 20, 1);
      drawPicture(ctx, `streak,${p.color}`, { x: -4, y: -7, w: 28, h: 14 }, (g) => {
        g.strokeStyle = g.shadowColor = p.color;
        g.shadowBlur = 10;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(20, 0);
        g.stroke();
      });
    } else if (p.sparkType === 'ring') {
      const size = p.size < 40 ? 30 : p.size < 110 ? 75 : 180;
      const k = p.size / size;
      ctx.scale(k, k);
      drawPicture(ctx, `wave,${p.color},${size}`, { x: -size - 10, y: -size * 0.28 - 10, w: size * 2 + 20, h: size * 0.56 + 20 }, (g) => {
        g.strokeStyle = g.shadowColor = p.color;
        g.shadowBlur = 10;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(0, 0, size, size * 0.28, 0, 0, Math.PI * 2);
        g.stroke();
      });
    } else if (p.sparkType === 'flash') {
      ctx.scale(p.size / 40, p.size / 40);
      drawPicture(ctx, 'flash', { x: -40, y: -40, w: 80, h: 80 }, (g) => {
        const fade = g.createRadialGradient(0, 0, 0, 0, 0, 40);
        fade.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        fade.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
        fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
        g.fillStyle = fade;
        g.fillRect(-40, -40, 80, 80);
      });
    } else {
      const k = (p.sparkType === 'ember' ? p.size : p.size * 0.6) / 3;
      ctx.scale(k, k);
      drawPicture(ctx, `spark,${p.color}`, { x: -9, y: -9, w: 18, h: 18 }, (g) => {
        g.fillStyle = g.shadowColor = p.color;
        g.shadowBlur = 10;
        g.beginPath();
        g.arc(0, 0, 3, 0, Math.PI * 2);
        g.fill();
      });
    }
    ctx.restore();
  }
}

/** A splinter of armour (the canvas is already moved and turned to it) */
export function flatShard(ctx: Ctx, p: Pick<DebrisPiece, 'color' | 'halfLength'>) {
  // (in three sizes: each of its own took a picture for every one)
  const size = p.halfLength < 5 ? 4 : p.halfLength < 8 ? 6 : 9;
  const reach = size + 4;
  drawPicture(ctx, `shard,${p.color},${size}`, { x: -reach, y: -reach, w: reach * 2, h: reach * 2 }, (g) => {
    g.lineCap = 'round';
    neonShape(g, [{ x: -size, y: -size * 0.5 }, { x: size, y: 0 }, { x: -size * 0.5, y: size }], p.color, 4);
  });
}

/** Ninja smoke: soft puffs, so where they overlap no edge shows */
export function flatSmoke(ctx: Ctx, puffs: DebrisPiece[]) {
  for (const p of puffs) {
    if (p.alpha <= 0) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.alpha);
    ctx.translate(p.x, p.y);
    ctx.scale(p.radius / 20, p.radius / 20);
    drawPicture(ctx, `puff,${p.accent},${p.color}`, { x: -24, y: -24, w: 48, h: 48 }, (g) => {
      const light = g.createRadialGradient(-4, -4, 2, 0, 0, 24);
      light.addColorStop(0, rgba(p.accent ?? p.color, 0.2));
      light.addColorStop(0.6, rgba(p.color, 0.13));
      light.addColorStop(1, rgba(p.color, 0));
      g.fillStyle = light;
      g.fillRect(-24, -24, 48, 48);
    });
    ctx.restore();
  }
}

/** One of a boss's fists, `u` 0 when it is thrown and 1 on the beat, with `outer` and `core` its colours by then. `back`: where its tail points. */
export function flatFist(ctx: Ctx, x: number, y: number, r: number, u: number, colors: { outer: string; core: string; glow: string; tail: string }, back: number | null, spin: number) {
  const step = Math.round(u * 12);
  ctx.save();
  ctx.translate(x, y);
  if (back !== null) {
    ctx.save();
    ctx.rotate(back);
    ctx.scale(1, r / 10);
    drawPicture(ctx, `tail,${colors.glow},${colors.tail}`, { x: -6, y: -6, w: 42, h: 12 }, (g) => {
      const fade = g.createLinearGradient(0, 0, 34, 0);
      fade.addColorStop(0, rgba(colors.glow, 0.7));
      fade.addColorStop(1, rgba(colors.tail, 0));
      g.strokeStyle = fade;
      g.lineWidth = 11;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(34, 0);
      g.stroke();
    });
    ctx.restore();
  }
  ctx.scale(r / 12, r / 12);
  drawPicture(ctx, `fist,${step},${colors.outer === '#ffffff'},${colors.glow}`, { x: -30, y: -30, w: 60, h: 60 }, (g) => {
    g.fillStyle = colors.outer;
    g.shadowColor = colors.glow;
    g.shadowBlur = 10 + 26 * u;
    g.beginPath();
    g.arc(0, 0, 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = colors.core;
    g.beginPath();
    g.arc(0, 0, 6, 0, Math.PI * 2);
    g.fill();
  });
  // Crackling sparks over the last stretch: it's about to go
  if (u > 0.7 && colors.outer !== '#ffffff') {
    const k = Math.round(((u - 0.7) / 0.3) * 4) / 4;
    ctx.rotate(spin);
    drawPicture(ctx, `crackle,${k}`, { x: -24, y: -24, w: 48, h: 48 }, (g) => {
      g.strokeStyle = g.shadowColor = '#ffffff';
      g.shadowBlur = 8;
      g.lineWidth = 1.6;
      g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        g.lineTo(Math.cos(a) * 12 * (1 + 0.7 * k), Math.sin(a) * 12 * (1 + 0.7 * k));
      }
      g.stroke();
    });
  }
  ctx.restore();
}

/** A picture of something that seldom changes: made again only when `key` does, and only the last one is kept */
export function latestPicture() {
  const last = keep<CanvasImageSource>();
  return (ctx: Ctx, key: string, box: Box, pixels: number, draw: (g: Ctx) => void) => {
    const picture = last(key, () => paint(box, pixels, draw, 'small', key));
    if (picture) ctx.drawImage(picture, box.x, box.y, box.w, box.h);
    else draw(ctx);
  };
}

/** The bright crescent of a blow */
export function flatSlash(ctx: Ctx, slash: NonNullable<SkeletonPose['bladeSlash']>) {
  const { start, end, curveOffset, color } = slash;
  const middle = (start.y + end.y) / 2 + curveOffset;
  const x = Math.min(start.x, end.x) - 30;
  const y = Math.min(start.y, end.y, middle) - 30;
  const box = { x, y, w: Math.max(start.x, end.x) + 30 - x, h: Math.max(start.y, end.y, middle) + 30 - y };
  drawPicture(ctx, `slash,${[start.x, start.y, end.x, end.y, curveOffset].map(Math.round).join()},${color}`, box, (g) => drawSlashCrescent(g, slash));
}
