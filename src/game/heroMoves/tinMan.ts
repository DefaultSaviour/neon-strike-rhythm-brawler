import { AttackMove, SkeletonPose } from '../../types/game';
import { FLOOR, Point } from '../enemyMotion';
import { armReaching, buildFighterPose, buildKey, comboMove, FighterSpec, headOf, LimbAngles, withHolds } from './poseBuilder';

/**
 * THE TIN MAN: the woodsman made of tin from the old fairy tale of the
 * yellow road (the books, not any film's costume or songs): a funnel hat,
 * a riveted tin face and chest, and a two-handed axe (drawn by fighterArt).
 * EVERY hit is the axe: chops, cuts, swings and jabs, never a fist, a foot
 * or his head (the user's rule). His rear hand only leaves the handle after
 * a hit, for the oil can he squeaks his joints with and for his heart. In
 * tier 4 he has rusted solid: his whole body is locked in his stance and
 * only his forearms still swing, from the elbow. His top-level form: he gets a heart, glowing in his chest.
 *
 * Built the round-one way: each move is ONE clear idea in a few big poses,
 * every hit is held for a beat (withHolds), and the hips stay near the
 * centre. 21 combos over the 5 tiers (5, 5, 4, 4, 3); the first keyframe is
 * the hit. Every hit trails out to the axe head.
 *
 * Angles: 0 deg = toward the enemy, 90 = down, -90 = up, 180 = back. Feet
 * planted on the floor are at y = 68.
 */

const TRAIL = '#c9d6e3'; // polished tin
const F = FLOOR;
/** How far an axe hit reaches past his hand: out to the axe head. */
export const AXE_REACH = 30;

const straight = (deg: number): LimbAngles => ({ upper: deg, lower: deg });

/** Where his upper arms are locked when he's rusted (the same as his stance). */
const FRONT_UPPER = 20;
const BACK_UPPER = 100;
/** The stance: standing tall and stiff-legged, the axe raised in front. */
const stance = { pelvis: { x: 0, y: 8 }, frontLeg: { x: 14, y: F }, backLeg: { x: -14, y: F } };
const axeUp: LimbAngles = { upper: FRONT_UPPER, lower: -40 };
const rearDown: LimbAngles = { upper: BACK_UPPER, lower: 60 };
/** A stiff step in behind a hit. */
const step = { pelvis: { x: 6, y: 10 }, frontLeg: { x: 28, y: F }, backLeg: { x: -12, y: F } };
/** Down low behind a cut at their shins. */
const low = { pelvis: { x: 2, y: 34 }, frontLeg: { x: 32, y: F }, backLeg: { x: -24, y: F } };
/** Right down behind a splitting blow, his back knee nearly on the floor. */
const deep = { pelvis: { x: 6, y: 30 }, frontLeg: { x: 32, y: F }, backLeg: { x: -26, y: F } };
/** Up on straight legs, thrown back by an upward cut. */
const tall = { pelvis: { x: -2, y: 4 }, frontLeg: { x: 14, y: F }, backLeg: { x: -18, y: F } };
/** Off the ground, his stiff legs apart. */
const leaping = { pelvis: { x: 4, y: -16 }, frontLeg: { upper: 40, lower: 60 }, backLeg: { upper: 120, lower: 150 } };

/** A keyframe; `oil` puts the oil can in his rear hand, aimed at his jaw. `heart`: rear hand over his heart. */
type Key = FighterSpec & { ms?: number; oil?: boolean; heart?: boolean };

/** The rear hand reaching to his jaw (oiling it) or to his chest (over his new heart). */
function rearTo(k: Key): Key {
  if (!k.oil && !k.heart) return k;
  const head = headOf(k);
  const lean = ((k.lean ?? 0) * Math.PI) / 180;
  const chest: Point = { x: k.pelvis.x + Math.sin(lean) * 30, y: k.pelvis.y - Math.cos(lean) * 30 };
  const target = k.oil ? { x: head.x + 6, y: head.y + 10 } : { x: chest.x + 5, y: chest.y + 4 };
  return { ...k, backArm: armReaching(k, 'back', target), ...(k.oil ? { prop: 'oilcan' as const } : {}) };
}

let nextId = 1401;
function combo(tier: AttackMove['tier'], name: string, description: string, keys: Key[]): AttackMove {
  return comboMove(nextId++, tier, name, description, withHolds(keys.map(rearTo).map((k) => buildKey(k, TRAIL, k.ms ?? 0))));
}

/** Standing tall and stiff, the axe raised in front, the rear arm straight down. */
export const TIN_MAN_IDLE: SkeletonPose = buildFighterPose({ ...stance, lean: 4, frontArm: axeUp, backArm: rearDown }, TRAIL);

/** Back in his stance. */
const ready = (ms: number): Key => ({ ms, ...stance, lean: 4, frontArm: axeUp, backArm: rearDown });
/** A stiff chop down with the axe. */
const chop = (extra: Partial<Key> = {}): Key => ({ ...step, lean: 14, frontArm: straight(32), backArm: straight(110), trail: { from: 'frontHand', reach: AXE_REACH, curve: 24 }, ...extra });
/** A flat swing across. */
const swing = (extra: Partial<Key> = {}): Key => ({ ...step, lean: 10, frontArm: straight(0), backArm: straight(150), trail: { from: 'frontHand', reach: AXE_REACH, curve: 26 }, ...extra });
/** A cut from low to high, right up past their chin. */
const risingCut = (extra: Partial<Key> = {}): Key => ({ ...tall, lean: -12, frontArm: straight(-40), backArm: straight(120), trail: { from: 'frontHand', reach: AXE_REACH, curve: -28 }, ...extra });
/** Down low, the axe cut across at their shins. */
const lowCut = (extra: Partial<Key> = {}): Key => ({ ...low, lean: 16, frontArm: straight(16), backArm: straight(150), trail: { from: 'frontHand', reach: AXE_REACH, curve: 24 }, ...extra });
/** The head of the axe driven straight at them. */
const jab = (extra: Partial<Key> = {}): Key => ({ ...step, pelvis: { x: 10, y: 16 }, frontLeg: { x: 36, y: F }, backLeg: { x: -18, y: F }, lean: 24, frontArm: straight(-8), backArm: straight(130), trail: { from: 'frontHand', reach: AXE_REACH }, ...extra });
/** The splitting blow: the axe brought right down into the ground in front of him. */
const split = (extra: Partial<Key> = {}): Key => ({ ...deep, lean: 30, tilt: -14, frontArm: straight(48), backArm: straight(110), trail: { from: 'frontHand', reach: AXE_REACH, curve: 34 }, ...extra });
/** A chop from the top of a jump. */
const leapChop = (extra: Partial<Key> = {}): Key => ({ ...leaping, lean: 22, frontArm: straight(22), backArm: straight(120), trail: { from: 'frontHand', reach: AXE_REACH, curve: 34 }, ...extra });
/** The axe held high over his head, ready for the next chop. */
const raised = (ms: number): Key => ({ ms, ...stance, lean: -4, frontArm: straight(-80), backArm: rearDown });
/** The axe left standing in the ground, both hands still on it. */
const buried = (ms: number): Key => ({ ms, ...deep, pelvis: { x: 8, y: 36 }, lean: 36, tilt: -24, frontArm: straight(60), backArm: straight(110) });
/** Landed low from a jump, the axe down in front. */
const landed = (ms: number): Key => ({ ms, ...low, lean: 22, frontArm: straight(38), backArm: straight(120) });
/** Standing over the end of a swing, the axe let down low in front of him. */
const lowGuard = (ms: number): Key => ({ ms, ...stance, pelvis: { x: 4, y: 12 }, frontLeg: { x: 24, y: F }, backLeg: { x: -18, y: F }, lean: 10, frontArm: { upper: 68, lower: 42 }, backArm: rearDown });
/** Oiling his squeaky jaw. */
const oiling = (ms: number): Key => ({ ms, ...stance, lean: 0, tilt: -14, frontArm: { upper: 60, lower: 80 }, backArm: rearDown, oil: true });
/** A hand over his new heart (the finishers). */
const heartPose = (ms: number): Key => ({ ms, ...stance, pelvis: { x: 0, y: 6 }, lean: -4, tilt: -8, frontArm: { upper: -60, lower: -80 }, backArm: rearDown, heart: true });

/**
 * Rusted solid (tier 4): his body locked exactly in his stance, upper arms
 * and all; only his forearms move, from the elbow (`front` / `back` are the
 * forearm angles).
 */
const rusted = (front: number, back = rearDown.lower, extra: Partial<Key> = {}): Key => ({
  ...stance,
  lean: 4,
  frontArm: { upper: FRONT_UPPER, lower: front },
  backArm: { upper: BACK_UPPER, lower: back },
  ...extra,
});

export const TIN_MAN_MOVES: AttackMove[] = [
  // ======================= Tier 1: the woodsman =======================
  combo(1, 'Axe Chop', 'A stiff chop straight down with the axe', [chop(), ready(150)]),
  combo(1, 'Flat Swing', 'Swings the axe across, flat and jerky, and lets it drop low', [swing(), lowGuard(150)]),
  combo(1, 'Rising Cut', 'Cuts from low to high, right up past their chin', [risingCut(), ready(150)]),
  combo(1, 'Low Cut', 'Drops down and cuts across at their shins', [lowCut(), ready(150)]),
  combo(1, 'Axe Jab', 'Jabs the head of the axe straight at them', [jab(), ready(150)]),

  // ================= Tier 2: the forest =================
  combo(2, 'Timber!', 'Chops down hard, then raises the axe for the next tree', [chop({ frontArm: straight(42), lean: 20 }), raised(170)]),
  combo(2, 'Double Chop', 'Chop, then chop again a little higher', [chop(), { ms: 100, ...chop({ frontArm: straight(6), lean: 4 }) }]),
  combo(2, 'Log Splitter', 'Brings the axe right down and leaves it in the ground', [split(), buried(170)]),
  combo(2, 'Robot Turn', 'Turns stiffly on the spot, the axe out flat', [swing({ spin: true, pelvis: { x: 0, y: 8 }, lean: 0, frontLeg: { x: 8, y: F }, backLeg: { x: -8, y: F } }), ready(170)]),
  combo(2, 'Root and Branch', 'Cuts low at the root, then high at the branches', [lowCut(), { ms: 110, ...risingCut() }]),

  // =================== Tier 3: squeaky joints ===================
  combo(3, 'Oil Change', 'Chops, then gives his squeaky jaw a quick oil', [chop(), oiling(180)]),
  combo(3, 'Leap Chop', 'Jumps, chops from the top of it, and lands low', [leapChop(), landed(170)]),
  combo(3, 'Woodpecker', 'Jabs, then pulls straight into a chop: knock knock', [jab({ frontArm: straight(-16) }), { ms: 100, ...chop({ frontArm: straight(38), lean: 18 }) }]),
  combo(3, 'Squeaky Swing', 'Swings so hard his joints squeak, then oils them', [swing({ frontArm: straight(-10) }), oiling(180)]),

  // ================= Tier 4: rusted solid =================
  // Every pose here is his stance; only the forearms swing
  combo(4, 'Rusty Chop', 'Rusted stiff: only his forearms still swing the axe down', [
    rusted(60, rearDown.lower, { trail: { from: 'frontHand', reach: AXE_REACH, curve: 22 } }),
    { ms: 160, ...rusted(-70) },
  ]),
  combo(4, 'Dead Weight', 'Rusted stiff: a short chop, and the axe drops by its own weight', [
    rusted(24, rearDown.lower, { trail: { from: 'frontHand', reach: AXE_REACH, curve: 18 } }),
    { ms: 160, ...rusted(80) },
  ]),
  combo(4, 'Creaky Sweep', 'Rusted stiff: his forearms creak round in a flat sweep', [
    rusted(-2, rearDown.lower, { trail: { from: 'frontHand', reach: AXE_REACH, curve: 26 } }),
    { ms: 160, ...rusted(-80) },
  ]),
  combo(4, 'Seized Up', 'Rusted stiff: a chop down, and the axe jerks back up into them', [
    rusted(50, rearDown.lower, { trail: { from: 'frontHand', reach: AXE_REACH, curve: 22 } }),
    { ms: 110, ...rusted(4, rearDown.lower, { trail: { from: 'frontHand', reach: AXE_REACH, curve: -22 } }) },
  ]),

  // ================= Tier 5: the heart =================
  combo(5, 'Heartfelt', 'Chop, swing, then a hand over his new heart', [chop(), { ms: 100, ...swing() }, heartPose(180)]),
  combo(5, 'Tick Tock', 'Swings the axe low and high like a clock, then the heart', [lowCut(), { ms: 110, ...risingCut() }, heartPose(180)]),
  combo(5, 'Timberrr', 'Swing, a leaping chop, the biggest split of all, and the heart', [swing(), { ms: 100, ...leapChop() }, { ms: 110, ...split() }, heartPose(180)]),
];
