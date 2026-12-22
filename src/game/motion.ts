import { Point2D, SkeletonPose } from '../types/game';
import { EnemyPose, enemyPose } from './enemyMotion';

/**
 * Animation helpers for the player fighter.
 *
 * The old strike animation slid linearly from idle to the attack pose and back,
 * which reads as floaty. Good fighting-game animation is about contrast:
 * a very fast snap INTO the hit (slightly overshooting, then settling), a short
 * hold so the eye can read the pose, then a softer recovery. The fighter also
 * lunges toward the enemy so the blow visibly travels.
 */

/** 0..1 -> 0..1 with a small overshoot past 1 before settling (a "snap"). */
export function easeOutBack(t: number, overshoot = 1.6): number {
  const x = Math.min(1, Math.max(0, t)) - 1;
  return 1 + (overshoot + 1) * x * x * x + overshoot * x * x;
}

export function easeOutCubic(t: number): number {
  const x = 1 - Math.min(1, Math.max(0, t));
  return 1 - x * x * x;
}

export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Linear blend between two poses. Unlike lerpPose, `t` may go past 1 for overshoot. */
export function blendPose(a: SkeletonPose, b: SkeletonPose, t: number): SkeletonPose {
  const mix = (p: Point2D, q: Point2D): Point2D => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  const mixList = (p?: Point2D[], q?: Point2D[]) =>
    p && q && p.length === q.length ? p.map((pt, i) => mix(pt, q[i])) : q ?? p;
  // (an arm turns at the shoulder and the elbow: sliding its joints in straight lines folded it up through his body)
  const turn = (from: Point2D, a1: Point2D, a2: Point2D, b1: Point2D, b2: Point2D): Point2D => {
    if (t === 0) return a2;
    const u = Math.atan2(a2.y - a1.y, a2.x - a1.x);
    const v = Math.atan2(b2.y - b1.y, b2.x - b1.x);
    const angle = u + Math.atan2(Math.sin(v - u), Math.cos(v - u)) * t;
    const la = Math.hypot(a2.x - a1.x, a2.y - a1.y);
    const length = la + (Math.hypot(b2.x - b1.x, b2.y - b1.y) - la) * t;
    return { x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length };
  };
  const part = (p = 0, q = 0) => Math.max(0, Math.min(1, p + (q - p) * t));
  const leftShoulder = mix(a.leftShoulder, b.leftShoulder);
  const leftElbow = turn(leftShoulder, a.leftShoulder, a.leftElbow, b.leftShoulder, b.leftElbow);
  const rightShoulder = mix(a.rightShoulder, b.rightShoulder);
  const rightElbow = turn(rightShoulder, a.rightShoulder, a.rightElbow, b.rightShoulder, b.rightElbow);
  return {
    head: mix(a.head, b.head),
    chest: mix(a.chest, b.chest),
    pelvis: mix(a.pelvis, b.pelvis),
    leftShoulder,
    leftElbow,
    leftHand: turn(leftElbow, a.leftElbow, a.leftHand, b.leftElbow, b.leftHand),
    rightShoulder,
    rightElbow,
    rightHand: turn(rightElbow, a.rightElbow, a.rightHand, b.rightElbow, b.rightHand),
    leftHip: mix(a.leftHip, b.leftHip),
    leftKnee: mix(a.leftKnee, b.leftKnee),
    leftFoot: mix(a.leftFoot, b.leftFoot),
    rightHip: mix(a.rightHip, b.rightHip),
    rightKnee: mix(a.rightKnee, b.rightKnee),
    rightFoot: mix(a.rightFoot, b.rightFoot),
    scarf: mixList(a.scarf, b.scarf),
    prop: b.prop ?? a.prop,
    ...(a.prop && b.prop && a.prop !== b.prop && t < 1 && { changing: { prop: a.prop, t: Math.max(0, t) } }),
    ...((a.twoHands || b.twoHands) && { twoHands: part(a.twoHands, b.twoHands) }),
    ...((a.hides || b.hides) && { hides: part(a.hides, b.hides) }),
    shot: b.shot,
    spin: b.spin,
    flyingArm: b.flyingArm,
    bladeSlash: b.bladeSlash ?? a.bladeSlash,
  };
}

/** Strike timeline, as fractions of the whole attack. */
export const STRIKE_PHASES = {
  /** End of the snap into the attack pose */
  impact: 0.28,
  /** End of the hold on the attack pose */
  hold: 0.6,
} as const;

export interface StrikeFrame {
  pose: SkeletonPose;
  /** Horizontal body offset toward the enemy (world units) */
  lungeX: number;
  /** True while the blow is landing (used to draw the slash trail) */
  active: boolean;
  /** True while he is staying in the last pose of a move, waiting for the next attack */
  held?: boolean;
}

/**
 * Pose of the fighter `progress` (0..1) of the way through a strike.
 * `fromPose` is wherever the fighter was when the button was pressed, so fast
 * strings of hits chain smoothly instead of snapping back to idle each time.
 */
export function strikeFrame(
  progress: number,
  fromPose: SkeletonPose,
  strikePose: SkeletonPose,
  restPose: SkeletonPose,
  lungeX: number
): StrikeFrame {
  const p = Math.min(1, Math.max(0, progress));
  if (p < STRIKE_PHASES.impact) {
    const t = p / STRIKE_PHASES.impact;
    return { pose: blendPose(fromPose, strikePose, easeOutBack(t)), lungeX: lungeX * easeOutCubic(t), active: true };
  }
  if (p < STRIKE_PHASES.hold) {
    return { pose: strikePose, lungeX, active: true };
  }
  const t = easeInOutCubic((p - STRIKE_PHASES.hold) / (1 - STRIKE_PHASES.hold));
  return { pose: blendPose(strikePose, restPose, t), lungeX: lungeX * (1 - t), active: false };
}

/**
 * Idle fighting stance that bounces on the music's beat: knees dip as the beat
 * lands (`pulse` = 1) and spring back up between beats.
 */
export function idleBouncePose(rest: SkeletonPose, pulse: number, sway: number): SkeletonPose {
  const dip = pulse * 4;
  const lift = (pt: Point2D, amount: number, dx = 0): Point2D => ({ x: pt.x + dx, y: pt.y + amount });
  return {
    ...rest,
    head: lift(rest.head, dip * 1.1, sway * 0.6),
    chest: lift(rest.chest, dip, sway * 0.4),
    pelvis: lift(rest.pelvis, dip * 0.9),
    leftShoulder: lift(rest.leftShoulder, dip),
    rightShoulder: lift(rest.rightShoulder, dip),
    leftElbow: lift(rest.leftElbow, dip * 0.8),
    rightElbow: lift(rest.rightElbow, dip * 0.8),
    leftHand: lift(rest.leftHand, dip * 0.7 - pulse * 2),
    rightHand: lift(rest.rightHand, dip * 0.7 - pulse * 2),
    leftHip: lift(rest.leftHip, dip * 0.9),
    rightHip: lift(rest.rightHip, dip * 0.9),
    // Knees push outward as the body sinks; feet stay planted.
    leftKnee: lift(rest.leftKnee, dip * 0.5, -dip * 0.6),
    rightKnee: lift(rest.rightKnee, dip * 0.5, dip * 0.6),
    scarf: rest.scarf?.map((pt, i) => ({ x: pt.x - sway * i * 0.8, y: pt.y + dip + Math.sin(sway + i) * i * 1.5 })),
  };
}

/** Where each scarf segment hangs behind the head when he stands still (matches the Striker's stance). */
const SCARF_REST = [
  { back: 8, down: 2 },
  { back: 22, down: 6 },
  { back: 38, down: 12 },
  { back: 55, down: 18 },
];
/** How fast each segment catches up with the head (per second): the tip lags the most. */
const SCARF_FOLLOW = [40, 24, 16, 11];

/**
 * A scarf that trails the head: each segment chases its place behind the
 * head, the tip slowest, so it whips round when he spins or changes side
 * and streams out when he lunges.
 * @param prev last frame's scarf (or undefined to start at rest)
 * @param facing 1 when he faces right, -1 when he faces left
 */
export function trailingScarf(prev: Point2D[] | undefined, head: Point2D, facing: 1 | -1, dt: number, wave: number): Point2D[] {
  return SCARF_REST.map((r, i) => {
    const target = { x: head.x - facing * r.back, y: head.y + r.down + Math.sin(wave + i * 0.9) * (i + 1) * 1.2 };
    const from = prev?.[i];
    if (!from) return target;
    const k = 1 - Math.exp(-SCARF_FOLLOW[i] * Math.max(0, dt));
    return { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k };
  });
}

/**
 * Convert an enemy-style skeleton (front/back limbs) into the player's
 * skeleton format (left/right limbs). The player's LEFT limbs lead, so they
 * take the front limbs. A scarf is added, streaming behind the head.
 */
export function playerPoseFromEnemyPose(p: EnemyPose, scarfWave = 0): SkeletonPose {
  const h = p.head;
  const behind = p.facingCamera ? 0.4 : 1; // a front-facing scarf hangs down more
  return {
    head: p.head,
    chest: p.chest,
    pelvis: p.pelvis,
    leftShoulder: p.frontShoulder,
    leftElbow: p.frontElbow,
    leftHand: p.frontHand,
    rightShoulder: p.backShoulder,
    rightElbow: p.backElbow,
    rightHand: p.backHand,
    leftHip: { x: p.pelvis.x + 2, y: p.pelvis.y },
    leftKnee: p.frontKnee,
    leftFoot: p.frontFoot,
    rightHip: { x: p.pelvis.x - 2, y: p.pelvis.y },
    rightKnee: p.backKnee,
    rightFoot: p.backFoot,
    scarf: [1, 2, 3, 4].map((i) => ({
      x: h.x - 4 - i * 14 * behind,
      y: h.y + 2 + i * (behind < 1 ? 7 : 3) + Math.sin(scarfWave + i * 0.9) * i * 1.6,
    })),
  };
}

/** The player celebrating: facing you, hands up, bouncing on the beat. */
export function playerVictoryPose(beat: number): SkeletonPose {
  return playerPoseFromEnemyPose(enemyPose('sway', beat, 'agile'), beat * Math.PI);
}

/** How long each blow takes in the progress-bar attack chain (seconds) */
export const CHAIN_STRIKE_SEC = 0.26;

export interface ChainFrame {
  pose: SkeletonPose;
  /** True while the blow is landing (draw the slash) */
  active: boolean;
  /** Which strike in the chain this is (0, 1, 2...) */
  strikeIndex: number;
}

/**
 * The fighter throwing a non-stop chain of attacks, each one snapping out
 * from his guard and recovering back to it, so blows flow into each other
 * with no jumps. `pickMove(i)` chooses the i-th strike's pose (already facing
 * the right way), so the caller can use moves from the current combo tier.
 */
export function attackChainFrame(
  elapsed: number,
  pickMove: (strikeIndex: number) => SkeletonPose,
  rest: SkeletonPose
): ChainFrame {
  const t = Math.max(0, elapsed);
  const strikeIndex = Math.floor(t / CHAIN_STRIKE_SEC);
  const progress = (t - strikeIndex * CHAIN_STRIKE_SEC) / CHAIN_STRIKE_SEC;
  const frame = strikeFrame(progress, rest, pickMove(strikeIndex), rest, 0);
  return { pose: frame.pose, active: frame.active, strikeIndex };
}
