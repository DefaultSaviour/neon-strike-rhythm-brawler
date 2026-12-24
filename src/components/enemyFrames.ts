import type { EnemyTier, FrequencyBand } from '../types/game';
import { enemyKey, enemyPeriod, enemyPoseFor } from '../game/customAnimation';
import { getActiveAnimations } from '../game/animationLibrary';
import type { EnemyMotionStyle } from '../game/enemyMotion';
import { enemyArtName, enemySetArt, getEnemyStyle } from '../game/enemyStyles';
import { drawEnemyArt } from './enemyArt';
import { heroPicturesAllIn, heroPieceReady } from './heroSprites';
import { type Box, paint, pixelsHere } from './pictures';
import { letGoOf } from './propSprites';

/**
 * Enemies for a slow device. An enemy is put together from about 14 pictures, and six or seven of them walk in at once:
 * that was the largest part of the work in a frame. They all walk in time and every movement repeats after two or four
 * beats, so here each step of it is put together once, and after that the enemy is one picture.
 */
type Ctx = CanvasRenderingContext2D;

/** Steps in each beat: fine enough that a walk still looks like a walk */
const STEPS = 8;
/**
 * How far an enemy is drawn past its joints: thick arms, blades, horns, hats. Measured on every step of every stance
 * (zz-art/release/tools/edges.cjs): the machines at most 55 to the side, 39 up (70 with wings) and 19 down, the people 32, 22 and 14.
 */
const PAST_MACHINE = { side: 58, up: 42, down: 22 };
const PAST_WINGED = { side: 58, up: 74, down: 22 };
const PAST_PERSON = { side: 36, up: 26, down: 18 };
/** The most steps kept: every enemy of a set in the longest movement */
const MOST = 9 * STEPS * 4;

interface Movement {
  steps: ({ picture: CanvasImageSource; box: Box } | undefined)[];
  /** The player's own version of the movement, if there is one: another one starts afresh */
  custom: unknown;
}
const movements = new Map<string, Movement>();
let kept = 0;
/** Steps put together in this frame: one is enough, or a new enemy would stop the game while all of its steps are made */
let made = 0;

/** Before the steps of other enemies, another stance or another size are made: the old ones only fill the memory */
export function forgetEnemySteps() {
  for (const { steps } of movements.values()) for (const step of steps) letGoOf(step?.picture);
  movements.clear();
  kept = 0;
}

/** Call at the start of a frame */
export function newEnemyFrame() {
  made = 0;
}

/** Which step of a movement this is, `beat` beats into it */
export function stepAt(beat: number, period: number): number {
  const n = Math.round(period * STEPS);
  return ((Math.floor(beat * STEPS + 0.5) % n) + n) % n;
}

/** Draws this enemy as one picture. False when there is none yet: draw it piece by piece. */
export function drawEnemyStep(ctx: Ctx, style: EnemyMotionStyle, beat: number, band: FrequencyBand, tier: EnemyTier, colors: { main: string; accent: string }): boolean {
  const art = enemyArtName(band, tier);
  // (all of them: a step made before the wings have come would never have wings)
  if (!art || !heroPicturesAllIn(art)) return false;
  const library = getActiveAnimations();
  const custom = library[enemyKey(band, tier)]?.[style];
  // (its size on the screen, in steps: a little too big rather than blurred)
  const size = pixelsHere(ctx);
  const key = [art, colors.main, style, size].join();
  const period = enemyPeriod(style, band, tier, library);
  let move = movements.get(key);
  if (!move || move.custom !== custom) {
    move = { steps: new Array(Math.round(period * STEPS)), custom };
    movements.set(key, move);
  }
  const step = stepAt(beat, period);
  if (!move.steps[step] && made === 0) {
    made++;
    // (a window that keeps changing size would fill the memory)
    if (++kept > MOST) {
      movements.clear();
      movements.set(key, move);
      kept = 1;
    }
    const at = step / STEPS;
    const pose = enemyPoseFor(style, at, band, tier, library);
    // (only as big as this enemy is in this step: big pictures are slow to make and fill the memory)
    const joints = [pose.head, pose.chest, pose.pelvis, pose.frontElbow, pose.frontHand, pose.backElbow, pose.backHand, pose.frontKnee, pose.frontFoot, pose.backKnee, pose.backFoot];
    const past = !enemySetArt('machines').includes(art) ? PAST_PERSON : heroPieceReady(art, 'wing') || heroPieceReady(art, 'tail') ? PAST_WINGED : PAST_MACHINE;
    const x = Math.min(...joints.map((p) => p.x)) - past.side;
    const y = Math.min(...joints.map((p) => p.y)) - past.up;
    const box = { x, y, w: Math.max(...joints.map((p) => p.x)) + past.side - x, h: Math.max(...joints.map((p) => p.y)) + past.down - y };
    const picture = paint(box, size, (g) => drawEnemyArt(g, pose, band, tier, colors, at, false), 'enemy');
    if (!picture) return false;
    move.steps[step] = { picture, box };
  }
  // (not made yet: the step next to it, if that is there)
  const n = move.steps.length;
  const found = move.steps[step] ?? move.steps[(step + n - 1) % n] ?? move.steps[(step + 1) % n];
  if (!found) return false;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.drawImage(found.picture, found.box.x, found.box.y, found.box.w, found.box.h);
  ctx.restore();
  return true;
}

/** How many steps this enemy's movement has */
export function enemyStepCount(style: EnemyMotionStyle, band: FrequencyBand, tier: EnemyTier): number {
  return Math.round(enemyPeriod(style, band, tier, getActiveAnimations()) * STEPS);
}

/** Makes one of them. `ctx`: as sharp as the fight, but for the enemy's own size. False while its pictures are loading. */
export function prepareEnemyStep(ctx: Ctx, style: EnemyMotionStyle, step: number, band: FrequencyBand, tier: EnemyTier, colors: { main: string; accent: string }): boolean {
  const art = enemyArtName(band, tier);
  if (!art) return true;
  if (!heroPicturesAllIn(art)) return false;
  const { scale } = getEnemyStyle(band, tier);
  ctx.save();
  ctx.scale(scale, scale);
  made = 0;
  drawEnemyStep(ctx, style, step / STEPS, band, tier, colors);
  ctx.restore();
  return true;
}
