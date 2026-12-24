import { FLOOR, type EnemyPose, type Point } from './enemyMotion';
import { enemySetArt, FALLS_WHOLE, VANISHES } from './enemyStyles';
import { LIMB_WIDTH, TORSO_WIDTH } from './bodyProportions';
import { HERO_PARTS } from './heroParts';

/**
 * Rigid-body physics for the pieces enemies shatter into.
 *
 * Each piece is a simple rigid shape (a stick, a ball or a triangle) with mass,
 * spin and a few "contact points". When a contact point hits the floor we apply
 * a proper impulse at THAT point, so:
 *   - a stick landing on one end flips and tumbles,
 *   - pieces bounce a little lower each time and then settle,
 *   - friction turns sliding into rolling and slows things down,
 *   - the conveyor belts drag resting pieces toward the pit, where they fall.
 *
 * Coordinates are world units with y pointing DOWN (canvas style). The floor
 * is the line y = world.floorY, except over the pit (|x| < pitHalfWidth).
 */

export type DebrisShape = 'segment' | 'circle' | 'shard';
export type DebrisRole = 'head' | 'torso' | 'limb' | 'weapon' | 'shard' | 'body' | LooseItem;
/** What an enemy that is not a machine loses when it is hit (a pearl can be a mint too) */
export type LooseItem = 'curler' | 'pearl' | 'teeth' | 'sweet' | 'wool' | 'biscuit' | 'fish' | 'flower' | 'duck' | 'ball' | 'coin' | 'star' | 'log' | 'smoke';

export interface DebrisPiece {
  id: number;
  shape: DebrisShape;
  role: DebrisRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Rotation in radians */
  angle: number;
  /** Spin in radians per second */
  vAngle: number;
  /** Segment: half its length. Shard: its size. Circle: unused (0). */
  halfLength: number;
  /** Thickness radius used for collisions and drawing */
  radius: number;
  mass: number;
  inertia: number;
  color: string;
  accent: string;
  /** 1 = freshly cut and glowing white-hot, cools to 0 */
  heat: number;
  life: number;
  maxLife: number;
  alpha: number;
  /** True once it has dropped below the floor into the pit */
  inPit: boolean;
  /** Seconds this piece has been lying still on the floor (it fades once settled) */
  restTime?: number;
  /** True once it has ridden a conveyor belt (it then gets time to reach the pit) */
  rodeBelt?: boolean;
  /** The struck enemy's own drawn piece, in place of a plain stick (see ENEMY_ART) */
  art?: DebrisArt;
  /** A whole enemy, knocked over in one piece (role 'body') */
  body?: DebrisBody;
}

/** An enemy that is not broken: its bone runs up its body, through `middle` */
export interface DebrisBody {
  who: string;
  /** How it stood when it was hit (the right way up), and how it lies once it has gone limp */
  from: EnemyPose;
  limp: EnemyPose;
  middle: Point;
  scale: number;
  flip: 1 | -1;
}

export interface DebrisArt {
  /** Whose pieces (heroParts.ts) */
  who: string;
  part: 'head' | 'torso' | 'topHead' | 'topTorso' | 'nearUpperArm' | 'nearForearm' | 'nearThigh' | 'nearShin' | 'wing' | 'tail';
  scale: number;
  /** Which way the enemy faced */
  flip: 1 | -1;
}

export interface DebrisWorld {
  floorY: number;
  pitHalfWidth: number;
  /** Conveyor surface speed (units/s). Both belts move toward the centre. */
  beltSpeed: number;
  gravity: number;
  /**
   * Half the visible width (world units). Pieces knocked this far past the
   * edge of the screen are removed, since nobody will see them again.
   */
  halfWidth?: number;
  /** The longest step of the physics (seconds): longer on a slow device, which has fewer frames and more steps in each */
  substep?: number;
}

export interface DebrisImpact {
  x: number;
  y: number;
  /** Size of the hit in units/s of velocity change, for choosing spark count */
  strength: number;
  color: string;
}

export interface DebrisStepResult {
  impacts: DebrisImpact[];
  /** Pieces that finished falling into the pit this step (for ember effects) */
  sunk: DebrisPiece[];
}

const RESTITUTION = 0.38;
/** Below this landing speed pieces stop bouncing (prevents endless micro-jitter) */
const BOUNCE_THRESHOLD = 90;
const FRICTION = 0.55;
const AIR_DRAG = 0.35;
/** Gravity for debris (units/s^2). The game passes this to stepDebris too. */
export const DEBRIS_GRAVITY = 1500;
const SPIN_DRAG = 0.6;
const SUBSTEP = 1 / 240;
const PIT_DEPTH = 260;
const HEAT_COOL_RATE = 1.6;
/** Seconds a piece may lie still before it starts fading */
const REST_BEFORE_FADE = 0.45;
/** Alpha lost per second while fading (about 0.5 s to vanish) */
const FADE_RATE = 2;
/**
 * How far past the screen edge a piece may fly before it's removed. Pieces
 * that land within this margin ride the conveyor back into view and on into
 * the pit, which is what makes the belts look busy.
 */
const OFFSCREEN_MARGIN = 420;
/** How much longer than its normal life a piece may live while riding a belt to the pit */
const RIDING_LIFE_FACTOR = 2.5;
/** Fastest sideways launch speed for a shattered piece (world units/s) */
const MAX_LAUNCH_VX = 600;
const OFFSCREEN_HEIGHT = 1400;

/** Contact points in the piece's own (unrotated) coordinates. */
function localContacts(p: DebrisPiece): Array<{ x: number; y: number }> {
  if (p.shape === 'segment') {
    return [
      { x: -p.halfLength, y: 0 },
      { x: p.halfLength, y: 0 },
    ];
  }
  if (p.shape === 'shard') {
    const s = p.halfLength;
    return [
      { x: -s, y: -s * 0.5 },
      { x: s, y: 0 },
      { x: -s * 0.5, y: s },
    ];
  }
  return [{ x: 0, y: 0 }];
}

/** Mass and rotational inertia for a shape, so heavy/long pieces react realistically. */
export function massProperties(shape: DebrisShape, halfLength: number, radius: number) {
  if (shape === 'circle') {
    const mass = Math.PI * radius * radius * 0.02;
    return { mass, inertia: 0.5 * mass * radius * radius };
  }
  if (shape === 'segment') {
    const length = halfLength * 2;
    const mass = length * radius * 2 * 0.02 + 0.05;
    // Thin rod about its centre: m * L^2 / 12 (plus a little for thickness)
    return { mass, inertia: (mass * (length * length + 4 * radius * radius)) / 12 };
  }
  const mass = halfLength * halfLength * 0.02 + 0.05;
  return { mass, inertia: (mass * halfLength * halfLength) / 3 };
}

function beltVelocityAt(x: number, world: DebrisWorld): number {
  if (x < -world.pitHalfWidth) return world.beltSpeed; // left belt runs right
  if (x > world.pitHalfWidth) return -world.beltSpeed; // right belt runs left
  return 0;
}

/** Applies an impulse (jx, jy) at offset (rx, ry) from the piece's centre. */
function applyImpulse(p: DebrisPiece, rx: number, ry: number, jx: number, jy: number) {
  p.vx += jx / p.mass;
  p.vy += jy / p.mass;
  p.vAngle += (rx * jy - ry * jx) / p.inertia;
}

/** Resolve floor contact for one piece. Returns the largest impact speed this step. */
function collideWithFloor(p: DebrisPiece, world: DebrisWorld): number {
  const cos = Math.cos(p.angle);
  const sin = Math.sin(p.angle);
  let deepest = 0;
  let maxImpact = 0;

  for (const c of localContacts(p)) {
    const rx = c.x * cos - c.y * sin;
    const ry = c.x * sin + c.y * cos;
    const px = p.x + rx;
    const py = p.y + ry + p.radius;

    // No floor over the pit: the piece just drops in. (A whole body is longer than the pit is wide: it would swing
    // upright there, as if it stood up again. It is gone before it gets in: see fadeAtPit.)
    if (Math.abs(px) < world.pitHalfWidth && !p.body) continue;

    const penetration = py - world.floorY;
    if (penetration <= 0) continue;
    deepest = Math.max(deepest, penetration);

    // Velocity of the contact point = centre velocity + spin contribution.
    const vpy = p.vy + p.vAngle * rx;
    if (vpy <= 0) continue; // already moving away from the floor

    // Normal impulse (floor pushes up = negative y). r x n for n = (0, -1) is -rx.
    const bounce = vpy > BOUNCE_THRESHOLD ? RESTITUTION : 0;
    const rxn = -rx;
    const jn = ((1 + bounce) * vpy) / (1 / p.mass + (rxn * rxn) / p.inertia);
    applyImpulse(p, rx, ry, 0, -jn);
    maxImpact = Math.max(maxImpact, vpy);

    // Friction impulse: opposes sliding relative to the belt surface, capped by
    // Coulomb's law (can't exceed friction coefficient x normal impulse).
    // It acts where the piece's surface touches the floor (one radius below the
    // centre line), which is what makes balls roll instead of skid.
    const ryc = ry + p.radius;
    const vpx = p.vx - p.vAngle * ryc;
    const slide = vpx - beltVelocityAt(px, world);
    const rxt = -ryc; // r x t for t = (1, 0)
    let jt = -slide / (1 / p.mass + (rxt * rxt) / p.inertia);
    const maxFriction = FRICTION * jn;
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    applyImpulse(p, rx, ryc, jt, 0);
  }

  // Push the piece back out of the floor so it never sinks in.
  if (deepest > 0) p.y -= deepest;
  return maxImpact;
}

/**
 * Keep at most `max` pieces, choosing which ones to drop so the screen loses
 * the least: first pieces that are already fading out, then pieces off the
 * side of the screen, and only then the oldest of the rest. This keeps the
 * pieces riding the belts into the pit (the fun part to watch) alive as long
 * as possible. Mutates the array in place and keeps the original order.
 */
export function trimDebris(pieces: DebrisPiece[], max: number, halfWidth: number): void {
  let excess = pieces.length - max;
  if (excess <= 0) return;
  const drop = new Set<DebrisPiece>();
  const takeWhere = (test: (p: DebrisPiece) => boolean) => {
    // Array order is oldest first, so this drops the oldest matching pieces.
    for (const p of pieces) {
      if (excess <= 0) return;
      if (!drop.has(p) && test(p)) {
        drop.add(p);
        excess--;
      }
    }
  };
  takeWhere((p) => p.alpha < 1);
  takeWhere((p) => Math.abs(p.x) > halfWidth);
  takeWhere(() => true);
  let w = 0;
  for (const p of pieces) if (!drop.has(p)) pieces[w++] = p;
  pieces.length = w;
}

/** A knocked-over body starts to fade this far from the pit (world units), at most this fast (alpha per second) */
const BODY_FADE_LENGTH = 70;
const BODY_FADE_RATE = 5;

/** A body riding a belt fades as its front end nears the pit. */
function fadeAtPit(p: DebrisPiece, world: DebrisWorld, dt: number) {
  const low = p.y + p.radius + Math.abs(Math.sin(p.angle)) * p.halfLength;
  if (world.pitHalfWidth <= 0 || low < world.floorY - 4) return;
  const gap = Math.abs(p.x) - Math.abs(Math.cos(p.angle)) * p.halfLength - p.radius - world.pitHalfWidth;
  const left = Math.max(0, Math.min(1, gap / BODY_FADE_LENGTH));
  if (left < p.alpha) p.alpha = Math.max(left, p.alpha - BODY_FADE_RATE * dt);
}

/**
 * Advance all pieces by `dt` seconds. Mutates the pieces, removes finished ones
 * from the array in place, and reports impacts (for sparks) and pieces that
 * sank into the pit (for embers).
 */
export function stepDebris(pieces: DebrisPiece[], world: DebrisWorld, dt: number): DebrisStepResult {
  const impacts: DebrisImpact[] = [];
  const sunk: DebrisPiece[] = [];
  const steps = Math.max(1, Math.ceil(dt / (world.substep ?? SUBSTEP)));
  const h = dt / steps;

  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i];
    if (p.role === 'smoke') {
      drift(p, dt);
      if (p.alpha <= 0) pieces.splice(i, 1);
      continue;
    }
    let strongestImpact = 0;

    for (let s = 0; s < steps; s++) {
      p.vy += world.gravity * h;
      const drag = Math.max(0, 1 - AIR_DRAG * h);
      p.vx *= drag;
      p.vy *= drag;
      p.vAngle *= Math.max(0, 1 - SPIN_DRAG * h);

      p.x += p.vx * h;
      p.y += p.vy * h;
      p.angle += p.vAngle * h;

      if (!p.inPit) {
        strongestImpact = Math.max(strongestImpact, collideWithFloor(p, world));
        if (!p.body && Math.abs(p.x) < world.pitHalfWidth && p.y - p.radius > world.floorY) {
          p.inPit = true;
        }
      }
    }

    if (strongestImpact > 160) {
      impacts.push({ x: p.x, y: world.floorY, strength: strongestImpact, color: p.color });
    }

    p.life += dt;
    p.heat = Math.max(0, p.heat - HEAT_COOL_RATE * dt);
    if (p.body) {
      fadeAtPit(p, world, dt);
      if (p.alpha <= 0) {
        pieces.splice(i, 1);
        continue;
      }
    }

    if (p.inPit) {
      // Keep falling into the dark; fade as it goes.
      p.alpha -= 1.6 * dt;
      // Pit walls: stop pieces flying back out sideways.
      const limit = world.pitHalfWidth - p.radius;
      if (Math.abs(p.x) > limit) {
        p.x = Math.sign(p.x) * limit;
        p.vx *= -0.3;
      }
      if (p.y > world.floorY + PIT_DEPTH || p.alpha <= 0) {
        sunk.push(p);
        pieces.splice(i, 1);
      }
      continue;
    }

    // Gone off the side of the screen (or way above it): drop it.
    if (world.halfWidth !== undefined && (Math.abs(p.x) > world.halfWidth + OFFSCREEN_MARGIN || p.y < -OFFSCREEN_HEIGHT)) {
      pieces.splice(i, 1);
      continue;
    }

    // Pieces that have landed and are moving with a conveyor belt ride it all
    // the way to the pit. Only pieces lying still with no belt under them
    // fade quickly, so finished debris never just piles up.
    const belt = beltVelocityAt(p.x, world);
    const onFloor = p.y + p.radius >= world.floorY - 2 && Math.abs(p.vy) < 30;
    const settled = onFloor && Math.abs(p.vx - belt) < 30;
    const riding = settled && Math.abs(belt) > 1;
    if (riding) p.rodeBelt = true;
    p.restTime = settled && !riding ? (p.restTime ?? 0) + dt : 0;

    // Pieces that rode a belt keep extra time to reach the pit and tip in
    // (with a safety limit), so they never fade out right at the edge.
    const lifeLimit = p.rodeBelt ? p.maxLife * RIDING_LIFE_FACTOR : p.maxLife;
    if (p.life > lifeLimit || p.restTime > REST_BEFORE_FADE) {
      p.alpha -= FADE_RATE * dt;
      if (p.alpha <= 0) pieces.splice(i, 1);
    }
  }

  return { impacts, sunk };
}

// ---------------------------------------------------------------------------
// Shattering an enemy
// ---------------------------------------------------------------------------

export interface ShatterOptions {
  /** Enemy position (world x) at the moment it was hit */
  x: number;
  /** The enemy's body pose at the moment it was hit (facing right, see enemyMotion.ts) */
  pose: EnemyPose;
  /** +1 if the enemy faces right (it's on the left lane), -1 otherwise */
  facing: number;
  scale: number;
  /** Limb thickness multiplier for this enemy type (see enemyStyles.ts) */
  limbScale?: number;
  color: string;
  accent: string;
  /** The name of this enemy's drawn pieces, if it has any (see ENEMY_ART) */
  art?: string;
  /** Does this enemy carry a long blade? Adds a spinning weapon piece. */
  hasBlade: boolean;
  /** Overall blow strength: ~1 for OK, up to ~2.5 for PERFECT at high combo */
  power: number;
  /** Extra armour shards to add for big combos */
  extraShards: number;
  maxLife?: number;
  /** Random source in [0, 1). Injected so tests are repeatable. */
  random?: () => number;
}

/**
 * Break an enemy into rigid pieces placed exactly where its body parts were,
 * then hit them all with one blow coming from the player. Pieces near the point
 * of impact fly fastest; long limbs hit off-centre start spinning.
 */
export function shatterEnemy(opts: ShatterOptions, nextId: () => number): DebrisPiece[] {
  if (opts.art && FALLS_WHOLE.has(opts.art)) return knockOver(opts, opts.art, nextId);
  if (opts.art && VANISHES.has(opts.art)) return vanish(opts, nextId);
  const rnd = opts.random ?? Math.random;
  // Convert the pose into world space: mirror for facing, scale around the feet.
  const toWorld = (pt: Point): Point => ({ x: pt.x * opts.facing * opts.scale, y: 68 - (68 - pt.y) * opts.scale });
  const p = opts.pose;
  const sk = {
    head: toWorld(p.head),
    chest: toWorld(p.chest),
    pelvis: toWorld(p.pelvis),
    frontShoulder: toWorld(p.frontShoulder),
    frontElbow: toWorld(p.frontElbow),
    frontHand: toWorld(p.frontHand),
    backShoulder: toWorld(p.backShoulder),
    backElbow: toWorld(p.backElbow),
    backHand: toWorld(p.backHand),
    frontKnee: toWorld(p.frontKnee),
    frontFoot: toWorld(p.frontFoot),
    backKnee: toWorld(p.backKnee),
    backFoot: toWorld(p.backFoot),
  };
  const pieces: DebrisPiece[] = [];
  const maxLife = opts.maxLife ?? 3;

  const make = (
    shape: DebrisShape,
    role: DebrisRole,
    cx: number,
    cy: number,
    angle: number,
    halfLength: number,
    radius: number,
    color: string
  ) => {
    const { mass, inertia } = massProperties(shape, halfLength, radius);
    const piece: DebrisPiece = {
      id: nextId(),
      shape,
      role,
      x: opts.x + cx,
      y: cy,
      vx: 0,
      vy: 0,
      angle,
      vAngle: 0,
      halfLength,
      radius,
      mass,
      inertia,
      color,
      accent: opts.accent,
      heat: 1,
      life: 0,
      maxLife: maxLife + rnd(),
      alpha: 1,
      inPit: false,
    };
    pieces.push(piece);
    return piece;
  };

  const bone = (a: Point, b: Point, role: DebrisRole, thickness: number, color = opts.color) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return make('segment', role, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(dy, dx), Math.hypot(dx, dy) / 2, thickness, color);
  };

  const sc = opts.scale;
  // Pieces are as thick as the limbs drawn on screen (radius = half the width).
  const thick = sc * (opts.limbScale ?? 1) * 0.5;
  // The enemy's own drawn piece for each bone, when it has them
  const draw = (piece: DebrisPiece, part: DebrisArt['part']) => {
    if (opts.art) piece.art = { who: opts.art, part, scale: sc, flip: opts.facing < 0 ? -1 : 1 };
    return piece;
  };
  // Its wings or its tail, behind the rest: they point back as they do in the air (see drawBehind in enemySprites.ts)
  const behind = (part: 'wing' | 'tail', from: Point, angle: number, mirrored: boolean) => {
    const parts = opts.art ? HERO_PARTS[opts.art] : undefined;
    const picture = parts?.[part];
    if (!parts || !picture) return;
    const px = (q: { a: readonly number[]; b: readonly number[] }) => Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1]);
    // (at the size it has next to the chest)
    const len = (Math.hypot(sk.chest.x - sk.pelvis.x, sk.chest.y - sk.pelvis.y) * px(picture)) / px(parts.torso);
    const piece = draw(bone(from, { x: from.x + Math.cos(angle) * len * opts.facing, y: from.y + Math.sin(angle) * len }, 'limb', LIMB_WIDTH.thigh * thick), part);
    if (mirrored) piece.art!.flip = piece.art!.flip === 1 ? -1 : 1;
  };
  behind('wing', sk.chest, p.facingCamera ? -0.55 : Math.PI + 1.05, !p.facingCamera);
  behind('wing', sk.chest, Math.PI + (p.facingCamera ? 0.55 : 0.5), true);
  behind('tail', sk.pelvis, Math.PI + 0.4, true);
  const front = p.facingCamera && (!opts.art || !!HERO_PARTS[opts.art]?.topTorso);
  const headPiece = draw(make('circle', 'head', sk.head.x, sk.head.y, 0, 0, 9 * sc, opts.color), front ? 'topHead' : 'head');
  // (a drawn head points up from its neck: its bone runs from the chest to the head)
  if (opts.art) headPiece.angle = Math.atan2(sk.head.y - sk.chest.y, sk.head.x - sk.chest.x);
  // (a drawn chest's bone runs up from the pelvis)
  if (opts.art) draw(bone(sk.pelvis, sk.chest, 'torso', TORSO_WIDTH * thick), front ? 'topTorso' : 'torso');
  else bone(sk.chest, sk.pelvis, 'torso', TORSO_WIDTH * thick);
  const frontUpperArm = draw(bone(sk.frontShoulder, sk.frontElbow, 'limb', LIMB_WIDTH.upperArm * thick), 'nearUpperArm');
  const frontForearm = draw(bone(sk.frontElbow, sk.frontHand, 'limb', LIMB_WIDTH.forearm * thick), 'nearForearm');
  draw(bone(sk.backShoulder, sk.backElbow, 'limb', LIMB_WIDTH.upperArm * thick), 'nearUpperArm');
  const backForearm = draw(bone(sk.backElbow, sk.backHand, 'limb', LIMB_WIDTH.forearm * thick), 'nearForearm');
  draw(bone(sk.pelvis, sk.frontKnee, 'limb', LIMB_WIDTH.thigh * thick), 'nearThigh');
  draw(bone(sk.frontKnee, sk.frontFoot, 'limb', LIMB_WIDTH.shin * thick), 'nearShin');
  draw(bone(sk.pelvis, sk.backKnee, 'limb', LIMB_WIDTH.thigh * thick), 'nearThigh');
  draw(bone(sk.backKnee, sk.backFoot, 'limb', LIMB_WIDTH.shin * thick), 'nearShin');

  let weapon: DebrisPiece | undefined;
  // (a drawn enemy's blade is part of its forearm)
  if (opts.hasBlade && !opts.art) {
    // Blade continues on from the forearm.
    const fx = sk.frontHand.x - sk.frontElbow.x;
    const fy = sk.frontHand.y - sk.frontElbow.y;
    const len = Math.hypot(fx, fy) || 1;
    const tip = { x: sk.frontHand.x + (fx / len) * 40 * sc, y: sk.frontHand.y + (fy / len) * 40 * sc };
    weapon = bone(sk.frontHand, tip, 'weapon', 1.6 * sc, opts.accent);
  }

  const shardCount = 3 + opts.extraShards;
  const shards: DebrisPiece[] = [];
  for (let i = 0; i < shardCount; i++) {
    const t = rnd();
    const shard = make(
      'shard',
      'shard',
      sk.chest.x + (rnd() - 0.5) * 18 * sc,
      sk.chest.y + t * (sk.pelvis.y - sk.chest.y) + (rnd() - 0.5) * 20 * sc,
      rnd() * Math.PI * 2,
      (4 + rnd() * 5) * sc,
      1,
      i % 2 ? opts.accent : opts.color
    );
    shards.push(shard);
  }
  // (its own loose items: a pirate's gold coins)
  for (const [item, where, count] of LOOSE_ITEMS[opts.art ?? ''] ?? []) {
    const { half, radius, colours } = ITEM_LOOKS[item];
    for (let i = 0; i < count; i++) make(half ? 'segment' : 'circle', item, sk[where].x + (rnd() - 0.5) * 18 * sc, sk[where].y + rnd() * 22 * sc, 0, half * sc, radius * sc, colours[i % colours.length]);
  }

  // The blow lands on the enemy's chest, from the player's side, pushing the
  // enemy back (away from the centre) and up.
  const away = -opts.facing;
  const impact = { x: opts.x + sk.chest.x - away * 6 * sc, y: sk.chest.y };
  for (const p of pieces) {
    const dx = p.x - impact.x;
    const dy = p.y - impact.y;
    const dist = Math.max(8, Math.hypot(dx, dy));
    // Closer to the impact = harder hit (but never zero).
    const falloff = 0.55 + 0.45 * Math.min(1, 30 / dist);
    const blow = (300 + rnd() * 190) * opts.power * falloff;

    // Main direction: away from player and upward, plus a little radial burst.
    const jxDir = away * 0.85 + (dx / dist) * 0.35;
    const jyDir = -0.5 + (dy / dist) * 0.3 - rnd() * 0.2;
    const len = Math.hypot(jxDir, jyDir);
    const jx = (jxDir / len) * blow * p.mass;
    const jy = (jyDir / len) * blow * p.mass;

    // Apply it at the point of the piece nearest the impact, so pieces struck
    // off-centre pick up spin (long limbs cartwheel, heads barely rotate).
    const along = p.shape === 'segment' ? Math.max(-p.halfLength, Math.min(p.halfLength, -(dx * Math.cos(p.angle) + dy * Math.sin(p.angle)))) : 0;
    const rx = along * Math.cos(p.angle);
    const ry = along * Math.sin(p.angle);
    applyImpulse(p, rx, ry, jx, jy);
    p.vAngle += (rnd() - 0.5) * 6;

    // Cap the sideways speed so even huge combo blasts land on the belts
    // (just off-screen at worst) and ride back to the pit, instead of flying
    // away for good. Capped pieces spin faster, so big hits still look wild.
    if (Math.abs(p.vx) > MAX_LAUNCH_VX) {
      const excess = Math.abs(p.vx) - MAX_LAUNCH_VX;
      p.vx = Math.sign(p.vx) * MAX_LAUNCH_VX;
      p.vAngle *= 1 + Math.min(1, excess / MAX_LAUNCH_VX);
    }
  }

  for (const p of pieces) if (p.role in ITEM_LOOKS) throwLoose(p, away, opts.power, rnd);

  // Special flights. These reuse pieces the blast already made, so they add
  // nothing to draw or simulate: the explosion just looks wilder.
  //  - The head pops STRAIGHT UP, spinning, then drops back onto the belt.
  //  - The weapon (or a forearm) and a shard sail back OVER the player's head
  //    and land on the belt behind them. Bigger hits send more pieces over.
  const head = pieces.find((q) => q.role === 'head');
  if (head) launchStraightUp(head, opts.power, rnd);
  const over: DebrisPiece[] = [weapon ?? backForearm, shards[0]];
  if (opts.power > 1.6) over.push(frontForearm);
  if (opts.power > 2.2) over.push(frontUpperArm);
  for (const q of over) if (q) launchOverPlayer(q, rnd);

  return pieces;
}

/** What comes off each enemy: from the head or from the chest, and how many. The first one flies over the player's head. */
const LOOSE_ITEMS: Record<string, [item: LooseItem, from: 'head' | 'chest', count: number][]> = {
  granny: [['curler', 'head', 3], ['pearl', 'chest', 6]],
  bobble: [['wool', 'chest', 4]],
  biker: [['biscuit', 'chest', 6]],
  grandad: [['teeth', 'head', 1], ['pearl', 'chest', 5]],
  angler: [['fish', 'chest', 4]],
  hippy: [['flower', 'head', 7]],
  jogger: [['sweet', 'chest', 7]],
  swimmer: [['duck', 'chest', 3]],
  tennis: [['ball', 'chest', 4]],
  // (the skeleton pirates, who also break into their bones)
  ...Object.fromEntries(enemySetArt('pirates').map((who) => [who, [['coin', 'chest', 5]]])),
};
/** Each item's half length (0: round) and radius, and its colours, which take turns */
const ITEM_LOOKS: Record<LooseItem, { half: number; radius: number; colours: string[] }> = {
  curler: { half: 3.6, radius: 2.8, colours: ['#f06ab4'] },
  pearl: { half: 0, radius: 2.1, colours: ['#ffecdc'] },
  teeth: { half: 3.6, radius: 3.4, colours: ['#f06ab4'] },
  sweet: { half: 2.6, radius: 2.4, colours: ['#ff4f7a', '#ffd02e', '#5cf08a', '#c07bff'] },
  wool: { half: 0, radius: 4.6, colours: ['#ff5f86', '#f0e2bc', '#5cd6e6'] },
  biscuit: { half: 0, radius: 3.6, colours: ['#d99a52'] },
  fish: { half: 4.6, radius: 3, colours: ['#7fd4ea', '#ffb14a'] },
  flower: { half: 0, radius: 3.8, colours: ['#ffffff', '#ff8ad8', '#ffd84a'] },
  duck: { half: 2.4, radius: 3.6, colours: ['#ffd52e'] },
  ball: { half: 0, radius: 3.4, colours: ['#d8f23c'] },
  coin: { half: 0, radius: 2.9, colours: ['#ffcf30'] },
  star: { half: 0, radius: 6, colours: ['#d3dee8'] },
  log: { half: 21, radius: 8.5, colours: ['#a5683a'] },
  smoke: { half: 0, radius: 11, colours: ['#f2f4fc'] },
};

/** The colours of what comes off this enemy (their sparks have them too) */
export function looseColours(who: string): string[] {
  const items: LooseItem[] = VANISHES.has(who) ? ['star', 'log'] : (LOOSE_ITEMS[who] ?? []).map(([item]) => item);
  return items.flatMap((item) => ITEM_LOOKS[item].colours);
}

/** Seconds a knocked-over enemy takes to go limp */
export const LIMP_TIME = 0.3;

/** The joints of a pose, each one changed by `f` */
function mapJoints(pose: EnemyPose, f: (p: Point, joint: keyof EnemyPose) => Point): EnemyPose {
  return Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, typeof v === 'object' ? f(v as Point, k as keyof EnemyPose) : v])) as unknown as EnemyPose;
}

/** Out cold: stretched out along the body, arms thrown up past the head. `x`: where the body's line is. */
function limpPose(pose: EnemyPose, x: number): EnemyPose {
  const at = (dx: number, dy: number): Point => ({ x: x + dx, y: FLOOR + dy });
  const wide = pose.facingCamera;
  return {
    ...pose,
    upsideDown: false,
    stomp: 0,
    pelvis: at(0, -62),
    chest: at(0, -92),
    head: at(wide ? 0 : -3, -108),
    frontShoulder: at(wide ? 8 : 2, -92),
    backShoulder: at(wide ? -8 : -2, -92),
    frontElbow: at(wide ? 19 : 17, -110),
    frontHand: at(wide ? 17 : 24, -130),
    backElbow: at(wide ? -19 : 12, -112),
    backHand: at(wide ? -17 : 14, -133),
    frontKnee: at(wide ? 9 : 10, -32),
    frontFoot: at(wide ? 12 : 7, 0),
    backKnee: at(wide ? -9 : 1, -31),
    backFoot: at(wide ? -12 : 0, 0),
  };
}

/** The pose of a knocked-over enemy this long after the hit */
export function knockedOverPose(body: DebrisBody, life: number): EnemyPose {
  const t = Math.min(1, life / LIMP_TIME);
  const ease = t * (2 - t);
  return mapJoints(body.from, (p, joint) => {
    const to = body.limp[joint] as Point;
    return { x: p.x + (to.x - p.x) * ease, y: p.y + (to.y - p.y) * ease };
  });
}

/**
 * Knock an enemy over in one piece: it is thrown back off its feet and lands flat on its back. Only a few
 * loose items (LOOSE_ITEMS) and sparks come off. The harder the hit, the further it flies and the more comes off.
 */
function knockOver(opts: ShatterOptions, who: string, nextId: () => number): DebrisPiece[] {
  const rnd = opts.random ?? Math.random;
  const sc = opts.scale;
  const away = -opts.facing;
  const maxLife = opts.maxLife ?? 3;
  // (a handstand: the same body the right way up, turned over)
  const over = opts.pose.upsideDown === true;
  const from = over ? { ...mapJoints(opts.pose, (p) => ({ x: p.x, y: -p.y })), upsideDown: false } : opts.pose;
  const flip = (opts.facing < 0 ? -1 : 1) * (over ? -1 : 1) as 1 | -1;
  const top = Math.min(from.head.y - 14, from.pelvis.y - 40);
  const bottom = Math.max(from.frontFoot.y, from.backFoot.y);
  const middle = { x: from.pelvis.x, y: (top + bottom) / 2 };
  const radius = 18 * sc;
  const halfLength = Math.max(20 * sc, ((bottom - top) / 2) * sc - radius);

  const make = (shape: DebrisShape, role: DebrisRole, x: number, y: number, angle: number, half: number, r: number, color: string): DebrisPiece => ({
    id: nextId(),
    shape,
    role,
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    vAngle: 0,
    halfLength: half,
    radius: r,
    ...massProperties(shape, half, r),
    color,
    accent: opts.accent,
    heat: 1,
    life: 0,
    maxLife: maxLife + rnd(),
    alpha: 1,
    inPit: false,
  });
  const world = (p: Point): Point => ({ x: opts.x + p.x * (over ? -1 : 1) * flip * sc, y: FLOOR - (FLOOR - p.y * (over ? -1 : 1)) * sc });

  const centre = world(middle);
  const body = make('segment', 'body', centre.x, centre.y, over ? Math.PI / 2 : -Math.PI / 2, halfLength, radius, opts.color);
  body.body = { who, from, limp: limpPose(from, middle.x), middle, scale: sc, flip };
  // (the bigger, the heavier: a boss lands in view)
  body.vx = (away * Math.min(480, (250 + rnd() * 110) * opts.power)) / (sc * sc * sc);
  body.vy = -(420 + rnd() * 110) * Math.min(1.4, 0.8 + 0.2 * opts.power);
  // It turns just far enough to land flat on its back: a quarter turn, or a somersault as well after a hard hit
  const drop = Math.max(0, FLOOR - radius - body.y);
  const air = (-body.vy + Math.sqrt(body.vy * body.vy + 2 * DEBRIS_GRAVITY * drop)) / DEBRIS_GRAVITY;
  const turn = Math.PI / 2 + (opts.power > 1.6 ? Math.PI * 2 : 0);
  body.vAngle = (away * turn * SPIN_DRAG) / (1 - Math.exp(-SPIN_DRAG * air));

  const at = { head: world(from.head), chest: world(from.chest) };
  const chest = at.chest;
  const bits: DebrisPiece[] = [];
  for (const [item, where, count] of LOOSE_ITEMS[who] ?? []) {
    for (let i = 0; i < count; i++) {
      const x = at[where].x + (rnd() - 0.5) * 16 * sc;
      const y = at[where].y + (rnd() - 0.5) * 10 * sc;
      const { half, radius: r, colours } = ITEM_LOOKS[item];
      bits.push(make(half ? 'segment' : 'circle', item, x, y, rnd() * Math.PI, half * sc, r * sc, colours[i % colours.length]));
    }
  }
  for (let i = 0; i < 3 + opts.extraShards; i++) bits.push(make('shard', 'shard', chest.x + (rnd() - 0.5) * 18 * sc, chest.y + rnd() * 28 * sc, rnd() * Math.PI * 2, (4 + rnd() * 5) * sc, 1, i % 2 ? opts.accent : opts.color));
  for (const p of bits) throwLoose(p, away, opts.power, rnd);
  // (the first one goes back over the player's head, as a broken enemy's arm does)
  launchOverPlayer(bits[0], rnd);
  return [body, ...bits];
}

/** How many puffs of smoke a ninja leaves, and how long they last (seconds) */
const PUFFS = 8;
const SMOKE_TIME = 0.42;

/** A puff of smoke slows down, swells and shrinks away to nothing (`halfLength`: its size at the start). Nothing stops it. */
function drift(p: DebrisPiece, dt: number) {
  const slow = Math.exp(-6 * dt);
  p.vx *= slow;
  p.vy *= slow;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.life += dt;
  const t = p.life / p.maxLife;
  p.radius = p.halfLength * Math.max(0, 1 + 1.2 * t - 2.2 * t * t * t);
  if (t >= 1) p.alpha = 0;
}

/**
 * Hit a ninja, and there is only a puff of smoke where he stood. A log with his colour round it flies off in his place,
 * and a few throwing stars.
 */
function vanish(opts: ShatterOptions, nextId: () => number): DebrisPiece[] {
  const rnd = opts.random ?? Math.random;
  const sc = opts.scale;
  const away = -opts.facing;
  // (a handstand's chest is low: the middle of the body is the same either way up)
  const middle = { x: opts.x + opts.pose.pelvis.x * opts.facing * sc, y: FLOOR - (FLOOR - (opts.pose.pelvis.y + opts.pose.chest.y) / 2) * sc };
  const make = (role: LooseItem | 'shard', x: number, y: number, angle: number, half: number, radius: number, color: string, maxLife = (opts.maxLife ?? 3) + rnd()): DebrisPiece => {
    const shape = role === 'shard' ? 'shard' : half ? 'segment' : 'circle';
    return { id: nextId(), shape, role, x, y, vx: 0, vy: 0, angle, vAngle: 0, halfLength: half, radius, ...massProperties(shape, half, radius), color, accent: opts.accent, heat: 1, life: 0, maxLife, alpha: 1, inPit: false };
  };
  const item = (role: LooseItem, x: number, y: number, angle: number) => {
    const { half, radius, colours } = ITEM_LOOKS[role];
    return make(role, x, y, angle, half * sc, radius * sc, colours[0]);
  };

  const log = item('log', middle.x, middle.y, -Math.PI / 2);
  // (the cloth tied round it is his colour, which shows the sound he was)
  log.accent = opts.color;
  // (the bigger, the heavier, as in knockOver)
  log.vx = (away * Math.min(480, (250 + rnd() * 110) * opts.power)) / (sc * sc * sc);
  log.vy = -(420 + rnd() * 110) * Math.min(1.4, 0.8 + 0.2 * opts.power);
  log.vAngle = away * (7 + rnd() * 5) * Math.min(2, opts.power);

  const bits: DebrisPiece[] = [];
  for (let i = 0; i < 4; i++) bits.push(item('star', middle.x + (rnd() - 0.5) * 16 * sc, middle.y - rnd() * 24 * sc, rnd() * Math.PI));
  for (let i = 0; i < 3 + opts.extraShards; i++) bits.push(make('shard', middle.x + (rnd() - 0.5) * 18 * sc, middle.y + (rnd() - 0.5) * 28 * sc, rnd() * Math.PI * 2, (4 + rnd() * 5) * sc, 1, i % 2 ? opts.accent : opts.color));
  for (const p of bits) throwLoose(p, away, opts.power, rnd);
  launchOverPlayer(bits[0], rnd);

  // The smoke is drawn over the rest: it opens all round him, and the log comes out of it
  const smoke = Array.from({ length: PUFFS }, (_, i) => {
    // (the last one is the biggest, in the middle)
    const out = i < PUFFS - 1 ? 1 : 0;
    const a = (i / (PUFFS - 1)) * Math.PI * 2 + rnd() * 0.5;
    const puff = item('smoke', middle.x + out * Math.cos(a) * 9 * sc, middle.y + out * Math.sin(a) * 22 * sc, 0);
    puff.radius *= out ? 0.8 + rnd() * 0.4 : 1.7;
    puff.halfLength = puff.radius;
    // (shaded in his colour, like the log's cloth)
    puff.accent = opts.color;
    puff.maxLife = SMOKE_TIME * (0.8 + rnd() * 0.4);
    puff.vx = out * Math.cos(a) * 90 * sc;
    puff.vy = out * Math.sin(a) * 70 * sc - 30;
    return puff;
  });
  return [log, ...bits, ...smoke];
}

export interface BurstOptions {
  /** Where the orb was hit (world units) */
  x: number;
  y: number;
  color: string;
  accent: string;
  /** 1 = an ordinary hit; bigger = harder (timing and combo) */
  power: number;
  count: number;
  random?: () => number;
  maxLife?: number;
}

/**
 * A boss fist smashed back: it bursts into white-hot shards that fly away from
 * the player (back toward the boss) and up, then land on the belts like any
 * other debris.
 */
export function burstOrb(opts: BurstOptions, nextId: () => number): DebrisPiece[] {
  const rnd = opts.random ?? Math.random;
  const away = opts.x < 0 ? -1 : 1;
  const pieces: DebrisPiece[] = [];
  for (let i = 0; i < opts.count; i++) {
    const halfLength = 3 + rnd() * 4;
    const { mass, inertia } = massProperties('shard', halfLength, 1);
    // A fan that opens away from the player, mostly upward
    const a = (rnd() - 0.5) * Math.PI * 0.9;
    const speed = (260 + rnd() * 260) * opts.power;
    const vx = away * Math.cos(a) * speed;
    pieces.push({
      id: nextId(),
      shape: 'shard',
      role: 'shard',
      x: opts.x + (rnd() - 0.5) * 8,
      y: opts.y + (rnd() - 0.5) * 8,
      vx: Math.max(-MAX_LAUNCH_VX, Math.min(MAX_LAUNCH_VX, vx)),
      vy: -Math.abs(Math.sin(a)) * speed - 180 - rnd() * 160,
      angle: rnd() * Math.PI * 2,
      vAngle: (rnd() - 0.5) * 24,
      halfLength,
      radius: 1,
      mass,
      inertia,
      color: i % 2 ? opts.accent : opts.color,
      accent: opts.accent,
      heat: 1,
      life: 0,
      maxLife: (opts.maxLife ?? 2.2) + rnd(),
      alpha: 1,
      inPit: false,
    });
  }
  return pieces;
}

/** Throw a small loose item up and away from the player, each one its own way. */
function throwLoose(p: DebrisPiece, away: number, power: number, rnd: () => number) {
  p.vx = Math.max(-MAX_LAUNCH_VX, Math.min(MAX_LAUNCH_VX, (away * (90 + rnd() * 300) + (rnd() - 0.5) * 160) * power));
  p.vy = -(260 + rnd() * 420) * Math.min(1.4, 0.8 + 0.2 * power);
  p.vAngle = (rnd() - 0.5) * 30;
}

/** Fire a piece almost straight up, spinning hard. */
export function launchStraightUp(p: DebrisPiece, power: number, rnd: () => number) {
  const strength = Math.min(1.25, 0.85 + 0.15 * power);
  p.vy = -(780 + rnd() * 160) * strength;
  p.vx = (rnd() - 0.5) * 40;
  p.vAngle = (rnd() < 0.5 ? -1 : 1) * (10 + rnd() * 8);
}

/**
 * Lob a piece in a high arc back over the player (who stands at x = 0) so it
 * lands on the far side, about as far out as it started. Aimed with the real
 * gravity and air drag, so it reliably comes down on the other belt.
 */
export function launchOverPlayer(p: DebrisPiece, rnd: () => number) {
  const vy = -(700 + rnd() * 120);
  const target = -p.x * (0.6 + rnd() * 0.3);
  const drop = Math.max(0, 68 - p.y);
  const time = (-vy + Math.sqrt(vy * vy + 2 * DEBRIS_GRAVITY * drop)) / DEBRIS_GRAVITY;
  // Air drag slows sideways speed by AIR_DRAG per second, so aim a bit harder.
  const vx = ((target - p.x) * AIR_DRAG) / (1 - Math.exp(-AIR_DRAG * time));
  p.vx = Math.max(-MAX_LAUNCH_VX, Math.min(MAX_LAUNCH_VX, vx));
  p.vy = vy;
  p.vAngle = (rnd() < 0.5 ? -1 : 1) * (12 + rnd() * 8);
}
