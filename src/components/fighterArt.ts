import { armsFor } from '../game/openArms';
import { Point2D, SkeletonPose } from '../types/game';
import { FighterTier } from '../game/fighterTier';
import type { HeroId } from '../game/heroes';
import { BRIDE_BLADE_LENGTH, BRIDE_BLADE_REACH, BRIDE_BLADE_TILT, BRIDE_GRIP } from '../game/heroMoves/theBride';
import { HERO_PARTS } from '../game/heroParts';
import { BodyJoints, bodyFill, drawNeonBody, neonHead, neonLimb } from './neonBody';
import { LIMB_WIDTH } from '../game/bodyProportions';
import { trailingScarf } from '../game/motion';
import { drawGemGlow, drawStrikerSpriteScarf, helmetCentre, strikerSpritesReady } from './strikerSprites';
import { drawHeroLooseArm, drawAtHeadPoint, drawHeroSpriteBody, heroDrawnArm, heroDrawnLeg, heroDrawnPose, heroGunMuzzle, heroHeadCentre, heroHeadMiddle, heroPiecePoint, heroSwordHandsReady, heroStanding, heroSpritesReady, heroStillLoading, heroTopHeadReady, heroTopTorsoReady, type HeroSpriteGrip, type HeroSpriteHold } from './heroSprites';
import { drawDragonSpiritSprite, dragonSpiritReady } from './dragonSpirit';
import { graphicsLevel } from './graphicsLevel';
import { drawPictureHere } from './pictures';
import { COAT_LENGTH, COIN_R, CRANE_WING_ROOT, drawProp, drawPropAt, GOURD_LENGTH, GUN_BORE, GUN_RISE, HOOK_CHAIN, MIRROR_BALL_R, POST_FOOT, PROP_PICTURES, propReady } from './propSprites';

/**
 * Draws the player's fighter: the hero's top-level form (god tier), lightning (overdrive),
 * ground aura, scarf, solid neon body, head, visor and chest core.
 *
 * Shared by the game and the results-screen progress bar, so the little guy
 * running along the bar is exactly the same character you play.
 * Coordinates are world units with the feet on y = 68.
 */

export interface FighterDrawOptions {
  tier: FighterTier;
  /** +1 facing right, -1 facing left (only the visor needs it) */
  facing: 1 | -1;
  /** Seconds, for the wing flap */
  time: number;
  /** 0..1 extra chest-core pulse (the bass meter in game) */
  corePulse?: number;
  /** Combo, for the aura size (defaults to the tier's minimum) */
  combo?: number;
  /** Random source for the lightning crackle */
  random?: () => number;
  /** Which hero's outfit to draw (default: the original Neon Striker) */
  hero?: HeroId;
  /** In a song: also stand the hero where their build says (see HERO_BUILDS) */
  inGame?: boolean;
  /** Draw at the skeleton's own size, ignoring the hero's build (the Pose Studio, where the handles sit on the joints) */
  noBuild?: boolean;
}

type Ctx = CanvasRenderingContext2D;

/**
 * Heroes drawn bigger than the skeleton, or stood further back in a song.
 * Saw Face is a huge man; his saw's tip lands in the timing circle from where he stands.
 * `topScale` is the size in the top-level form: the Lion, with his courage
 * at last, grows into a much bigger, muscle-bound king. The Kid is the
 * smallest of them all (his crane spirit too).
 */
export const HERO_BUILDS: Partial<Record<HeroId, { scale: number; standBack: number; topScale?: number }>> = {
  sawFace: { scale: 1.18, standBack: 4 },
  // (their drawn arms are shorter than the pose's: a little bigger, their fists reach the enemy)
  drunkenMaster: { scale: 1.1, standBack: 0 },
  proWrestler: { scale: 1.12, standBack: -6 },
  kid: { scale: 0.85, standBack: 0 },
  lion: { scale: 1, standBack: 0, topScale: 1.28 },
};

/** How chunky the body is drawn: broad shoulders and thick limbs for the Lion in his top-level form. */
export function bodyBulk(hero: HeroId | undefined, ascended: boolean) {
  if (hero === 'lion' && ascended) return { shoulderHalf: 18, waistHalf: 7, limbScale: 1.5 };
  return { shoulderHalf: 12, waistHalf: 6.5, limbScale: 1 };
}

/**
 * Size (and in a song, place) the hero by their build: scaled up from the
 * feet, then moved back away from the enemy. Callers that draw a hero's hit
 * effects themselves apply the same transform, so the slash stays on the weapon.
 */
export function applyHeroBuild(ctx: Ctx, hero: HeroId | undefined, facing: 1 | -1, inGame = false, ascended = false) {
  const build = hero ? HERO_BUILDS[hero] : undefined;
  if (!build) return;
  const scale = ascended && build.topScale ? build.topScale : build.scale;
  if (inGame && build.standBack) ctx.translate(-facing * build.standBack, 0);
  if (scale === 1) return;
  ctx.translate(0, 68);
  ctx.scale(scale, scale);
  ctx.translate(0, -68);
}

export function drawFighter(ctx: Ctx, skeleton: SkeletonPose, opts: FighterDrawOptions) {
  if (heroStillLoading(opts.hero ?? 'striker')) return;
  ctx.save();
  if (!opts.noBuild) applyHeroBuild(ctx, opts.hero, opts.facing, opts.inGame, opts.tier.ascended);
  drawFighterBody(ctx, skeleton, opts);
  ctx.restore();
}

/** 0 below `lo`, 1 above `hi`, and a soft step in between: so a way of holding an arm comes in over a few frames, not in one */
function smooth(lo: number, hi: number, v: number): number {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

/** Where the Stallion's gloves guard, from the middle of his drawn head: both up in front of his chin, like Gemini's stance */
const STALLION_GUARD = { near: { x: 8, y: 13.5 }, far: { x: 17, y: 7 } };
/** The same in his top form, whose jaw is bigger: his gloves stay clear of his face */
const STALLION_TOP_GUARD = { near: { x: 17, y: 20 }, far: { x: 23, y: 8 } };
/**
 * The Stallion's arms while they aren't punching. The poses tuck them in tight, which hid his gloves behind him (the
 * far arm showed only its elbow, like a stump), so a tucked-in glove comes up in front of his chin instead.
 */
function stallionGuard(pose: SkeletonPose, skeleton: SkeletonPose, facing: 1 | -1, top: boolean): SkeletonPose {
  if (skeleton.prop === 'ropeOver' || skeleton.prop === 'ropeUnder') return pose;
  const face = heroHeadCentre('stallion', pose);
  const guard = (side: 'near' | 'far', hand: Point2D) => {
    const arm = heroDrawnArm('stallion', pose, facing, side, top);
    if (!arm || Math.abs(hand.x - skeleton.chest.x) > 22 || hand.y > skeleton.pelvis.y) return undefined;
    const at = (top ? STALLION_TOP_GUARD : STALLION_GUARD)[side];
    return reachTwoBones(arm.shoulder, { x: face.x + facing * at.x, y: face.y + at.y }, arm.upper, arm.fore);
  };
  const near = guard('near', skeleton.leftHand);
  const far = guard('far', skeleton.rightHand);
  return { ...pose, ...(near && { leftElbow: near.elbow, leftHand: near.hand }), ...(far && { rightElbow: far.elbow, rightHand: far.hand }) };
}

/** Every joint you can drag in the Pose Studio, where it is on the drawn fighter (facing right). Undefined until his drawings load. */
export function drawnJoints(pose: SkeletonPose, hero: HeroId, top: boolean) {
  if (!heroSpritesReady(hero)) return undefined;
  const p = posedFor(pose, hero, 1, top);
  const near = { elbow: p.leftElbow, hand: p.leftHand, ...heroDrawnLeg(hero, p, 'near', top) };
  const far = { elbow: p.rightElbow, hand: p.rightHand, ...heroDrawnLeg(hero, p, 'far', top) };
  // (arms held out to both sides have swapped: see openArms.ts)
  const [front, back] = pose.wide === 'right' ? [far, near] : [near, far];
  return {
    head: heroHeadMiddle(hero, p, 1),
    chest: p.chest,
    pelvis: p.pelvis,
    frontElbow: front.elbow,
    frontHand: front.hand,
    backElbow: back.elbow,
    backHand: back.hand,
    frontKnee: near.knee,
    frontFoot: near.foot,
    backKnee: far.knee,
    backFoot: far.foot,
  };
}

/** Bare-handed fighters whose arms turn straight from one drawn pose to the next (see armsTurned) */
const TURNS_ARMS: HeroId[] = ['striker', 'proWrestler', 'discoKing', 'stallion'];

/** Nothing in his hands (the Stallion's side of beef hangs in front of him) */
const emptyHanded = (p: SkeletonPose) => !p.prop || p.prop === 'meat';

/** These hold their weapon their own way in both hands, or along a forearm */
const OWN_ELBOWS: HeroId[] = ['bride', 'sawFace', 'tinMan'];
/** Things held in line with a forearm: turning it would turn them */
const AIMED_PROPS: ReadonlySet<SkeletonPose['prop']> = new Set(['pistol', 'pistols', 'shotgun', 'pencil', 'nunchaku', 'bench', 'chair', 'pole', 'post']);

/**
 * The rule for every arm: an elbow never bends backwards. Where the upper arm hangs down, the hand is in front of the
 * elbow or straight below it, never behind it with the elbow pointing forward.
 *
 * (The drawn shoulders sit further out than the poses' own. An arm that hung right in the pose swung in under them to
 * reach its elbow, and came out bent the wrong way.)
 *
 * The hand stays where it is, and the elbow goes over to the other side of the arm. That is no jump: an arm goes from
 * one bend to the other through straight, where both are the same.
 */
function elbowsBendForward(pose: SkeletonPose, hero: HeroId, facing: 1 | -1, top: boolean): SkeletonPose {
  if (OWN_ELBOWS.includes(hero) || AIMED_PROPS.has(pose.prop) || !heroSpritesReady(hero)) return pose;
  // (lying in the air or upside down there is no hanging down)
  const upright = smooth(13, 20, pose.pelvis.y - pose.chest.y);
  if (!upright) return pose;
  const fix = (side: 'near' | 'far', elbow: Point2D, hand: Point2D) => {
    const arm = heroDrawnArm(hero, pose, facing, side, top);
    if (!arm) return undefined;
    const bend = elbowBend(arm.shoulder, elbow, hand, facing);
    // (not a flexed or a folded arm: there the hand is up)
    const wrong = bend.flex <= 0 ? 0 : upright * smooth(30, 45, bend.upper) * (1 - smooth(150, 165, bend.upper)) * (1 - smooth(205, 225, bend.upper + bend.flex));
    if (!wrong) return undefined;
    const line = weaponAt(hand, arm.shoulder, 1).dir;
    const out = (elbow.x - arm.shoulder.x) * line.y - (elbow.y - arm.shoulder.y) * line.x;
    const over = { x: elbow.x - 2 * out * line.y, y: elbow.y + 2 * out * line.x };
    return turnArm(arm.shoulder, arm.upper, arm.fore, { elbow, hand }, { elbow: over, hand }, wrong, undefined, facing);
  };
  const near = fix('near', pose.leftElbow, pose.leftHand);
  const far = fix('far', pose.rightElbow, pose.rightHand);
  if (!near && !far) return pose;
  return { ...pose, ...(near && { leftElbow: near.elbow, leftHand: near.hand }), ...(far && { rightElbow: far.elbow, rightHand: far.hand }) };
}

/**
 * How an arm is bent, in degrees, for someone who faces right. `upper`: where the upper arm points (0 forward, 90 down,
 * 180 back). `flex`: how far the forearm turns from it (below 0: forward, as an elbow bends; above 0: backwards).
 */
export function elbowBend(shoulder: Point2D, elbow: Point2D, hand: Point2D, facing: 1 | -1) {
  const angle = (a: Point2D, b: Point2D) => (Math.atan2(b.y - a.y, (b.x - a.x) * facing) * 180) / Math.PI;
  const upper = (angle(shoulder, elbow) + 360) % 360;
  return { upper, flex: ((angle(elbow, hand) - upper + 900) % 360) - 180 };
}

/** The pose a hero is drawn in: his own way of holding his arms, his joints where his drawn limbs put them, and no elbow bent backwards. */
export function posedFor(given: SkeletonPose, hero: HeroId | undefined, facing: 1 | -1, top = false): SkeletonPose {
  const pose = posedOwnWay(given, hero, facing, top);
  if (!hero) return pose;
  if (!given.between) return elbowsBendForward(pose, hero, facing, top);
  // On the way from one pose of a move to the next the elbows are put right in those two, and the arms turn from the one
  // to the other: an arm that whips round in between must not jump
  const { a, b } = given.between;
  const puts = (p: SkeletonPose) => {
    const own = posedOwnWay(p, hero, facing, top);
    return elbowsBendForward(own, hero, facing, top) !== own;
  };
  return puts(a) || puts(b) ? armsTurned(hero, pose, armsFor(given, facing > 0 ? 'right' : 'left'), facing, top) : pose;
}

function posedOwnWay(given: SkeletonPose, hero: HeroId | undefined, facing: 1 | -1, top: boolean): SkeletonPose {
  const skeleton = armsFor(given, facing > 0 ? 'right' : 'left');
  if (hero === 'sawFace' && heroSwordHandsReady('sawFace')) return twinArmsOnHandle('sawFace', heroStanding('sawFace', skeleton), facing, { up: -Math.PI, down: Math.PI }, 0, true);
  const drawn = (p: SkeletonPose) => (hero && heroSpritesReady(hero) ? heroDrawnPose(hero, p, facing, top) : p);
  // (their drawn shoulders are wide apart: following the move's own elbow, an arm whipped round as it passed close by)
  if (hero && TURNS_ARMS.includes(hero) && heroSpritesReady(hero) && skeleton.between && emptyHanded(skeleton.between.a) && emptyHanded(skeleton.between.b)) return armsTurned(hero, drawn(skeleton), skeleton, facing, top);
  if (hero === 'ballerina') return drawn(ballerinaArms(skeleton));
  if (hero === 'stallion') return stallionGuard(drawn(skeleton), skeleton, facing, top);
  if (hero === 'bride') return brideSheathing(skeleton, facing) ?? drawn(brideTwoHanded(skeleton, facing));
  if (hero === 'lion' && heroSpritesReady('lion')) {
    // (a paw over his face goes right over his eyes)
    const stood = heroStanding('lion', skeleton);
    const face = heroHeadCentre('lion', stood);
    const eyes = { x: face.x + facing * LION_EYES.x, y: face.y + LION_EYES.y };
    const posed = drawn(skeleton);
    const paw = (side: 'near' | 'far') => {
      const a = heroDrawnArm('lion', stood, facing, side)!;
      const own = side === 'near' ? { elbow: posed.leftElbow, hand: posed.leftHand } : { elbow: posed.rightElbow, hand: posed.rightHand };
      const hides = lionHides(skeleton, side === 'near' ? skeleton.leftHand : skeleton.rightHand);
      return hides > 0 ? turnArm(a.shoulder, a.upper, a.fore, own, reachTwoBones(a.shoulder, eyes, a.upper, a.fore), hides) : undefined;
    };
    const near = paw('near');
    const far = paw('far');
    return { ...posed, ...(near && { leftElbow: near.elbow, leftHand: near.hand }), ...(far && { rightElbow: far.elbow, rightHand: far.hand }) };
  }
  if (hero === 'scarecrow' && skeleton.prop === 'pole') {
    const stood = heroStanding('scarecrow', skeleton);
    return bothHandsOn('scarecrow', stood, facing, (fist, elbow) => weaponAt(fist, elbow, 1).dir, POLE_REAR_FIST) ?? skeleton;
  }
  // (the pole appears in his hands or goes: his arms turn from the one pose to the other)
  if (hero === 'scarecrow' && skeleton.between && (skeleton.between.a.prop === 'pole') !== (skeleton.between.b.prop === 'pole')) return armsTurned(hero, drawn(skeleton), skeleton, facing, top);
  if (hero === 'tinMan') {
    const held = tinAxeHeld(skeleton, facing, top);
    if (!held) return drawn(skeleton);
    // (his rear hand lets go of the axe, or takes it again)
    const { between } = skeleton;
    const lets = between && (tinAxeHeld(between.a, facing, top)?.free ?? 0) > 0.5 !== (tinAxeHeld(between.b, facing, top)?.free ?? 0) > 0.5;
    return lets ? armsTurned(hero, held.pose, skeleton, facing, top, facing > 0 ? 'far' : 'near') : held.pose;
  }
  if (hero === 'babaYaga' && skeleton.prop === 'shotgun') return shotgunHeld(skeleton, facing, top) ?? skeleton;
  if (hero === 'babaYaga' && skeleton.prop === 'pistol') return pistolHeld(skeleton, facing, top)?.pose ?? drawn(skeleton);
  return drawn(skeleton);
}

/**
 * `pose`, with its arms turned straight from how they are drawn in the pose he comes from to how they are drawn in the
 * one he goes to (`skeleton.between`). Both ends stay the same all the way, so nothing can snap across.
 */
function armsTurned(hero: HeroId, pose: SkeletonPose, skeleton: SkeletonPose, facing: 1 | -1, top: boolean, sides: 'both' | 'near' | 'far' = 'both'): SkeletonPose {
  const { a, b, t } = skeleton.between!;
  const hung = (p: SkeletonPose, side: 'near' | 'far') => heroDrawnArm(hero, heroStanding(hero, p, top), facing, side, top);
  const from = posedFor(a, hero, facing, top);
  const to = posedFor(b, hero, facing, top);
  const arm = (side: 'near' | 'far') => {
    const [here, s1, s2] = [hung(skeleton, side), hung(a, side), hung(b, side)];
    if (!here || !s1 || !s2) return undefined;
    const e = side === 'near' ? 'leftElbow' : 'rightElbow';
    const h = side === 'near' ? 'leftHand' : 'rightHand';
    const at = (p: Point2D, s: Point2D) => ({ x: p.x + here.shoulder.x - s.x, y: p.y + here.shoulder.y - s.y });
    return turnArm(here.shoulder, here.upper, here.fore, { elbow: at(from[e], s1.shoulder), hand: at(from[h], s1.shoulder) }, { elbow: at(to[e], s2.shoulder), hand: at(to[h], s2.shoulder) }, t, undefined, facing);
  };
  const n = sides === 'far' ? undefined : arm('near');
  const f = sides === 'near' ? undefined : arm('far');
  return { ...pose, ...(n && { leftElbow: n.elbow, leftHand: n.hand }), ...(f && { rightElbow: f.elbow, rightHand: f.hand }) };
}

/**
 * The Bride putting her katana to her hip, or drawing it: the blade swings down past her front leg, not up behind her
 * head, and her arms turn from the one pose to the other. Undefined for her other moves.
 */
function brideSheathing(skeleton: SkeletonPose, facing: 1 | -1): SkeletonPose | undefined {
  const { between } = skeleton;
  if (!between || !heroSpritesReady('bride')) return undefined;
  const blade = (p: SkeletonPose) => {
    const d = posedFor(p, 'bride', facing);
    return weaponAt(d.leftHand, d.rightHand, 1).dir;
  };
  const a = blade(between.a);
  const b = blade(between.b);
  const atHip = (d: Point2D) => d.x * facing < 0 && d.y > -0.3;
  if (atHip(a) === atHip(b)) return undefined;
  // (angles from straight down, forward: the way the blade goes)
  const lean = (d: Point2D) => Math.atan2(d.x * facing, d.y);
  const angle = lean(a) + (lean(b) - lean(a)) * between.t;
  const pose = armsTurned('bride', heroDrawnPose('bride', skeleton, facing), skeleton, facing, false);
  return { ...pose, bladeDir: { x: Math.sin(angle) * facing, y: Math.cos(angle) } };
}

/** `to`, with its arms still `t` of the way there from how they were in `from` (`stood`: the pose they hang from) */
function armsBetween(hero: HeroId, from: SkeletonPose, to: SkeletonPose, stood: SkeletonPose, facing: 1 | -1, t: number, top: boolean): SkeletonPose {
  const near = heroDrawnArm(hero, stood, facing, 'near', top);
  const far = heroDrawnArm(hero, stood, facing, 'far', top);
  if (!near || !far) return to;
  const n = turnArm(near.shoulder, near.upper, near.fore, { elbow: from.leftElbow, hand: from.leftHand }, { elbow: to.leftElbow, hand: to.leftHand }, t, facing);
  const r = turnArm(far.shoulder, far.upper, far.fore, { elbow: from.rightElbow, hand: from.rightHand }, { elbow: to.rightElbow, hand: to.rightHand }, t, facing);
  return { ...to, leftElbow: n.elbow, leftHand: n.hand, rightElbow: r.elbow, rightHand: r.hand };
}

/** A drawn arm `t` of the way from one way of holding it to another: each bone turns, so its elbow never snaps across */
function turnArm(shoulder: Point2D, upper: number, fore: number, from: { elbow: Point2D; hand: Point2D }, to: { elbow: Point2D; hand: Point2D }, t: number, front?: 1 | -1, facing: 1 | -1 = 1) {
  const angle = (a: Point2D, b: Point2D) => Math.atan2(b.y - a.y, b.x - a.x);
  const mix = (a: number, b: number) => {
    let d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    // (exactly half a turn is as far either way: always the same one, or rounding picks another in every frame)
    if (Math.abs(d) > Math.PI - 0.02) d = -Math.abs(d) * facing;
    // (nearly right round either way, it always goes the same way: in front of him, for a glove coming up on guard)
    const other = front && Math.abs(d) > 1.9 && Math.cos(a + d / 2) * front < 0;
    return a + (other ? d - Math.sign(d) * 2 * Math.PI : d) * t;
  };
  const u = mix(angle(shoulder, from.elbow), angle(shoulder, to.elbow));
  const f = mix(angle(from.elbow, from.hand), angle(to.elbow, to.hand));
  const elbow = { x: shoulder.x + Math.cos(u) * upper, y: shoulder.y + Math.sin(u) * upper };
  return { elbow, hand: { x: elbow.x + Math.cos(f) * fore, y: elbow.y + Math.sin(f) * fore } };
}

/**
 * An arm the pose hangs straight down hangs straight down from his own drawn shoulder too. (His drawn shoulders are
 * wider apart than the pose's, so both arms leaned in and his hands met in front of him.)
 */
function hangArm(arm: { shoulder: Point2D; upper: number; fore: number }, drawn: { elbow: Point2D; hand: Point2D }, shoulder: Point2D, elbow: Point2D, hand: Point2D) {
  const u = weaponAt(elbow, shoulder, 1).dir;
  const f = weaponAt(hand, elbow, 1).dir;
  const down = (y: number) => Math.max(0, Math.min(1, (y - 0.8) / 0.17));
  const hangs = down(u.y) * down(f.y);
  if (!hangs) return drawn;
  const own = { x: arm.shoulder.x + u.x * arm.upper, y: arm.shoulder.y + u.y * arm.upper };
  return turnArm(arm.shoulder, arm.upper, arm.fore, drawn, { elbow: own, hand: { x: own.x + f.x * arm.fore, y: own.y + f.y * arm.fore } }, hangs);
}

/**
 * Baba Yaga's pistol. In a two-handed grip (the pose says so: hands that only pass each other are not one) it is in his near fist whichever way he
 * faces, and his far hand cups that fist from under; otherwise it is in his gun hand and the other arm is his own.
 * `near`: the gun is in his near hand. Undefined until his drawings load.
 */
function pistolHeld(skeleton: SkeletonPose, facing: 1 | -1, top = false) {
  if (!heroSpritesReady('babaYaga')) return undefined;
  let pose = heroDrawnPose('babaYaga', skeleton, facing, top);
  const stood = heroStanding('babaYaga', skeleton, top);
  const near = heroDrawnArm('babaYaga', stood, facing, 'near', top);
  const far = heroDrawnArm('babaYaga', stood, facing, 'far', top);
  if (near && far) {
    const n = hangArm(near, { elbow: pose.leftElbow, hand: pose.leftHand }, skeleton.leftShoulder, skeleton.leftElbow, skeleton.leftHand);
    const r = hangArm(far, { elbow: pose.rightElbow, hand: pose.rightHand }, skeleton.rightShoulder, skeleton.rightElbow, skeleton.rightHand);
    pose = { ...pose, leftElbow: n.elbow, leftHand: n.hand, rightElbow: r.elbow, rightHand: r.hand };
  }
  const { lead, rear } = arms(skeleton, facing);
  // (on the way into the grip his far hand only takes hold once it is close, or its elbow would swing round the wrong way)
  const apart = Math.hypot(lead.hand.x - rear.hand.x, lead.hand.y - rear.hand.y);
  const t = Math.max(0, Math.min(1, (20 - apart) / 14));
  const both = t * t * (3 - 2 * t) * (skeleton.twoHands ?? 0);
  // (the shotgun has just gone: his arms come over from the way they held it)
  const old = skeleton.changing?.prop === 'shotgun' ? shotgunHeld({ ...skeleton, prop: 'shotgun' }, facing, top) : undefined;
  const settle = (p: SkeletonPose) => (old ? armsBetween('babaYaga', old, p, stood, facing, skeleton.changing!.t, top) : p);
  if (!near || !far || both <= 0) return { pose: settle(pose), near: facing > 0 };
  // His near arm the way the move holds its gun arm
  const u = weaponAt(lead.elbow, facing > 0 ? skeleton.leftShoulder : skeleton.rightShoulder, 1).dir;
  const f = weaponAt(lead.hand, lead.elbow, 1).dir;
  let elbow = { x: near.shoulder.x + u.x * near.upper, y: near.shoulder.y + u.y * near.upper };
  let hand = { x: elbow.x + f.x * near.fore, y: elbow.y + f.y * near.fore };
  // (a gun held in at his chest would be right on his far shoulder, that arm folded up beside his face: it is held out in
  // front of him, far enough for his far elbow to hang down)
  const over = { x: hand.x - far.shoulder.x, y: hand.y - far.shoulder.y };
  const close = Math.hypot(over.x, over.y);
  if (close < 14 && over.y > -7) {
    const push = (14 - close) * Math.min(1, (over.y + 7) / 5);
    ({ elbow, hand } = reachTwoBones(near.shoulder, { x: hand.x + facing * push * 0.8, y: hand.y + push * 0.6 }, near.upper, near.fore));
  }
  const down = { x: -f.y * facing, y: f.x * facing };
  // (its elbow always bends the same way, under a forward reach, so it never flips over as the gun comes in to his chest)
  const under = reachTwoBones(far.shoulder, { x: hand.x + f.x * 2 + down.x * 3.4, y: hand.y + f.y * 2 + down.y * 3.4 }, far.upper, far.fore);
  const to = weaponAt(under.hand, far.shoulder, 1).dir;
  const off = (under.elbow.x - far.shoulder.x) * -to.y + (under.elbow.y - far.shoulder.y) * to.x;
  const along = (under.elbow.x - far.shoulder.x) * to.x + (under.elbow.y - far.shoulder.y) * to.y;
  const side = Math.abs(off) * facing;
  const cup = { hand: under.hand, elbow: { x: far.shoulder.x + to.x * along - to.y * side, y: far.shoulder.y + to.y * along + to.x * side } };
  const n = turnArm(near.shoulder, near.upper, near.fore, { elbow: pose.leftElbow, hand: pose.leftHand }, { elbow, hand }, both);
  const r = turnArm(far.shoulder, far.upper, far.fore, { elbow: pose.rightElbow, hand: pose.rightHand }, cup, both);
  return { pose: settle({ ...pose, leftElbow: n.elbow, leftHand: n.hand, rightElbow: r.elbow, rightHand: r.hand }), near: facing > 0 || both > 0.97 };
}
/** A pose from pistolHeld with its lead arm the one that has the gun, for drawing the gun and its shot */
function gunArmLeads(held: NonNullable<ReturnType<typeof pistolHeld>>, facing: 1 | -1): SkeletonPose {
  return facing < 0 && held.near ? { ...held.pose, rightElbow: held.pose.leftElbow, rightHand: held.pose.leftHand } : held.pose;
}

/** From Baba Yaga's shotgun's grip forward to its pump, where his other fist holds it */
const SHOTGUN_PUMP = 22;
/** Baba Yaga's shotgun in both his hands: his near fist on the grip, his far one on the pump. Undefined until his drawings load. */
function shotgunHeld(skeleton: SkeletonPose, facing: 1 | -1, top = false): SkeletonPose | undefined {
  if (!heroSpritesReady('babaYaga')) return undefined;
  return bothHandsOn('babaYaga', heroStanding('babaYaga', skeleton, top), facing, (fist, elbow) => weaponAt(fist, elbow, 1).dir, SHOTGUN_PUMP, 16);
}
/** A pose from shotgunHeld with its lead arm along the barrel from the grip, for drawing the gun and its shot */
function alongShotgun(pose: SkeletonPose, facing: 1 | -1): SkeletonPose {
  const { leftHand: grip, rightHand: pump } = pose;
  const back = { x: 2 * grip.x - pump.x, y: 2 * grip.y - pump.y };
  return facing > 0 ? { ...pose, leftElbow: back } : { ...pose, rightElbow: back, rightHand: grip };
}

function drawFighterBody(ctx: Ctx, skeleton: SkeletonPose, opts: FighterDrawOptions) {
  const { tier } = opts;
  // The White Swan is drawn with long dancer's arms (see ballerinaArms)
  // (the Bride always holds her katana in both hands)
  // (Saw Face holds his chainsaw in both hands, with Gemini's hand pieces)
  const pose = posedFor(skeleton, opts.hero ?? 'striker', opts.facing, opts.tier.ascended);
  const combo = opts.combo ?? tier.minCombo;
  const rnd = opts.random ?? Math.random;

  // 1. Top-level form (god tier), behind the body: each hero has their own.
  if (tier.ascended) {
    // (Gemini's gold dragon once its pictures have loaded: its back half here, its front half over him in 5b)
    if (opts.hero === 'dragon' && dragonSpiritReady()) drawDragonSpiritSprite(ctx, pose, opts.time, opts.facing, 'back');
    else if (opts.hero === 'dragon') drawDragonSpirit(ctx, pose, opts.time);
    else if (opts.hero === 'babaYaga') drawGoldCoinHalo(ctx, pose, opts.time);
    else if (opts.hero === 'theOne') drawCodeRain(ctx, pose, opts.time);
    else if (opts.hero === 'drunkenMaster') drawDizzyHalo(ctx, pose, opts.time, combo, 'back');
    else if (opts.hero === 'proWrestler') drawChampionSpotlight(ctx, pose, opts.time);
    else if (opts.hero === 'stallion') {
      /* nothing behind him: his muscles are the show (the user dropped his sunrise) */
    }
    else if (opts.hero === 'kid') drawCraneSpirit(ctx, pose, opts.time, opts.facing);
    else if (opts.hero === 'spartan') {
      /* his battle plate is drawn over the body (drawSpartanGear) */
    }
    else if (opts.hero === 'discoKing') drawDiscoFever(ctx, pose, opts.time);
    else if (opts.hero === 'bride') drawBlossomStorm(ctx, pose, opts.time, 'back');
    else if (opts.hero === 'sawFace') {
      /* his meat hooks are part of the stage, drawn behind everything (NeonCanvas) */
    }
    else if (opts.hero === 'scarecrow' || opts.hero === 'tinMan' || opts.hero === 'lion') {
      /* the brain, the heart and the fire mane are drawn with their outfits */
    }
    // The White Swan's swan tutu is part of her outfit, drawn over the body (step 5b)
    else if (opts.hero === 'ballerina') {
      /* nothing behind her */
    }
    else drawAngelWings(ctx, pose, opts.time, tier.color);
  }

  // 1b. The Bride's ponytail swings behind her head (tucked into the helmet in her top form; Gemini's art has it in her head)
  if (opts.hero === 'bride' && !tier.ascended && !heroSpritesReady('bride')) drawPonytail(ctx, pose, opts.facing, opts.time);
  // (Gemini's ponytail, hung from her hair tie and swinging; her top form's helmet covers it)
  if (opts.hero === 'bride' && !tier.ascended && heroSpritesReady('bride') && propReady('ponytail')) drawPonytailSprite(ctx, pose, opts.facing, opts.time, tier.color);
  // The Lion's tail (Gemini's) swings behind him
  if (opts.hero === 'lion' && lionTailReady(tier.ascended)) drawLionTail(ctx, pose, opts.facing, opts.time, tier.ascended, tier.color);
  // The Spartan's red cape hangs behind him
  if (opts.hero === 'spartan') drawSpartanCape(ctx, pose, opts.facing, opts.time, tier.ascended ? 1.45 : 1);

  // The Stallion's side of beef hangs in front of him, behind his arms
  // (not in his top form: the user dropped it there)
  if (pose.prop === 'meat' && !tier.ascended) drawSideOfBeef(ctx, pose, opts.facing);

  // 2. Overdrive lightning crackling from the chest to the hands (not for fighters drawn from Gemini's art: drawn
  // behind their pictures it only showed as stray yellow zigzags poking out at the elbows and hands)
  const drawnArt = heroSpritesReady(opts.hero ?? 'striker');
  if (tier.lightning && !drawnArt) {
    ctx.save();
    ctx.globalAlpha *= 0.7;
    ctx.strokeStyle = '#ffe600';
    ctx.shadowColor = '#ffe600';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const hand of [pose.leftHand, pose.rightHand]) {
      ctx.moveTo(pose.chest.x, pose.chest.y);
      ctx.lineTo((pose.chest.x + hand.x) / 2 + (rnd() - 0.5) * 16, (pose.chest.y + hand.y) / 2 + (rnd() - 0.5) * 16);
      ctx.lineTo(hand.x, hand.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Ground aura ring under the feet
  if (tier.aura) {
    ctx.save();
    const r = Math.round(24 + Math.min(26, combo * 0.6));
    const ring = (g: Ctx) => {
      g.strokeStyle = tier.color;
      g.shadowColor = tier.color;
      g.shadowBlur = tier.glow * 0.6;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, 68, r, r * 0.32, 0, 0, Math.PI * 2);
      g.stroke();
    };
    if (graphicsLevel() > 0) drawPictureHere(ctx, `aura,${tier.color},${r}`, { x: -r - 14, y: 54 - r * 0.32, w: r * 2 + 28, h: r * 0.64 + 28 }, ring);
    else ring(ctx);
    ctx.restore();
  }

  // The Neon Striker's headband and glowing gem are his own (strikerSprites.ts)
  const striker = (!opts.hero || opts.hero === 'striker') && strikerSpritesReady();
  // Every fighter in heroParts.ts is drawn from Gemini's art once it has loaded: it has their outfit and face in it
  const drawn = opts.hero ?? 'striker';
  const sprite = heroSpritesReady(drawn) ? drawn : null;
  const handWeapons = pose.prop === 'pistol' || pose.prop === 'pistols' || pose.prop === 'shotgun' || pose.prop === 'pencil';

  // 4. Flowing scarf (behind the body), tapering from the neck to the tip
  if (striker) {
    // Poses with no scarf of their own (the Pose Studio keyframes) get one hanging behind the head
    const scarf = pose.scarf && pose.scarf.length > 1 ? pose.scarf : trailingScarf(undefined, pose.head, opts.facing, 0, 0);
    // (its knot is behind the middle of his helmet, wherever that is drawn, so it stays tied on)
    const helmet = helmetCentre(pose, opts.facing);
    const tied = scarf.map((pt) => ({
      x: pt.x + helmet.x - scarf[0].x,
      y: pt.y + helmet.y - scarf[0].y,
    }));
    drawStrikerSpriteScarf(ctx, { ...pose, scarf: tied }, opts.facing, opts.time);
  } else if (pose.scarf && pose.scarf.length > 1) {
    const pts = [pose.head, ...pose.scarf];
    for (let i = 1; i < pts.length; i++) {
      neonLimb(ctx, pts[i - 1], pts[i], 5 - i * 0.8, tier.scarfColor, bodyFill(tier.scarfColor), 14);
    }
  }

  // 4a. The spin blur when the White Swan or the Disco King turns, behind the body
  if ((opts.hero === 'ballerina' || opts.hero === 'discoKing') && pose.spin) drawSpinBlur(ctx, pose);

  // 4b. The One's long coat tail, flaring out behind his legs
  if (opts.hero === 'theOne') drawCoatTail(ctx, pose, tier, opts.facing, opts.time);

  // 4c. The Scarecrow's post (tier 4), behind his body
  if (opts.hero === 'scarecrow' && pose.prop === 'post') drawScarecrowPost(ctx, pose);

  // 5. Solid neon body. The left limbs lead in every attack pose, so they're in front.
  // The Scarecrow's flying arm is left off the body (drawn out in the air, below).
  const fly = opts.hero === 'scarecrow' ? flyingArmOf(pose, opts.facing) : null;
  const nearGone = fly?.left === true;
  const farGone = fly?.left === false;
  if (sprite) {
    // A drawn fighter's guns go in just before the hand holding each, so the fingers close over the grip. Its near
    // arm is always the pose's left one, but facing left the pose's arms are swapped, so the lead (gun) hand is the far
    // one: whichever hand holds a gun is drawn as the gripping fist.
    let grip: HeroSpriteGrip | undefined;
    const leadSide = opts.facing > 0 ? 'near' : 'far';
    const laser = tier.ascended && opts.hero === 'babaYaga';
    const hold: HeroSpriteHold = pose.prop === 'pistol' || pose.prop === 'pistols' ? 'pistol' : pose.prop === 'shotgun' ? 'shotgun' : 'gun';
    if (opts.hero === 'bride' && heroSwordHandsReady('bride')) {
      // Gemini's sword hands: her near fist (brideTwoHanded keeps the sword in her near arm both ways round) round the
      // hilt under the guard, her far fist round its lower end; the blade goes in just before the near hand
      // (Gemini's near hand grips the hilt under the guard; the blade goes in just before it; her far fist sits just
      // behind the hilt)
      grip = {
        near: 'sword',
        far: 'swordRear',
        // (her back fist wraps the hilt of the front sword piece, which is drawn after it)
        farFistOver: 3.6,
        draw: (side) => {
          // (a sword hand with the blade painted in it, its 'tip' point, brings its own blade)
          if (side === 'near' && !HERO_PARTS.bride?.swordHand?.points?.tip) drawBrideBlade(ctx, pose, opts.facing, tier.color);
        },
      };
    } else if (opts.hero === 'sawFace' && heroSwordHandsReady('sawFace')) {
      // Gemini's chainsaw hand (the whole saw in his near fist) and the back of his far fist on its top handle
      grip = { near: 'sword', far: 'swordRear', farFistOver: 5, draw: () => {} };
    } else if (opts.hero === 'bride') {
      // The Bride's katana goes in just before her near forearm: over her torso and her far fist, under her near fist
      grip = {
        near: 'gun',
        farFistOver: 4.6,
        draw: () => drawKatana(ctx, pose.leftHand, pose.bladeDir ? { x: pose.leftHand.x - pose.bladeDir.x, y: pose.leftHand.y - pose.bladeDir.y } : pose.rightHand, opts.facing, 0, tier.color),
      };
    }
    if (opts.hero === 'scarecrow' && pose.prop === 'pole') {
      // The Scarecrow's pole goes in just before his near hand, so the fist is round it (it is in both hands)
      grip = { near: 'gun', draw: () => drawScarecrowPole(ctx, alongHandle(pose, opts.facing), opts.facing) };
    }
    if (opts.hero === 'tinMan') {
      // So does the Tin Man's axe, and his far fist closes over the handle too
      const held = tinAxeHeld(skeleton, opts.facing, tier.ascended);
      grip = { near: 'gun', farFistOver: held?.farHolds ? 4.8 : undefined, draw: () => drawTinAxe(ctx, pose, opts.facing, tier.color, held) };
    }
    if (opts.hero === 'lion' && lionHides(skeleton, skeleton.rightHand) > 0.5) grip = { draw: () => {}, farArmOver: true };
    if (handWeapons) {
      const two = pose.prop === 'pistols';
      grip = {
        near: leadSide === 'near' || two ? hold : undefined,
        far: leadSide === 'far' || two ? hold : undefined,
        draw: (side) => drawHandWeapons(ctx, pose, opts.facing, laser, side === leadSide ? 'lead' : 'rear', tier.color),
      };
      // (the shotgun is in both his hands: it goes in before his near one, whichever leads)
      if (pose.prop === 'pistol' && opts.hero === 'babaYaga') {
        // (his pistol goes in before whichever hand has it)
        const held = pistolHeld(skeleton, opts.facing, tier.ascended);
        if (held) grip = { [held.near ? 'near' : 'far']: 'gun', draw: () => drawHandWeapons(ctx, gunArmLeads(held, opts.facing), opts.facing, laser, 'lead', tier.color) };
      }
      if (pose.prop === 'shotgun') grip = { near: 'gun', draw: () => drawHandWeapons(ctx, alongShotgun(pose, opts.facing), opts.facing, laser, 'lead', tier.color) };
    }
    if (striker) grip = { draw: () => {}, onTorso: () => drawGemGlow(ctx, pose, tier.visorColor, opts.facing, Math.min(1, (opts.corePulse ?? 0) + Math.min(0.5, combo * 0.015))) };
    drawHeroSpriteBody(ctx, sprite, pose, tier.color, opts.facing, { nearArm: nearGone, farArm: farGone }, tier.ascended, grip);
    // A gun in a hand piece brings no drawn gun (and so no laser sight with it): its laser starts at that barrel
    const sight = handWeapons && laser && hold !== 'gun' ? heroGunMuzzle(sprite, pose, opts.facing, leadSide, hold) : undefined;
    if (sight) {
      const { lead } = arms(pose, opts.facing);
      drawLaserSight(ctx, sight, weaponAt(lead.hand, lead.elbow, 1).dir);
    }
  }
  else drawNeonBody(
    ctx,
    {
      head: pose.head,
      chest: pose.chest,
      pelvis: pose.pelvis,
      nearShoulder: pose.leftShoulder,
      nearElbow: nearGone ? pose.leftShoulder : pose.leftElbow,
      nearHand: nearGone ? pose.leftShoulder : pose.leftHand,
      farShoulder: pose.rightShoulder,
      farElbow: farGone ? pose.rightShoulder : pose.rightElbow,
      farHand: farGone ? pose.rightShoulder : pose.rightHand,
      nearHip: pose.leftHip,
      nearKnee: pose.leftKnee,
      nearFoot: pose.leftFoot,
      farHip: pose.rightHip,
      farKnee: pose.rightKnee,
      farFoot: pose.rightFoot,
    },
    { color: tier.color, glow: tier.glow, ...bodyBulk(opts.hero, tier.ascended) }
  );
  if (!sprite) neonHead(ctx, pose.head, 9, { color: tier.color, glow: tier.glow });

  // 5b. Hero outfit details on top of the body
  if (opts.hero === 'dragon' && !sprite) drawLittleDragonOutfit(ctx, pose, tier);
  if (opts.hero === 'babaYaga' && !sprite) drawBabaYagaOutfit(ctx, pose, tier, opts.facing);
  // (Fighters drawn from Gemini's art wear their outfits in it)
  if (opts.hero === 'theOne' && !sprite) drawTheOneOutfit(ctx, pose, tier, opts.facing);
  if (opts.hero === 'drunkenMaster' && !sprite) drawDrunkenOutfit(ctx, pose, tier, opts.facing, combo);
  if (pose.prop === 'gourd' || pose.prop === 'gourdSwing' || pose.prop === 'bench') drawDrunkenProps(ctx, pose, opts.facing, tier.color, twoHandedAim(skeleton, opts.facing));
  if (opts.hero === 'proWrestler' && !sprite) drawWrestlerOutfit(ctx, pose, tier, opts.facing);
  else if (opts.hero === 'proWrestler') drawWrestlerSweat(ctx, pose, opts.facing);
  if (pose.prop === 'chair') drawSteelChair(ctx, pose, opts.facing, twoHandedAim(skeleton, opts.facing));
  if (opts.hero === 'ballerina') drawBallerinaOutfit(ctx, pose, tier, opts.facing, opts.time, !!sprite);
  if (opts.hero === 'stallion' && !sprite) drawStallionOutfit(ctx, pose, tier, opts.facing);
  if (opts.hero === 'kid' && !sprite) drawKidOutfit(ctx, pose, tier, opts.facing, opts.time);
  if (opts.hero === 'spartan') drawSpartanGear(ctx, pose, tier, opts.facing, tier.ascended, !!sprite);
  if (opts.hero === 'discoKing' && !sprite) drawDiscoSuit(ctx, pose, tier, opts.facing);
  if (opts.hero === 'bride') drawBrideOutfit(ctx, pose, tier, opts.facing, !!sprite);
  if (opts.hero === 'sawFace') drawSawFaceOutfit(ctx, pose, opts.facing, opts.time, !!sprite);
  if (fly) drawFlyingArm(ctx, fly, tier, opts.facing);
  if (opts.hero === 'scarecrow') {
    // His cuff straw goes with the flying arm
    const dressed = fly ? (fly.left ? { ...pose, leftElbow: fly.elbow, leftHand: fly.hand } : { ...pose, rightElbow: fly.elbow, rightHand: fly.hand }) : pose;
    drawScarecrowOutfit(ctx, dressed, opts.facing, opts.time, tier.ascended, !!sprite);
  }
  // (with Gemini's top-tier chest the Tin Man's heart is in it, so the drawn one only stands in until it loads)
  if (opts.hero === 'tinMan') drawTinManOutfit(ctx, pose, opts.facing, opts.time, tier.ascended && !(sprite && heroTopTorsoReady('tinMan')), !!sprite);
  if (opts.hero === 'lion') drawLionOutfit(ctx, pose, opts.facing, opts.time, tier.ascended, !!sprite);
  if (tier.ascended && opts.hero === 'dragon' && dragonSpiritReady()) drawDragonSpiritSprite(ctx, pose, opts.time, opts.facing, 'front');
  if (tier.ascended && opts.hero === 'bride') {
    // (Gemini's helmet is her top-tier head)
    if (!(sprite && heroTopHeadReady('bride'))) drawBrideHelmet(ctx, pose, opts.facing);
    drawBlossomStorm(ctx, pose, opts.time, 'front');
  }
  if (pose.prop === 'ropeOver' || pose.prop === 'ropeUnder') drawSkippingRope(ctx, pose);
  // ...and the front half of the Drunken Master's dizzy halo, passing in front of his head
  if (tier.ascended && opts.hero === 'drunkenMaster') drawDizzyHalo(ctx, pose, opts.time, combo, 'front');
  if (pose.prop === 'nunchaku') drawNunchaku(ctx, pose, opts.facing);
  if (handWeapons && !sprite) drawHandWeapons(ctx, pose, opts.facing, tier.ascended && opts.hero === 'babaYaga');

  // 6. Visor (The One wears small dark sunglasses instead) and pulsing chest core.
  // The Neon Striker's visor and core gem are part of his art.
  if (striker || sprite) return;
  ctx.save();
  if (opts.hero === 'theOne') {
    drawSunglasses(ctx, pose, opts.facing);
  } else if (opts.hero === 'drunkenMaster') {
    drawSleepyEyes(ctx, pose, opts.facing);
  } else if (opts.hero === 'spartan' && tier.ascended) {
    // His closed battle helmet has its own glowing eye slits
  } else if (opts.hero === 'sawFace' || opts.hero === 'scarecrow' || opts.hero === 'tinMan' || opts.hero === 'lion') {
    // Their faces are drawn with their outfits (a mask, a sack, tin, a lion's face)
  } else {
    ctx.fillStyle = tier.visorColor;
    ctx.shadowColor = tier.visorColor;
    ctx.shadowBlur = 10;
    ctx.fillRect(opts.facing > 0 ? pose.head.x - 1 : pose.head.x - 9, pose.head.y - 2.5, 10, 3.5);
  }
  const core = 2.5 + (opts.corePulse ?? 0) * 2.5 + Math.min(2.5, combo * 0.08);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = tier.glow * 0.8;
  ctx.beginPath();
  ctx.arc(pose.chest.x, pose.chest.y + 4, core, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The wings never reach further than this to either side of his chest (world units).
 * The timing circles sit at 78 either side with a radius of 22, and he lunges 16 toward
 * them, so wide wings would cover the circle you are trying to hit.
 */
export const WING_REACH = 36;

/**
 * One side of his X-wing (side 1 = right, -1 = left): a longer fin up and a
 * shorter fin down, each a closed four-point plate rooted behind the shoulder.
 * The tips open and close a little with the beat.
 */
export function wingFins(chest: Point2D, side: 1 | -1, time: number): Point2D[][] {
  const b = Math.sin(time * 5);
  const at = (x: number, y: number): Point2D => ({
    x: chest.x + side * x,
    y: chest.y + y,
  });
  return [
    [at(5, -2), at(11, -9), at(31 + b * 2, -32 - b * 3), at(19, -8)],
    [at(5, 4), at(18, 6), at(27 + b * 2, 26 + b * 3), at(9, 12)],
  ];
}

/**
 * Neon Striker's top-level form: a small X-wing jet pack behind his shoulders,
 * two fins a side. The fins are drawn like his armour (a dark plate with a
 * glowing outline and one inner line) and kept tight to his body, so the
 * fight on either side of him stays easy to read.
 */
function drawAngelWings(ctx: Ctx, pose: SkeletonPose, time: number, color: string) {
  ctx.save();
  ctx.globalAlpha *= 0.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const fill = bodyFill(color);
  for (const side of [-1, 1] as const) {
    for (const pts of wingFins(pose.chest, side, time)) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.shadowColor = '#ffe600';
      ctx.shadowBlur = 8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      // The plate's inner line, from the root toward the tip
      ctx.shadowBlur = 0;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      ctx.lineTo((pts[2].x * 3 + pts[3].x) / 4, (pts[2].y * 3 + pts[3].y) / 4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Points along the Little Dragon's spirit, from the tail (by the hips) to the head (above his head). */
export function dragonSpiritPath(pose: SkeletonPose, time: number, count = 26): Point2D[] {
  const base = pose.pelvis.y + 22;
  const top = pose.head.y - 40;
  const pts: Point2D[] = [];
  for (let i = 0; i < count; i++) {
    const s = i / (count - 1);
    const angle = s * Math.PI * 3 + time * 2.5;
    pts.push({
      x: pose.chest.x + Math.cos(angle) * (30 - s * 12),
      y: base + (top - base) * s + Math.sin(angle) * 6,
    });
  }
  return pts;
}

/**
 * The Little Dragon's top-level form: a golden dragon spirit coiling up
 * around him from hips to head, slowly turning. Two strokes and a head, so
 * it costs about the same to draw as the wings.
 */
function drawDragonSpirit(ctx: Ctx, pose: SkeletonPose, time: number) {
  const pts = dragonSpiritPath(pose, time);
  const line = (width: number, color: string, blur: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.shadowColor = '#ffb000';
    ctx.shadowBlur = blur;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  };
  ctx.save();
  ctx.globalAlpha *= 0.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  line(5, '#ffb000', 16); // glowing body
  line(1.6, '#fff1a8', 0); // bright spine
  // Head at the top end, facing along the last stretch of the body
  const head = pts[pts.length - 1];
  const prev = pts[pts.length - 3];
  const dx = head.x - prev.x;
  const dy = head.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  ctx.fillStyle = '#ffb000';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(head.x + ux * 9, head.y + uy * 9);
  ctx.lineTo(head.x - uy * 5, head.y + ux * 5);
  ctx.lineTo(head.x + uy * 5, head.y - ux * 5);
  ctx.closePath();
  ctx.fill();
  // Eye and whiskers
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(head.x + ux * 3, head.y + uy * 3, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff1a8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(head.x + ux * 8, head.y + uy * 8);
    ctx.quadraticCurveTo(
      head.x + ux * 14 - uy * side * 6,
      head.y + uy * 14 + ux * side * 6,
      head.x + ux * 10 - uy * side * 12,
      head.y + uy * 10 + ux * side * 12
    );
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * The Little Dragon: a stripe down the side of the tracksuit (yellow, or dark
 * when the combo glow is itself yellow) and a mop of black hair.
 */
function drawLittleDragonOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier) {
  const yellowish = tier.color === '#ffe600' || tier.color === '#fff1a8';
  const stripe = yellowish ? '#1a1a1a' : '#ffe600';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = stripe;
  ctx.lineWidth = 1.8;
  ctx.shadowColor = stripe;
  ctx.shadowBlur = yellowish ? 0 : 6;
  ctx.beginPath();
  ctx.moveTo(pose.chest.x, pose.chest.y + 2);
  ctx.lineTo(pose.pelvis.x, pose.pelvis.y);
  ctx.lineTo(pose.leftKnee.x, pose.leftKnee.y);
  ctx.lineTo(pose.leftFoot.x, pose.leftFoot.y);
  ctx.stroke();
  // Hair: a black bowl cut, a little bigger than the head, with a straight
  // fringe across the forehead, so it reads as its own shape.
  const h = pose.head;
  ctx.fillStyle = '#0d0d16';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.4;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.arc(h.x, h.y - 0.5, 11.5, Math.PI * 0.92, Math.PI * 2.08);
  ctx.lineTo(h.x + 9, h.y - 3.5);
  ctx.lineTo(h.x - 9, h.y - 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Nunchaku in the lead hand: one handle gripped, the other swung out along the strike. */
function drawNunchaku(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const { hand, elbow } = arms(pose, facing).lead;
  const fx = hand.x - elbow.x;
  const fy = hand.y - elbow.y;
  const fl = Math.hypot(fx, fy) || 1;
  const grip = { x: hand.x + (fx / fl) * 10, y: hand.y + (fy / fl) * 10 };
  const aim = pose.bladeSlash?.end ?? {
    x: grip.x + (fx / fl) * 20,
    y: grip.y + (fy / fl) * 20,
  };
  const ax = aim.x - grip.x;
  const ay = aim.y - grip.y;
  const al = Math.hypot(ax, ay) || 1;
  const link = { x: grip.x + (ax / al) * 5, y: grip.y + (ay / al) * 5 };
  const tip = { x: link.x + (ax / al) * 12, y: link.y + (ay / al) * 12 };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#ffb347';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(hand.x, hand.y);
  ctx.lineTo(grip.x, grip.y);
  ctx.moveTo(link.x, link.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#d0d0e0';
  ctx.lineWidth = 1;
  ctx.setLineDash([1.5, 1.5]);
  ctx.beginPath();
  ctx.moveTo(grip.x, grip.y);
  ctx.lineTo(link.x, link.y);
  ctx.stroke();
  ctx.restore();
}

/** The falling streaks of The One's code rain: where each bright head is, and how long it is. */
export function codeRainStreaks(pose: SkeletonPose, time: number, count = 20) {
  const top = pose.head.y - 90;
  const span = 68 - top;
  const streaks = [];
  for (let i = 0; i < count; i++) {
    // Spread the columns across both sides of him, each falling at its own speed
    const x = pose.chest.x + ((i * 37) % 150) - 75;
    const speed = 70 + ((i * 53) % 60);
    const y = top + ((time * speed + i * 41) % span);
    streaks.push({ x, y, length: 16 + ((i * 29) % 18) });
  }
  return streaks;
}

/**
 * The One's top-level form: green "code" raining down all around him, each
 * streak a column of short dashes with a bright head, plus a green glow
 * ring under his feet. One path per colour, so it stays cheap.
 */
function drawCodeRain(ctx: Ctx, pose: SkeletonPose, time: number) {
  const streaks = codeRainStreaks(pose, time);
  ctx.save();
  ctx.lineCap = 'butt';
  // Dim tails: a column of dashes trailing up from each head
  ctx.strokeStyle = 'rgba(57, 255, 106, 0.55)';
  ctx.shadowColor = '#39ff6a';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (const st of streaks) {
    for (let d = 5; d < st.length; d += 5) {
      ctx.moveTo(st.x, st.y - d);
      ctx.lineTo(st.x, st.y - d - 3);
    }
  }
  ctx.stroke();
  // Bright heads
  ctx.strokeStyle = '#d8ffe0';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const st of streaks) {
    ctx.moveTo(st.x, st.y);
    ctx.lineTo(st.x, st.y - 4);
  }
  ctx.stroke();
  // Green glow ring under his feet
  ctx.strokeStyle = '#39ff6a';
  ctx.shadowBlur = 18;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(pose.pelvis.x, 68, 46, 12, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * The One's long black coat, behind the body: from the shoulders down past
 * the knees, the tail flaring out behind him. It flares more when he is in
 * the air and sways gently with time.
 */
/**
 * True when he is sitting cross-legged in the air facing you (The One's tier 4):
 * knees wide out to either side of the hips, and both feet off the floor.
 */
export function sittingFrontOn(pose: SkeletonPose): boolean {
  const [lo, hi] = [Math.min(pose.leftKnee.x, pose.rightKnee.x), Math.max(pose.leftKnee.x, pose.rightKnee.x)];
  return hi - pose.pelvis.x > 22 && pose.pelvis.x - lo > 22 && Math.max(pose.leftFoot.y, pose.rightFoot.y) < 60;
}

/** The corners of his coat when he sits facing you: it hangs evenly to both sides and pools under him, like a robe. */
export function robeOutline(pose: SkeletonPose, time: number): Point2D[] {
  const c = pose.chest;
  const p = pose.pelvis;
  const sway = Math.sin(time * 2) * 1.5;
  return [
    { x: c.x - 9, y: c.y + 1 },
    { x: c.x + 9, y: c.y + 1 },
    { x: p.x + 36 + sway, y: p.y + 21 },
    { x: p.x - 36 + sway, y: p.y + 21 },
  ];
}

function drawCoatTail(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1, time: number) {
  if (sittingFrontOn(pose)) {
    const pts = robeOutline(pose, time);
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#07070c';
    ctx.strokeStyle = tier.color;
    ctx.lineWidth = 1.4;
    ctx.shadowColor = tier.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const pt of pts.slice(1)) ctx.lineTo(pt.x, pt.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }
  const c = pose.chest;
  const p = pose.pelvis;
  const back = -facing;
  const airborne = Math.max(0, Math.min(1, (40 - p.y) / 40));
  const flare = 10 + airborne * 18 + Math.sin(time * 3) * 3;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  if (propReady('coatTail')) {
    // Gemini's coat skirt, hung from his waist along the spine, swept further back in the air and swaying a little
    const waist = { x: p.x - (sx / sl) * 4, y: p.y - (sy / sl) * 4 };
    const swing = facing * (airborne * 0.35 + Math.sin(time * 3) * 0.04);
    drawPropAt(ctx, 'coatTail', waist.x, waist.y, 40 / COAT_LENGTH, Math.atan2(sy, sx) - Math.PI / 2 + swing, facing < 0, 0, tier.color);
    return;
  }
  // Hem: below the hips along the spine, swept behind
  const hemFront = {
    x: p.x + (sx / sl) * 42 - back * 4,
    y: p.y + (sy / sl) * 42,
  };
  const hemBack = {
    x: p.x + (sx / sl) * 38 + back * (16 + flare),
    y: p.y + (sy / sl) * 38 - airborne * 12,
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#07070c';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.4;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(c.x - back * 8, c.y);
  ctx.lineTo(c.x + back * 10, c.y + 2);
  ctx.quadraticCurveTo(p.x + back * (8 + flare * 0.5), p.y, hemBack.x, hemBack.y);
  // (two tails, parted by a slit, their hems curling up a little)
  const at = (t: number, up: number) => ({ x: hemBack.x + (hemFront.x - hemBack.x) * t - (sx / sl) * up, y: hemBack.y + (hemFront.y - hemBack.y) * t - (sy / sl) * up });
  const [c1, e1, slit, s2, c2] = [at(0.22, 5), at(0.44, -2), at(0.5, 22), at(0.58, -1), at(0.8, 4)];
  ctx.quadraticCurveTo(c1.x, c1.y, e1.x, e1.y);
  ctx.lineTo(slit.x, slit.y);
  ctx.lineTo(s2.x, s2.y);
  ctx.quadraticCurveTo(c2.x, c2.y, hemFront.x, hemFront.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The One's coat front over the torso (with a high open collar), and short dark hair. */
function drawTheOneOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#07070c';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 10, c.y + ny * 10);
  ctx.lineTo(c.x - nx * 10, c.y - ny * 10);
  ctx.lineTo(p.x - nx * 7 + (sx / sl) * 6, p.y - ny * 7 + (sy / sl) * 6);
  ctx.lineTo(p.x + nx * 7 + (sx / sl) * 6, p.y + ny * 7 + (sy / sl) * 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // High coat collar, open in a V at the neck
  ctx.beginPath();
  ctx.moveTo(c.x - 5, c.y - 3);
  ctx.lineTo(c.x + (p.x - c.x) * 0.4, c.y + (p.y - c.y) * 0.4);
  ctx.lineTo(c.x + 5, c.y - 3);
  ctx.stroke();
  // Short dark hair, close to the head
  const h = pose.head;
  ctx.fillStyle = '#0d0d16';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.arc(h.x - facing * 0.5, h.y - 0.5, 10, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Small, dark, oval sunglasses where the visor would be. */
function drawSunglasses(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const h = pose.head;
  ctx.fillStyle = '#020204';
  ctx.strokeStyle = '#9fffb8';
  ctx.lineWidth = 0.8;
  ctx.shadowColor = '#39ff6a';
  ctx.shadowBlur = 6;
  if (sittingFrontOn(pose)) {
    // Facing you: a lens over each eye, with the bridge between them
    for (const dx of [-3.4, 3.4]) {
      ctx.beginPath();
      ctx.ellipse(h.x + dx, h.y - 1, 2.8, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(h.x - 0.8, h.y - 1.4);
    ctx.lineTo(h.x + 0.8, h.y - 1.4);
    ctx.moveTo(h.x - 6.2, h.y - 1.5);
    ctx.lineTo(h.x - 8.6, h.y - 2.2);
    ctx.moveTo(h.x + 6.2, h.y - 1.5);
    ctx.lineTo(h.x + 8.6, h.y - 2.2);
    ctx.stroke();
    return;
  }
  for (const dx of [2, 7]) {
    ctx.beginPath();
    ctx.ellipse(h.x + facing * dx, h.y - 1, 2.8, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(h.x + facing * 4.8, h.y - 1.4);
  ctx.lineTo(h.x + facing * 4.2, h.y - 1.4);
  ctx.moveTo(h.x - facing * 0.8, h.y - 1.5);
  ctx.lineTo(h.x - facing * 7, h.y - 2.5);
  ctx.stroke();
}

/**
 * A wine gourd: a small neck where it is held and two round bulbs hanging
 * away from it along `down` (a unit vector). Outlined dark so it reads
 * against the neon body.
 */
function drawGourd(ctx: Ctx, neck: Point2D, down: Point2D, scale: number, color: string) {
  if (propReady('gourd')) {
    // Gemini's gourd, hung by its neck, in his tier's colour like the rest of him
    drawPropAt(ctx, 'gourd', neck.x, neck.y, (19 * scale) / GOURD_LENGTH, Math.atan2(down.y, down.x) - Math.PI / 2, false, 0, color);
    return;
  }
  const at = (d: number) => ({
    x: neck.x + down.x * d * scale,
    y: neck.y + down.y * d * scale,
  });
  const top = at(5);
  const bottom = at(13);
  ctx.save();
  ctx.fillStyle = '#c8741e';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(top.x, top.y, 3.8 * scale, 0, Math.PI * 2);
  ctx.moveTo(bottom.x + 6 * scale, bottom.y);
  ctx.arc(bottom.x, bottom.y, 6 * scale, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  // Red cord tied round the waist of the gourd
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ff3b3b';
  ctx.lineWidth = 1.6 * scale;
  ctx.beginPath();
  const waist = at(8.5);
  ctx.moveTo(waist.x - down.y * 3 * scale, waist.y + down.x * 3 * scale);
  ctx.lineTo(waist.x + down.y * 3 * scale, waist.y - down.x * 3 * scale);
  ctx.stroke();
  ctx.restore();
}

/** How fast the Drunken Master's dizzy halo spins (radians per second): faster as the combo climbs. */
export function dizzySpeed(combo: number): number {
  return 2.6 + Math.min(4, combo * 0.04);
}

/**
 * The items circling the Drunken Master's head in his top-level form, on a
 * tilted ring: stars and little birds, and whether each is in front of his
 * head right now.
 */
export function dizzyHalo(pose: SkeletonPose, time: number, combo: number) {
  const kinds = ['star', 'bird', 'star', 'star', 'bird', 'star'] as const;
  const centre = { x: pose.head.x, y: pose.head.y - 16 };
  return kinds.map((kind, i) => {
    const a = time * dizzySpeed(combo) + (i / kinds.length) * Math.PI * 2;
    return {
      kind,
      x: centre.x + Math.cos(a) * 34,
      y: centre.y + Math.sin(a) * 10,
      front: Math.sin(a) > 0,
    };
  });
}

/** A fat cartoon five-point star. */
function drawCartoonStar(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const t = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
}

/** A little cartoon bird: round body, a flapping wing, a beak. */
function drawCartoonBird(ctx: Ctx, x: number, y: number, flap: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.4, 1.4);
  ctx.translate(-x, -y);
  ctx.fillStyle = '#7fd8ff';
  ctx.beginPath();
  ctx.arc(x, y, 4.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fill();
  // Wing flapping up and down
  ctx.beginPath();
  ctx.moveTo(x - 1, y);
  ctx.lineTo(x - 6, y - 4 * flap);
  ctx.lineTo(x + 2, y - 1);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  // Beak
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 1);
  ctx.lineTo(x + 7.5, y);
  ctx.lineTo(x + 4, y + 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * The Drunken Master's top-level form: a cartoon "dizzy halo" of stars and
 * little birds circling his head, spinning faster as the combo grows. Drawn
 * in two halves round the head, so they pass behind it and then in front.
 */
function drawDizzyHalo(ctx: Ctx, pose: SkeletonPose, time: number, combo: number, half: 'back' | 'front') {
  const items = dizzyHalo(pose, time, combo);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.6;
  ctx.shadowColor = '#fff1a8';
  ctx.shadowBlur = 10;
  if (half === 'back') {
    // The dizzy ring itself: a faint tilted loop round the head
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 241, 168, 0.4)';
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.ellipse(pose.head.x, pose.head.y - 16, 34, 10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  const flap = Math.sin(time * 18) > 0 ? 1 : -0.4;
  for (const it of items) {
    if (it.front !== (half === 'front')) continue;
    // Items behind the head are a touch smaller and dimmer, for depth
    const depth = it.front ? 1 : 0.8;
    ctx.globalAlpha = it.front ? 1 : 0.75;
    // Gemini's star and bird once loaded (the birds hop as they flap, and face the way they fly round:
    // left across the front, right across the back)
    if (it.kind === 'star' && propReady('dizzyStar')) drawProp(ctx, 'dizzyStar', it.x, it.y, 19 * depth);
    else if (it.kind === 'bird' && propReady('dizzyBird')) drawProp(ctx, 'dizzyBird', it.x, it.y - flap * 0.8, 17 * depth, it.front);
    else if (it.kind === 'star') {
      ctx.fillStyle = '#ffe14a';
      drawCartoonStar(ctx, it.x, it.y, 8.5 * depth);
    } else {
      drawCartoonBird(ctx, it.x, it.y, flap);
    }
  }
  ctx.restore();
}

/**
 * The Drunken Master: an open shirt (two light edges down the chest), a red
 * sash with a tail, messy spiky hair, and cheeks that flush redder as the
 * combo grows.
 */
function drawDrunkenOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1, combo: number) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Open shirt: the two front edges, falling open from the collar
  ctx.strokeStyle = '#f2e6cc';
  ctx.shadowColor = '#f2e6cc';
  ctx.shadowBlur = 4;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(c.x + nx * 8 * side, c.y + ny * 8 * side);
    ctx.lineTo(c.x + sx * 0.45 + nx * 3 * side, c.y + sy * 0.45 + ny * 3 * side);
    ctx.lineTo(p.x - (sx / sl) * 3 + nx * 5 * side, p.y - (sy / sl) * 3 + ny * 5 * side);
  }
  ctx.stroke();
  // Red sash round the waist, its tail hanging down behind
  const back = -facing;
  ctx.strokeStyle = '#ff3b3b';
  ctx.shadowColor = '#ff3b3b';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(p.x - (sx / sl) * 4 + nx * 8, p.y - (sy / sl) * 4 + ny * 8);
  ctx.lineTo(p.x - (sx / sl) * 4 - nx * 8, p.y - (sy / sl) * 4 - ny * 8);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(p.x + back * 5, p.y - 3);
  ctx.quadraticCurveTo(p.x + back * 12, p.y + 6, p.x + back * 10, p.y + 16);
  ctx.stroke();
  // Messy hair: a ragged mop of spikes
  const h = pose.head;
  ctx.fillStyle = '#0d0d16';
  ctx.strokeStyle = tier.color;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 5;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const spikes = [
    [-11, 0],
    [-13, -8],
    [-7, -7],
    [-6, -15],
    [-1, -10],
    [3, -16],
    [5, -9],
    [11, -12],
    [9, -4],
    [11, 0],
  ];
  ctx.moveTo(h.x - 10, h.y + 1);
  for (const [x, y] of spikes) ctx.lineTo(h.x + x * facing, h.y + y);
  ctx.quadraticCurveTo(h.x, h.y - 6, h.x - 10 * facing, h.y + 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Flushed cheek: redder as the combo climbs
  const flush = Math.min(1, 0.2 + combo / 55);
  ctx.fillStyle = `rgba(255, 60, 70, ${flush.toFixed(2)})`;
  ctx.shadowColor = '#ff3b3b';
  ctx.shadowBlur = 6 * flush;
  ctx.beginPath();
  ctx.ellipse(h.x + facing * 4, h.y + 3.5, 3.2, 2.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Half-closed, sleepy eyes where the visor would be. */
function drawSleepyEyes(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const h = pose.head;
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const dx of [2.5, 7]) {
    ctx.moveTo(h.x + facing * (dx - 2), h.y - 1);
    ctx.quadraticCurveTo(h.x + facing * dx, h.y + 0.6, h.x + facing * (dx + 2), h.y - 1);
  }
  ctx.stroke();
}

/**
 * The Drunken Master's props. The gourd hangs from his rear hand (or is
 * tipped to his lips when the hand is up by his face); for the gourd combos
 * it swings out from the lead hand on its string; the bench plank is gripped
 * in both hands. Big swings spill drops of wine.
 */
function drawDrunkenProps(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, color: string, aim: Point2D) {
  const { lead, rear } = arms(pose, facing);
  ctx.save();
  ctx.lineCap = 'round';
  let spillAt: Point2D | undefined;
  if (pose.prop === 'gourdSwing') {
    // Out on its string, toward where the swing lands
    const { dir } = weaponAt(lead.hand, lead.elbow, 1);
    const aim = pose.bladeSlash?.end ?? {
      x: lead.hand.x + dir.x * 20,
      y: lead.hand.y + dir.y * 20,
    };
    const ax = aim.x - lead.hand.x;
    const ay = aim.y - lead.hand.y;
    const al = Math.hypot(ax, ay) || 1;
    const down = { x: ax / al, y: ay / al };
    const neck = { x: lead.hand.x + down.x * 14, y: lead.hand.y + down.y * 14 };
    ctx.strokeStyle = '#ff3b3b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(lead.hand.x, lead.hand.y);
    ctx.lineTo(neck.x, neck.y);
    ctx.stroke();
    drawGourd(ctx, neck, down, 1.1, color);
    spillAt = { x: neck.x + down.x * 16, y: neck.y + down.y * 16 };
  } else {
    if (pose.prop === 'bench') {
      // Plank through both hands, sticking out well past the lead hand
      const d = aim;
      const grip = frontFist(pose, facing, d);
      ctx.beginPath();
      ctx.moveTo(grip.x - d.x * 22, grip.y - d.y * 22);
      ctx.lineTo(grip.x + d.x * 30, grip.y + d.y * 30);
      ctx.strokeStyle = '#05050c';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#b8875a';
      ctx.shadowColor = '#ffb347';
      ctx.shadowBlur = 6;
      ctx.lineWidth = 6;
      ctx.stroke();
      if (pose.bladeSlash) spillAt = { x: grip.x + d.x * 30, y: grip.y + d.y * 30 };
    }
    // The gourd in his rear hand: tipped to his lips, or hanging by its neck
    const atMouth = rear.hand.y < pose.chest.y - 6;
    const down = atMouth ? { x: -facing * 0.6, y: -0.8 } : { x: 0, y: 1 };
    drawGourd(ctx, rear.hand, down, 1, color);
  }
  // Spilled drops of wine on the big swings
  if (spillAt && pose.bladeSlash) {
    ctx.fillStyle = '#ffcf7a';
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 8;
    for (const [ox, oy, r] of [
      [4, -6, 2.4],
      [-6, -3, 1.8],
      [8, 4, 1.6],
    ]) {
      ctx.beginPath();
      ctx.arc(spillAt.x + ox * facing, spillAt.y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Where the Pro Wrestler's championship belt floats in his top-level form: high above his head, bobbing. */
export function championBelt(pose: SkeletonPose, time: number) {
  return {
    x: pose.head.x,
    y: pose.head.y - 34 + Math.sin(time * 3) * 3,
    halfWidth: 30,
  };
}

/** A gold championship belt plate with black straps either side, centred on (x, y). */
function drawBeltPlate(ctx: Ctx, x: number, y: number, scale: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // Straps
  ctx.fillStyle = '#111118';
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 0.8;
  ctx.fillRect(-15, -2.6, 30, 5.2);
  ctx.strokeRect(-15, -2.6, 30, 5.2);
  // Big gold plate, with a ruby in the middle
  ctx.fillStyle = '#ffc23a';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.4;
  ctx.shadowColor = '#ffb000';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.ellipse(0, 0, 7.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe9a0';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * 10.5, 0, 2.6, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff2a3d';
  ctx.beginPath();
  ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The Pro Wrestler's top-level form: a bright spotlight beaming down on him
 * from above, and the gold championship belt floating high over his head.
 */
function drawChampionSpotlight(ctx: Ctx, pose: SkeletonPose, time: number) {
  const x = pose.pelvis.x;
  ctx.save();
  // The spotlight cone, from a point far above down to a pool on the floor
  const g = ctx.createLinearGradient(0, -230, 0, 68);
  g.addColorStop(0, 'rgba(255, 250, 225, 0.05)');
  g.addColorStop(1, 'rgba(255, 250, 225, 0.32)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 12, -230);
  ctx.lineTo(x + 12, -230);
  ctx.lineTo(x + 54, 68);
  ctx.lineTo(x - 54, 68);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 250, 225, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x, 68, 54, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The belt, held aloft over his head
  const belt = championBelt(pose, time);
  if (propReady('championBelt')) drawProp(ctx, 'championBelt', belt.x, belt.y, belt.halfWidth * 2.2);
  else drawBeltPlate(ctx, belt.x, belt.y, belt.halfWidth / 15);
}

/**
 * The Pro Wrestler: a red singlet with one strap over the shoulder, the
 * championship belt round his waist, a headband and taped wrists. Every hit
 * flicks a few drops of sweat off him.
 */
function drawWrestlerOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  const along = (t: number, side: number) => ({
    x: c.x + sx * t + nx * side,
    y: c.y + sy * t + ny * side,
  });
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Singlet: from mid-chest to the hips
  const a = along(0.35, 9);
  const b = along(0.35, -9);
  const d = along(1.08, -7);
  const e = along(1.08, 7);
  ctx.fillStyle = '#b3122a';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = '#ff3355';
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.lineTo(d.x, d.y);
  ctx.lineTo(e.x, e.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // One strap up over the front shoulder
  ctx.strokeStyle = '#b3122a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const strapFrom = facing > 0 ? a : b;
  ctx.moveTo(strapFrom.x, strapFrom.y);
  ctx.lineTo(pose.leftShoulder.x, pose.leftShoulder.y);
  ctx.stroke();
  // The championship belt round his waist
  ctx.shadowBlur = 0;
  const waist = along(0.86, 0);
  ctx.save();
  ctx.translate(waist.x, waist.y);
  ctx.rotate(Math.atan2(ny, nx) - Math.PI / 2);
  drawBeltPlate(ctx, 0, 0, 0.62);
  ctx.restore();
  // Headband
  const h = pose.head;
  ctx.strokeStyle = '#ff3355';
  ctx.shadowColor = '#ff3355';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(h.x, h.y, 9.3, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(h.x - facing * 8, h.y - 3);
  ctx.lineTo(h.x - facing * 15, h.y + 2);
  ctx.moveTo(h.x - facing * 8, h.y - 3);
  ctx.lineTo(h.x - facing * 14, h.y + 6);
  ctx.stroke();
  // White tape round both wrists
  ctx.strokeStyle = '#f4f4f8';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 4;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (const [hand, elbow] of [
    [pose.leftHand, pose.leftElbow],
    [pose.rightHand, pose.rightElbow],
  ] as const) {
    const dx = hand.x - elbow.x;
    const dy = hand.y - elbow.y;
    const l = Math.hypot(dx, dy) || 1;
    ctx.moveTo(hand.x - (dx / l) * 6, hand.y - (dy / l) * 6);
    ctx.lineTo(hand.x - (dx / l) * 2, hand.y - (dy / l) * 2);
  }
  ctx.stroke();
  ctx.restore();
  drawWrestlerSweat(ctx, pose, facing);
}

/** Sweat flying off the Pro Wrestler's head on every hit */
function drawWrestlerSweat(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const h = pose.head;
  ctx.save();
  if (pose.bladeSlash) {
    ctx.fillStyle = '#a8e6ff';
    ctx.shadowColor = '#a8e6ff';
    ctx.shadowBlur = 6;
    for (const [ox, oy, r] of [
      [-12, -10, 1.8],
      [-17, -2, 1.4],
      [-8, -16, 1.3],
    ]) {
      ctx.beginPath();
      ctx.ellipse(h.x + ox * facing, h.y + oy, r * 0.75, r * 1.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A folding steel chair, folded flat, gripped in both hands and swung seat-first. */
/** A frozen side of beef hanging from a hook in front of him; it swings away when punched. */
function drawSideOfBeef(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const hit = !!pose.bladeSlash;
  const top = { x: pose.pelvis.x + facing * 40, y: pose.head.y - 34 };
  ctx.save();
  ctx.translate(top.x, top.y);
  ctx.rotate(hit ? facing * -0.22 : 0);
  if (propReady('sideOfBeef')) {
    // Gemini's side of beef on its hook, hung from a chain up out of view (no wider than the slab was, so it keeps
    // clear of the timing circle)
    ctx.strokeStyle = '#8a90a6';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -60);
    ctx.lineTo(0, -22);
    ctx.stroke();
    drawPropAt(ctx, 'sideOfBeef', 0, -22, 0.22, 0, facing < 0);
    ctx.restore();
    return;
  }
  // The chain up out of view
  ctx.strokeStyle = '#8a90a6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(0, 6);
  ctx.stroke();
  // The slab: a long rounded wedge of red meat with a white fat edge
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-9, 6);
  ctx.quadraticCurveTo(-16, 40, -11, 82);
  ctx.quadraticCurveTo(0, 92, 11, 82);
  ctx.quadraticCurveTo(16, 40, 9, 6);
  ctx.closePath();
  ctx.fillStyle = '#b8323a';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = '#ffd9d4';
  ctx.shadowColor = '#ff4a3d';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Marbling: a few curved streaks of fat
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#f4c6c0';
  ctx.lineWidth = 1.2;
  for (const y of [24, 44, 64]) {
    ctx.beginPath();
    ctx.moveTo(-8, y);
    ctx.quadraticCurveTo(0, y + 6, 8, y - 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** A skipping rope held in both hands, its loop swung up over the head or down under the feet. */
function drawSkippingRope(ctx: Ctx, pose: SkeletonPose) {
  const a = pose.leftHand;
  const b = pose.rightHand;
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const apexY = pose.prop === 'ropeOver' ? pose.head.y - 28 : Math.max(pose.leftFoot.y, pose.rightFoot.y) + 5;
  // A quadratic curve through the apex: its control point sits twice as far out
  const control = { x: mid.x, y: 2 * apexY - mid.y };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(control.x, control.y, b.x, b.y);
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#ffe9e6';
  ctx.shadowColor = '#ff4a3d';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawSteelChair(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, d: Point2D) {
  const grip = frontFist(pose, facing, d);
  const n = { x: -d.y, y: d.x };
  const base = { x: grip.x + d.x * 2, y: grip.y + d.y * 2 };
  const corner = (along: number, across: number) => ({
    x: base.x + d.x * along + n.x * across,
    y: base.y + d.y * along + n.y * across,
  });
  ctx.save();
  ctx.lineJoin = 'round';
  // The folded seat and back: one flat slab of steel
  const pts = [corner(0, -6), corner(28, -6), corner(28, 6), corner(0, 6)];
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const q of pts.slice(1)) ctx.lineTo(q.x, q.y);
  ctx.closePath();
  ctx.fillStyle = '#9aa3b8';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = '#e6eaf7';
  ctx.shadowColor = '#c8d2ff';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Folded legs along the back edge
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#5a6278';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const l1 = corner(4, 2);
  const l2 = corner(26, 2);
  ctx.moveTo(l1.x, l1.y);
  ctx.lineTo(l2.x, l2.y);
  ctx.stroke();
  ctx.restore();
}

/**
 * The feathers of the White Swan's swan tutu (her top-level form): two
 * layers fanned out round her hips, each feather's base and tip. They
 * flutter gently with time.
 */
export function swanTutuFeathers(pose: SkeletonPose, time: number) {
  const c = pose.chest;
  const p = pose.pelvis;
  // Along the spine (down) and across the hips
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const down = { x: sx / sl, y: sy / sl };
  const across = { x: -down.y, y: down.x };
  const centre = { x: p.x - down.x * 3, y: p.y - down.y * 3 };
  const feathers: { base: Point2D; tip: Point2D; layer: number }[] = [];
  for (const [layer, count, length] of [
    [0, 13, 36],
    [1, 11, 24],
  ] as const) {
    for (let i = 0; i < count; i++) {
      // Spread from one side across to the other, sweeping slightly down
      const u = (i / (count - 1)) * 2 - 1;
      const flutter = Math.sin(time * 6 + i * 1.7 + layer) * 3;
      const dirX = across.x * u * 1.0 + down.x * (0.35 + 0.25 * (1 - Math.abs(u)));
      const dirY = across.y * u * 1.0 + down.y * (0.35 + 0.25 * (1 - Math.abs(u)));
      const dl = Math.hypot(dirX, dirY) || 1;
      const base = {
        x: centre.x + across.x * u * 5,
        y: centre.y + across.y * u * 5,
      };
      feathers.push({
        base,
        tip: {
          x: base.x + (dirX / dl) * length + across.x * flutter,
          y: base.y + (dirY / dl) * length + across.y * flutter,
        },
        layer,
      });
    }
  }
  return feathers;
}

/** One feather: a long pointed leaf from base to tip, with a quill down the middle. */
function drawFeather(ctx: Ctx, base: Point2D, tip: Point2D, width: number) {
  const dx = tip.x - base.x;
  const dy = tip.y - base.y;
  const l = Math.hypot(dx, dy) || 1;
  const n = { x: -dy / l, y: dx / l };
  const mid = { x: base.x + dx * 0.45, y: base.y + dy * 0.45 };
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.quadraticCurveTo(mid.x + n.x * width, mid.y + n.y * width, tip.x, tip.y);
  ctx.quadraticCurveTo(mid.x - n.x * width, mid.y - n.y * width, base.x, base.y);
  ctx.fill();
  ctx.stroke();
}

/**
 * The White Swan: a hair bun and pointe shoes with crossed ribbons, and
 * a pink tutu, which in her top-level form becomes a huge swan tutu of white
 * feathers with a feather crown. She kicks up a puff of dust when she lands
 * in a deep plié.
 */
function drawBallerinaOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1, time: number, art = false) {
  const c = pose.chest;
  const p = pose.pelvis;
  const h = pose.head;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (art) {
    // Drawn from Gemini's art: her tutu, bun and pointe shoes are in it. Her top form puts Gemini's swan tutu over
    // the pink one and its crown on her head.
    if (tier.ascended && propReady('swanTutu') && propReady('swanCrown')) {
      const sx = p.x - c.x;
      const sy = p.y - c.y;
      const sl = Math.hypot(sx, sy) || 1;
      const tilt = Math.atan2(sy, sx) - Math.PI / 2;
      const flutter = Math.sin(time * 6) * 0.03;
      drawPropAt(ctx, 'swanTutu', p.x - (sx / sl) * 3, p.y - (sy / sl) * 3, 0.35, tilt + flutter, facing < 0);
      const ux = h.x - c.x;
      const uy = h.y - c.y;
      const ul = Math.hypot(ux, uy) || 1;
      drawPropAt(ctx, 'swanCrown', h.x + (ux / ul) * 12, h.y + (uy / ul) * 12, 0.2, Math.atan2(uy, ux) + Math.PI / 2, facing < 0);
    }
    drawPlieDust(ctx, pose);
    ctx.restore();
    return;
  }

  if (tier.ascended) {
    // Swan tutu: two layers of white feathers fanned round her hips
    const feathers = swanTutuFeathers(pose, time);
    ctx.shadowColor = '#cfe6ff';
    ctx.shadowBlur = 14;
    for (const layer of [0, 1]) {
      ctx.fillStyle = layer === 0 ? '#e9f1ff' : '#ffffff';
      ctx.strokeStyle = layer === 0 ? '#a9c4ef' : '#d6e4fb';
      ctx.lineWidth = 0.9;
      for (const f of feathers) if (f.layer === layer) drawFeather(ctx, f.base, f.tip, layer === 0 ? 5 : 4);
    }
    // Feather crown on top of her head
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#a9c4ef';
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
      const base = { x: h.x + Math.sin(a) * 8, y: h.y - Math.cos(a) * 8 };
      drawFeather(ctx, base, { x: h.x + Math.sin(a) * 17, y: h.y - Math.cos(a) * 17 }, 2.2);
    }
  } else {
    // Pink tutu: a short stiff disc of net round the hips
    const sx = p.x - c.x;
    const sy = p.y - c.y;
    const angle = Math.atan2(sy, sx) - Math.PI / 2;
    ctx.save();
    ctx.translate(p.x - (sx / (Math.hypot(sx, sy) || 1)) * 3, p.y - (sy / (Math.hypot(sx, sy) || 1)) * 3);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255, 143, 209, 0.75)';
    ctx.strokeStyle = '#ffc6e8';
    ctx.shadowColor = '#ff8fd1';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Pleats of net
    ctx.shadowBlur = 0;
    ctx.beginPath();
    for (let i = -3; i <= 3; i++) {
      ctx.moveTo(i * 2, 0);
      ctx.lineTo(i * 5.6, 5);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Hair in a neat bun at the back of the head
  ctx.shadowBlur = 4;
  ctx.shadowColor = tier.color;
  ctx.fillStyle = '#2a1a14';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(h.x - facing * 0.5, h.y - 1, 9.6, Math.PI * 1.1, Math.PI * 1.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(h.x - facing * 8, h.y - 6, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pointe shoes: pink ribbons criss-crossed up the ankles
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ff8fd1';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const [knee, foot] of [
    [pose.leftKnee, pose.leftFoot],
    [pose.rightKnee, pose.rightFoot],
  ] as const) {
    const dx = knee.x - foot.x;
    const dy = knee.y - foot.y;
    const l = Math.hypot(dx, dy) || 1;
    const u = { x: dx / l, y: dy / l };
    const n = { x: -u.y, y: u.x };
    for (const [a, b] of [
      [2, 7],
      [7, 2],
    ]) {
      ctx.moveTo(foot.x + u.x * a + n.x * 2.4, foot.y + u.y * a + n.y * 2.4);
      ctx.lineTo(foot.x + u.x * b - n.x * 2.4, foot.y + u.y * b - n.y * 2.4);
    }
  }
  ctx.stroke();
  drawPlieDust(ctx, pose);
  ctx.restore();
}

/** A puff of dust as the White Swan lands in a deep plié, both feet down */
function drawPlieDust(ctx: Ctx, pose: SkeletonPose) {
  const p = pose.pelvis;
  ctx.save();
  if (p.y >= 22 && pose.leftFoot.y > 67 && pose.rightFoot.y > 67) {
    ctx.fillStyle = 'rgba(230, 220, 240, 0.35)';
    for (const foot of [pose.leftFoot, pose.rightFoot]) {
      for (const [ox, oy, r] of [
        [-5, -2, 3.5],
        [0, -4, 4.5],
        [5, -2, 3.5],
      ]) {
        ctx.beginPath();
        ctx.arc(foot.x + ox, foot.y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

/** Spin blur: soft pink swoosh rings round the body during a turn (the White Swan and the Disco King). */
function drawSpinBlur(ctx: Ctx, pose: SkeletonPose) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 143, 209, 0.55)';
  ctx.shadowColor = '#ff8fd1';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2;
  for (const [y, rx] of [
    [pose.chest.y + 2, 22],
    [pose.pelvis.y + 4, 26],
  ]) {
    ctx.beginPath();
    ctx.ellipse(pose.pelvis.x, y, rx, 5, 0, Math.PI * 0.15, Math.PI * 1.1);
    ctx.stroke();
  }
  ctx.restore();
}

/** How much longer the White Swan's arms are drawn than the standard skeleton's. */
export const BALLERINA_ARM_SCALE = 1.3;

/**
 * The White Swan has long dancer's arms. The skeleton (and so every
 * pose, blend and timing) keeps the standard arm length; only the drawing
 * stretches each arm out from its shoulder. With standard arms, hands joined
 * above her head sat right on top of it, as if she were holding her head;
 * stretched, they meet well clear of it and the elbows loop out wide.
 */
export function ballerinaArms(pose: SkeletonPose): SkeletonPose {
  const stretch = (shoulder: Point2D, p: Point2D) => ({
    x: shoulder.x + (p.x - shoulder.x) * BALLERINA_ARM_SCALE,
    y: shoulder.y + (p.y - shoulder.y) * BALLERINA_ARM_SCALE,
  });
  return {
    ...pose,
    leftElbow: stretch(pose.leftShoulder, pose.leftElbow),
    leftHand: stretch(pose.leftShoulder, pose.leftHand),
    rightElbow: stretch(pose.rightShoulder, pose.rightElbow),
    rightHand: stretch(pose.rightShoulder, pose.rightHand),
  };
}

/** The katana's blade length past her hand. */
const KATANA = 40;
/** How far down the hilt her rear fist sits from her front one */
const BRIDE_REAR_FIST = 8.5;

/**
 * How far her katana is tipped up from her forearm (radians), the way a sword sits in a fist: the hilt then runs down
 * and back from the fist, below her forearm, where her other fist holds it (laid along the forearm, the black hilt lay
 * on her sleeve like a slab and her other fist ended up under her arm).
 */
const KATANA_TILT = BRIDE_BLADE_TILT;

/**
 * Both her hands are on the hilt in this pose (her moves put the rear hand there, see theBride.ts): only then is the
 * blade tipped up and her rear fist moved onto it. In her tier 4 quick draw she holds it in one hand, the other at her hip.
 */
function brideTwoHands(pose: SkeletonPose, facing: 1 | -1): boolean {
  return brideRearFistOff(pose, facing) < 8;
}
/** How far her rear hand is from the hilt */
function brideRearFistOff(pose: SkeletonPose, facing: 1 | -1): number {
  const { lead, rear } = arms(pose, facing);
  const f = weaponAt(lead.hand, lead.elbow, 1).dir;
  return Math.hypot(rear.hand.x - (lead.hand.x - f.x * BRIDE_GRIP), rear.hand.y - (lead.hand.y - f.y * BRIDE_GRIP));
}

/** Her katana's direction (from the hilt toward the tip) for a fist at `hand` on a forearm from `elbow`: tipped up by `tilt`. */
function katanaDir(hand: Point2D, elbow: Point2D, facing: 1 | -1, tilt = KATANA_TILT): Point2D {
  const f = weaponAt(hand, elbow, 1).dir;
  const a = -tilt * facing;
  return { x: f.x * Math.cos(a) - f.y * Math.sin(a), y: f.x * Math.sin(a) + f.y * Math.cos(a) };
}

/** Where the tip of The Bride's katana is (tipped up from her lead forearm). */
export function katanaTip(pose: SkeletonPose, facing: 1 | -1): Point2D {
  const { lead } = arms(pose, facing);
  // (one hand or two, her sword hand holds the blade at the same angle)
  const d = katanaDir(lead.hand, lead.elbow, facing);
  return { x: lead.hand.x + d.x * BRIDE_BLADE_REACH, y: lead.hand.y + d.y * BRIDE_BLADE_REACH };
}

/** How far the drawn blade's tip is past her front fist: her fists are held in closer than the move's, so it is longer than KATANA */
const KATANA_DRAWN = 60;
/**
 * Her katana gripped at `hand` (the middle of her front fist): the black wrapped hilt back through both fists, its end
 * showing behind them, the gold guard just past the fist, and the blade as Gemini drew it: a curved white-hot blade with
 * a slanted point and a neon outline in the tier's colour.
 */
function drawKatana(ctx: Ctx, hand: Point2D, elbow: Point2D, facing: 1 | -1, tilt = KATANA_TILT, color = '#00f3ff') {
  const d = katanaDir(hand, elbow, facing, tilt);
  // (toward the cutting edge: under a blade that points ahead)
  const n = { x: -d.y * facing, y: d.x * facing };
  const at = (along: number, side: number) => ({ x: hand.x + d.x * along + n.x * side, y: hand.y + d.y * along + n.y * side });
  const line = (from: Point2D, to: Point2D, width: number, stroke: string) => {
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.lineWidth = width;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The hilt, long enough to show past both fists: black, with a gold line round it so it shows on the dark stages
  line(at(-14, 0), at(4, 0), 4.6, '#e0a81c');
  line(at(-13.6, 0), at(4, 0), 2.6, '#14100a');
  // The blade: it curves up toward its point
  const start = 7;
  const bow = (t: number) => 2.4 * Math.sin(Math.PI * t) - 1.2 * t;
  const steps = 16;
  const blade = (side: number, t: number) => at(start + (KATANA_DRAWN - start) * t, bow(t) + side);
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const p = blade(-1.5, i / steps);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  for (let i = steps; i >= 0; i--) {
    const p = blade(1.5, (i / steps) * 0.93);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#f4fbff';
  ctx.fill();
  // The guard
  line(at(5.8, -4.2), at(5.8, 4.2), 3, '#ffc21f');
  ctx.restore();
}

/** How far the middle of her fist (Gemini's art) is past her wrist joint, along her forearm: where she grips the hilt */
const FIST = 4.6;

/** The middle of the fist on a forearm from `elbow` to the wrist `hand` */
function fistAt(hand: Point2D, elbow: Point2D): Point2D {
  const f = weaponAt(hand, elbow, 1).dir;
  return { x: hand.x + f.x * FIST, y: hand.y + f.y * FIST };
}

/**
 * The Bride's top-level form: a storm of cherry blossom petals whirling
 * round her in a wide ring. Petals behind her are drawn first, the ones
 * passing in front after her body.
 */
export function blossomStorm(pose: SkeletonPose, time: number) {
  // Kept sparse and slow so it reads as a calm drift, not clutter
  const count = 14;
  return Array.from({ length: count }, (_, i) => {
    const a = time * 0.7 + (i / count) * Math.PI * 2;
    const ring = 56 + (i % 2) * 12;
    const rise = ((i * 37) % 80) - 55 + Math.sin(time * 1.2 + i) * 4;
    return {
      x: pose.chest.x + Math.cos(a) * ring,
      y: pose.chest.y + rise,
      front: Math.sin(a) > 0.6,
      spin: time * 1.5 + i,
    };
  });
}

function drawBlossomStorm(ctx: Ctx, pose: SkeletonPose, time: number, layer: 'back' | 'front') {
  ctx.save();
  ctx.shadowColor = '#ff9fcf';
  ctx.shadowBlur = 4;
  for (const p of blossomStorm(pose, time)) {
    if (p.front !== (layer === 'front')) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.spin);
    if (propReady('petal')) {
      // Gemini's petal
      ctx.globalAlpha *= layer === 'front' ? 0.9 : 0.55;
      drawProp(ctx, 'petal', 0, 0, 8);
      ctx.restore();
      continue;
    }
    ctx.fillStyle = layer === 'front' ? 'rgba(255, 194, 224, 0.85)' : 'rgba(255, 170, 210, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 4, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** In her top-level form she wears a yellow full-face motorcycle helmet, a dark visor toward the enemy. */
function drawBrideHelmet(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const h = pose.head;
  ctx.save();
  ctx.fillStyle = '#ffd400';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.8;
  ctx.shadowColor = '#ffe14f';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(h.x, h.y, 12.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // The visor: a dark band across the front of the face
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#14141c';
  ctx.beginPath();
  ctx.moveTo(h.x + facing * 12, h.y - 4);
  ctx.quadraticCurveTo(h.x + facing * 4, h.y - 7, h.x - facing * 1, h.y - 4);
  ctx.lineTo(h.x - facing * 1, h.y + 4);
  ctx.quadraticCurveTo(h.x + facing * 5, h.y + 6, h.x + facing * 11.5, h.y + 4);
  ctx.closePath();
  ctx.fill();
  // A black stripe over the crown, front to back
  ctx.strokeStyle = '#111116';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(h.x, h.y, 12.5, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

/** Two bones l1, l2 from `from` reaching toward `to` (as far as they can): the hand and the elbow, bent on the lower side. */
/** `side`: which way he faces, for an elbow that always bends the same way (under a forward reach, in front of a raised one); without it, it is the lower of the two */
function reachTwoBones(from: Point2D, to: Point2D, l1: number, l2: number, side?: 1 | -1) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy) || 1;
  const reach = Math.min(dist, l1 + l2 - 0.01);
  const ux = dx / dist;
  const uy = dy / dist;
  const hand = { x: from.x + ux * reach, y: from.y + uy * reach };
  const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const ex = from.x + ux * along;
  const ey = from.y + uy * along;
  const e1 = { x: ex - uy * off, y: ey + ux * off };
  const e2 = { x: ex + uy * off, y: ey - ux * off };
  if (side) return { hand, elbow: side > 0 ? e1 : e2 };
  return { hand, elbow: e1.y >= e2.y ? e1 : e2 };
}

/**
 * The katana's blade out of the guard of her near sword hand, along its hilt, drawn like Gemini's art: a glowing neon
 * outline in the tier's colour, a dark ink line, and the steel with a bright edge.
 */
function drawBrideBlade(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, color: string) {
  const lead = heroDrawnArm('bride', pose, facing, 'near');
  if (!lead) return;
  const angle = Math.atan2(lead.hand.y - lead.elbow.y, lead.hand.x - lead.elbow.x);
  const grip = heroPiecePoint('bride', 'swordHand', lead.elbow, angle, facing, 'grip');
  const guard = heroPiecePoint('bride', 'swordHand', lead.elbow, angle, facing, 'guard');
  if (!grip || !guard) return;
  const l = Math.hypot(guard.x - grip.x, guard.y - grip.y) || 1;
  const d = { x: (guard.x - grip.x) / l, y: (guard.y - grip.y) / l };
  const n = { x: -d.y * facing, y: d.x * facing };
  const len = BRIDE_BLADE_LENGTH;
  const at = (t: number, side: number) => ({ x: guard.x + d.x * len * t + n.x * side, y: guard.y + d.y * len * t + n.y * side });
  // (a slightly curved blade: its back edge bows out, the cutting edge follows it to the point)
  const bow = (t: number) => 2.2 * Math.sin(Math.PI * t * 0.9);
  const path = () => {
    ctx.beginPath();
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const w = 1.3 * (1 - t * t * 0.55);
      const p = at(t, bow(t) + w);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const w = 1.3 * (1 - t * t * 0.55);
      const p = at(t, bow(t) - w * (t > 0.92 ? 0.2 : 1));
      ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  // The neon outline, glowing
  path();
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  // The ink line and the steel
  ctx.shadowBlur = 0;
  path();
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = '#c9d6e3';
  ctx.fill();
  // The bright cutting edge
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) {
    const t = (i / 12) * 0.95;
    const p = at(t, bow(t) - 0.55);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.restore();
}

/** How far her sword arm swings (radians, shoulder to fist, 0 straight ahead, down positive): up over her head, down in front */
const BRIDE_ARM_RANGE = { up: -1.75, down: 0.7 };
/** How far down the hilt her back fist grips behind her front one (world units) */
const BRIDE_FIST_WIDTH = 7;

/**
 * Both her hands on the katana. With Gemini's sword hands the sword is always in her near arm (facing left, the
 * mirrored pose's arms are swapped back, so her near fist is the lead one and is drawn over the other), and her far
 * arm is a twin of it: the same shape, hung from just below it (SHOULDERS in bride/joints.py), so a sliver of it shows
 * and its fist sits just behind the hilt. Without those pictures the rear hand reaches for the hilt behind the lead hand.
 */
/**
 * A fighter holding a weapon in both hands with Gemini's hand pieces (swordHand: the near forearm holding the weapon;
 * swordHandRear: the back of the far fist on it). The weapon is always in the near arm (facing left, the mirrored
 * pose's arms are swapped back, so the near fist is the lead one and is drawn over the other); that arm only swings
 * within `range` (radians, shoulder to fist, 0 straight ahead, down positive), turned back round the shoulder keeping
 * its bend. The far arm is a shorter twin of it: the same shoulder, the upper arm at the same angle, and its fist on the
 * weapon; its sleeves shrink to fit (their round ends and the hand keep their size), and its forearm is turned so its
 * bit of handle lies along the weapon's.
 */
export function twinArmsOnHandle(hero: string, skeleton: SkeletonPose, facing: 1 | -1, range: { up: number; down: number }, fistWidth: number, reach = false): SkeletonPose {
    const pose =
      facing > 0
        ? skeleton
        : { ...skeleton, leftShoulder: skeleton.rightShoulder, leftElbow: skeleton.rightElbow, leftHand: skeleton.rightHand, rightShoulder: skeleton.leftShoulder, rightElbow: skeleton.leftElbow, rightHand: skeleton.leftHand };
    const drawn = heroDrawnArm(hero, pose, facing, 'near');
    const far = heroDrawnArm(hero, pose, facing, 'far');
    if (!drawn || !far) return pose;
    // Her sword arm only swings between straight up over her head and down in front of her (range): an arm
    // the pose swings further is turned back to that limit round her shoulder, keeping its bend
    const S = drawn.shoulder;
    const f = facing > 0 ? 1 : -1;
    const a = Math.atan2(drawn.hand.y - S.y, (drawn.hand.x - S.x) * f);
    const turn = (Math.min(range.down, Math.max(range.up, a)) - a) * f;
    const spin = (q: Point2D) => {
      const x = q.x - S.x;
      const y = q.y - S.y;
      return { x: S.x + x * Math.cos(turn) - y * Math.sin(turn), y: S.y + x * Math.sin(turn) + y * Math.cos(turn) };
    };
    const elbow = spin(drawn.elbow);
    const hand = spin(drawn.hand);
    // Her far arm is a shorter twin of this one: the same shoulder, the upper arm at the same angle, and its fist
    // (Gemini's back-of-hand piece, swordHandRear) on the hilt a little behind the front fist, toward the pommel. Its
    // upper arm and forearm sleeves shrink to fit (their round ends and the hand keep their size), and its forearm is
    // turned so its bit of hilt lies along the front sword's hilt.
    const angle = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    // (where the inside fist goes on the front piece: its own 'rearGrip' and 'rearAlong' points (a second handle, Saw
    // Face's top handle), or a fist's width down the hilt from 'grip' toward 'pommel' (the Bride's katana))
    const own = !!HERO_PARTS[hero]?.swordHand?.points?.rearGrip;
    const from = own ? 'rearGrip' : 'grip';
    const toward = own ? 'rearAlong' : 'pommel';
    const step = own ? 0 : fistWidth;
    const grip = heroPiecePoint(hero, 'swordHand', elbow, angle, facing, from);
    const pommel = heroPiecePoint(hero, 'swordHand', elbow, angle, facing, toward);
    const O = { x: 0, y: 0 };
    const fg = heroPiecePoint(hero, 'swordHand', O, 0, facing, from);
    const fp = heroPiecePoint(hero, 'swordHand', O, 0, facing, toward);
    const rg = heroPiecePoint(hero, 'swordHandRear', O, 0, facing, 'grip');
    const rp = heroPiecePoint(hero, 'swordHandRear', O, 0, facing, 'pommel');
    const rh = heroPiecePoint(hero, 'swordHandRear', O, 0, facing, 'hand');
    if (!grip || !pommel || !fg || !fp || !rg || !rp || !rh) return { ...pose, leftElbow: elbow, leftHand: hand };
    const hilt = Math.hypot(pommel.x - grip.x, pommel.y - grip.y) || 1;
    const T = { x: grip.x + ((pommel.x - grip.x) / hilt) * step, y: grip.y + ((pommel.y - grip.y) / hilt) * step };
    // (the far forearm's direction: its hilt along the front hilt)
    const rearAngle = angle + Math.atan2(fp.y - fg.y, fp.x - fg.x) - Math.atan2(rp.y - rg.y, rp.x - rg.x);
    const c = Math.cos(rearAngle);
    const sn = Math.sin(rearAngle);
    // (its hand joint, so its grip lands on T: the grip's offset from the hand joint, turned with the forearm)
    const gx = rg.x - rh.x;
    const gy = rg.y - rh.y;
    const B = { x: T.x - (gx * c - gy * sn), y: T.y - (gx * sn + gy * c) };
    if (reach) {
      // (reach: the far arm bends at its elbow to reach a handle further out than the near fist (Saw Face's top
      // handle): its two pieces keep their lengths, both stretching evenly only if the handle is out of reach, and its
      // forearm turns to point where it goes, its fist on the handle)
      // (it hangs from its own shoulder where the body is drawn with one ('farShoulder'), else from the near one)
      const own = !!HERO_PARTS[hero]?.torso.farShoulder;
      const F = own ? far.shoulder : S;
      const L1 = own ? far.upper : Math.hypot(elbow.x - S.x, elbow.y - S.y);
      const L2 = Math.hypot(rh.x, rh.y);
      let th = rearAngle;
      let hand2 = B;
      let elb2 = elbow;
      for (let i = 0; i < 4; i++) {
        const ct = Math.cos(th);
        const st = Math.sin(th);
        hand2 = { x: T.x - (gx * ct - gy * st), y: T.y - (gx * st + gy * ct) };
        const d = Math.hypot(hand2.x - F.x, hand2.y - F.y) || 1;
        const ux = (hand2.x - F.x) / d;
        const uy = (hand2.y - F.y) / d;
        // (a rigid upper arm never stretches: out of reach, only his forearm does)
        if (d >= L1 + L2 && own) elb2 = { x: F.x + ux * L1, y: F.y + uy * L1 };
        else if (d >= L1 + L2) elb2 = { x: F.x + ux * d * (L1 / (L1 + L2)), y: F.y + uy * d * (L1 / (L1 + L2)) };
        else {
          const along = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
          const off = Math.sqrt(Math.max(0, L1 * L1 - along * along));
          elb2 = { x: F.x + ux * along - uy * off * facing, y: F.y + uy * along + ux * off * facing };
        }
        th = Math.atan2(hand2.y - elb2.y, hand2.x - elb2.x);
      }
      return { ...pose, leftElbow: elbow, leftHand: hand, rightShoulder: F, rightElbow: elb2, rightHand: hand2 };
    }
    // (its elbow on the upper arm's line from the shoulder, where the forearm's line back from B meets it)
    const U = { x: elbow.x - S.x, y: elbow.y - S.y };
    const det = U.x * sn - U.y * c;
    let k1 = Math.abs(det) > 1e-6 ? ((B.x - S.x) * sn - (B.y - S.y) * c) / det : 0.8;
    k1 = Math.min(1, Math.max(0.55, k1));
    const E = { x: S.x + U.x * k1, y: S.y + U.y * k1 };
    return { ...pose, leftElbow: elbow, leftHand: hand, rightShoulder: S, rightElbow: E, rightHand: B };
}

/**
 * A two-handed weapon in a drawn fighter's hands: the far fist where the pose's lead fist is, and the near fist on the
 * same handle `gap` behind it, so both show whichever way he faces. `forward`: how far ahead of him a weapon pointing
 * straight up is held, clear of his face. Both arms keep their drawn length. Undefined until
 * the drawings load.
 */
function bothHandsOn(hero: HeroId, skeleton: SkeletonPose, facing: 1 | -1, aim: (fist: Point2D, elbow: Point2D) => Point2D, gap: number, forward = 0): SkeletonPose | undefined {
  const near = heroDrawnArm(hero, skeleton, facing, 'near');
  const far = heroDrawnArm(hero, skeleton, facing, 'far');
  if (!near || !far) return undefined;
  const lead = facing > 0 ? near : far;
  const l = Math.hypot(lead.hand.x - lead.elbow.x, lead.hand.y - lead.elbow.y) || 1;
  const fist = { x: lead.elbow.x + ((lead.hand.x - lead.elbow.x) / l) * lead.fore, y: lead.elbow.y + ((lead.hand.y - lead.elbow.y) / l) * lead.fore };
  const dir = aim(fist, lead.elbow);
  const front = reachTwoBones(far.shoulder, { x: fist.x + facing * forward * Math.abs(dir.y), y: fist.y }, far.upper, far.fore, facing);
  const back = reachTwoBones(near.shoulder, { x: front.hand.x - dir.x * gap, y: front.hand.y - dir.y * gap }, near.upper, near.fore, facing);
  return { ...skeleton, leftElbow: back.elbow, leftHand: back.hand, rightElbow: front.elbow, rightHand: front.hand };
}

/** A pose from bothHandsOn with its lead arm along the handle, for drawing the weapon held there */
function alongHandle(pose: SkeletonPose, facing: 1 | -1): SkeletonPose {
  return facing > 0 ? { ...pose, leftElbow: pose.leftHand, leftHand: pose.rightHand } : { ...pose, rightElbow: pose.leftHand };
}

/**
 * The Bride's katana held in both her drawn hands the way a swordswoman does: arms out in front of her, her near fist
 * right behind the guard and her far fist at the end of the hilt, both low in front of her with the blade up at the
 * enemy. They come up level and go right out as the blade levels off (a thrust), and up over her head with a raised
 * sword. The blade points where the move points it.
 */
function brideHeld(skeleton: SkeletonPose, facing: 1 | -1, tilt: number): SkeletonPose | undefined {
  const near = heroDrawnArm('bride', skeleton, facing, 'near');
  const far = heroDrawnArm('bride', skeleton, facing, 'far');
  if (!near || !far) return undefined;
  const { lead } = arms(skeleton, facing);
  const dir = katanaDir(lead.hand, lead.elbow, facing, tilt);
  const ease = (lo: number, hi: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
  };
  const rise = Math.asin(Math.max(-1, Math.min(1, -dir.y)));
  // Her fists, seen from her shoulder: how far below level (radians) and how far out (of her arm's length)
  const sloped = ease(0.1, 0.6, Math.abs(rise));
  const angle = -0.2 - 0.42 * sloped;
  const out = (near.upper + near.fore) * (0.94 - 0.1 * sloped);
  const held = { x: near.shoulder.x + facing * Math.cos(angle) * out, y: near.shoulder.y - Math.sin(angle) * out };
  // (a sword raised over her head, or pointing behind her at her hip, stays where the move holds it)
  const high = ease(4, 14, near.shoulder.y - lead.hand.y);
  const ahead = ease(-0.1, 0.35, dir.x * facing) * (1 - high * ease(0.5, 1, rise));
  const at = { x: lead.hand.x + (held.x - lead.hand.x) * ahead, y: lead.hand.y + (held.y - lead.hand.y) * ahead };
  // (each fist reaches as far as its own arm lets it: the far one leads if it is the shorter)
  let front = reachTwoBones(near.shoulder, at, near.upper, near.fore, facing);
  let back = front;
  for (let i = 0; i < 3; i++) {
    back = reachTwoBones(far.shoulder, { x: front.hand.x - dir.x * BRIDE_REAR_FIST, y: front.hand.y - dir.y * BRIDE_REAR_FIST }, far.upper, far.fore, facing);
    front = reachTwoBones(near.shoulder, { x: back.hand.x + dir.x * BRIDE_REAR_FIST, y: back.hand.y + dir.y * BRIDE_REAR_FIST }, near.upper, near.fore, facing);
  }
  // (each elbow hangs under its arm; as a fist swings past below or above her shoulder it comes round over a few frames)
  const hang = (arm: NonNullable<typeof near>, reach: { hand: Point2D; elbow: Point2D }) => {
    const low = reachTwoBones(arm.shoulder, reach.hand, arm.upper, arm.fore, facing > 0 ? -1 : 1);
    const ahead = (weaponAt(reach.hand, arm.shoulder, 1).dir.x * facing + 0.12) / 0.12;
    const t = 1 - ease(0, 1, ahead);
    return t <= 0 ? reach : turnArm(arm.shoulder, arm.upper, arm.fore, reach, low, t);
  };
  const n = hang(near, front);
  const f = hang(far, back);
  return { ...skeleton, leftElbow: n.elbow, leftHand: n.hand, rightElbow: f.elbow, rightHand: f.hand };
}

export function brideTwoHanded(skeleton: SkeletonPose, facing: 1 | -1): SkeletonPose {
  if (heroSwordHandsReady('bride')) return twinArmsOnHandle('bride', skeleton, facing, BRIDE_ARM_RANGE, BRIDE_FIST_WIDTH);
  // (drawn, both her hands are always on the sword; in her quick draw the blade runs on along her forearm)
  const two = brideTwoHands(skeleton, facing);
  const held = brideHeld(skeleton, facing, KATANA_TILT * (1 - smooth(8, 18, brideRearFistOff(skeleton, facing))));
  if (held) return held;
  if (!two) return skeleton;
  // (with her own drawn arms: her rear fist reaches the hilt just behind her front fist, both arms keeping their length)
  const { lead: leadArm } = arms(skeleton, facing);
  const blade = weaponAt(leadArm.hand, leadArm.elbow, KATANA);
  const grip = { x: leadArm.hand.x - blade.dir.x * 6, y: leadArm.hand.y - blade.dir.y * 6 };
  const shoulder = facing > 0 ? skeleton.rightShoulder : skeleton.leftShoulder;
  const { hand, elbow } = reachTwoBones(shoulder, grip, 21, 21);
  return facing > 0 ? { ...skeleton, rightElbow: elbow, rightHand: hand } : { ...skeleton, leftElbow: elbow, leftHand: hand };
}

/** Gemini's ponytail, hung from her hair tie on her head and swinging. Its picture is the same size as her head's. */
function drawPonytailSprite(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, color: string) {
  drawAtHeadPoint(ctx, 'bride', pose, facing, 'ponytail', () => {
    // (drawn streaming out behind her: hung lower here, and a little shorter)
    ctx.rotate(-0.42 + Math.sin(time * 5) * 0.11 + Math.sin(time * 1.7) * 0.05);
    drawPropAt(ctx, 'ponytail', 0, 0, 0.78, 0, false, 0, color);
  });
}

/** Her long blonde ponytail, tied high and swinging out behind her head. */
function drawPonytail(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number) {
  const h = pose.head;
  const back = -facing;
  const swing = Math.sin(time * 6) * 4;
  const tie = { x: h.x + back * 8, y: h.y - 5 };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f2d36b';
  ctx.shadowColor = '#ffe14f';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(tie.x, tie.y);
  ctx.quadraticCurveTo(tie.x + back * 14, tie.y + 2 + swing, tie.x + back * 12, tie.y + 26 + swing);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tie.x + back * 12, tie.y + 24 + swing);
  ctx.lineTo(tie.x + back * 9, tie.y + 34 + swing);
  ctx.stroke();
  ctx.restore();
}

/**
 * The Bride: a bright yellow jumpsuit with a black stripe down each side,
 * blonde hair over the top of her head, and the katana in her lead hand:
 * a long pale blade, a small gold guard and a black wrapped hilt.
 */
function drawBrideOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1, art = false) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!art) {
    // (Gemini's art wears her jumpsuit and hair)
    // Yellow jumpsuit over the torso
    ctx.fillStyle = '#ffd400';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = '#ffe14f';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 9.5, c.y + ny * 9.5);
    ctx.lineTo(c.x - nx * 9.5, c.y - ny * 9.5);
    ctx.lineTo(p.x - nx * 7.5, p.y - ny * 7.5);
    ctx.lineTo(p.x + nx * 7.5, p.y + ny * 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // The black stripe down the side, on down the lead leg
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#111116';
    ctx.lineWidth = 2.6;
    const lead = facing > 0 ? { knee: pose.leftKnee, foot: pose.leftFoot } : { knee: pose.rightKnee, foot: pose.rightFoot };
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 6 * facing, c.y + ny * 6 * facing);
    ctx.lineTo(p.x + nx * 5 * facing, p.y + ny * 5 * facing);
    ctx.lineTo(lead.knee.x, lead.knee.y);
    ctx.lineTo(lead.foot.x, lead.foot.y);
    ctx.stroke();
    // Blonde hair over the top of the head
    const h = pose.head;
    ctx.fillStyle = '#f2d36b';
    ctx.strokeStyle = tier.color;
    ctx.lineWidth = 1;
    ctx.shadowColor = '#ffe14f';
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.arc(h.x, h.y - 0.5, 10.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.lineTo(h.x + facing * 7, h.y - 3);
    ctx.lineTo(h.x - facing * 10, h.y + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // The katana in her lead hand (with Gemini's art it is drawn in among her arms instead, see drawFighterBody)
  if (!art) {
    const lead = arms(pose, facing).lead;
    drawKatana(ctx, lead.hand, lead.elbow, facing, brideTwoHands(pose, facing) ? KATANA_TILT : 0, tier.color);
  }
  ctx.restore();
}

/** Saw Face's chainsaw bar: it runs on from his lead hand (on the front handle) along the forearm. */
const SAW_BAR = 40;
/** How far past the pose's hand the bar's tip is drawn: Gemini's arms are shorter than the pose's (see TIP in heroMoves/sawFace.ts). */
const SAW_REACH = 17;
/** How far below the pose's line it is drawn (see DROP in heroMoves/sawFace.ts). */
const SAW_DROP = 6;

/** Where the tip of Saw Face's chainsaw bar is. */
export function sawBarTip(pose: SkeletonPose, facing: 1 | -1): Point2D {
  const { lead } = arms(pose, facing);
  const tip = weaponAt(lead.hand, lead.elbow, SAW_REACH).muzzle;
  return { x: tip.x, y: tip.y + SAW_DROP };
}

/** How far out from the middle Saw Face's meat hooks hang. */
const HOOK_X = 44;

/**
 * Saw Face's top-level form: two of the enemies he's cut down hang limp
 * from meat hooks, one each side of the middle, small and swaying on their
 * chains: whichever way he faces, one hangs behind him. They're plain neon
 * enemies (no blood), hung high, and part of the stage: a static
 * background, drawn behind the fight in world space, so they never turn,
 * lunge or step with him. They hang inside the strike lines (78 out), clear
 * of the timing circles that close in on them.
 */

export function meatHooks(time: number) {
  return [
    { color: '#ff1744', x: -HOOK_X, hookY: -46, phase: 0 },
    { color: '#d84dff', x: HOOK_X, hookY: -40, phase: 2.1 },
  ].map((h) => ({
    color: h.color,
    hook: { x: h.x, y: h.hookY },
    /** The chain runs up out of sight */
    chainTop: { x: h.x, y: h.hookY - 120 },
    sway: Math.sin(time * 1.4 + h.phase) * 0.07,
    scale: 0.6,
  }));
}

/**
 * A body hanging from a hook by its collar, at full size with the hook at
 * (0, 0): head slumped forward, arms and legs dangling loose. The
 * limbs keep the fighters' lengths (arms 21 + 21, legs 31 + 32).
 */
const HUNG: BodyJoints = {
  head: { x: 12, y: 0 },
  chest: { x: 0, y: 12 },
  pelvis: { x: 2, y: 42 },
  nearShoulder: { x: -3, y: 13 },
  nearElbow: { x: -9, y: 33 },
  nearHand: { x: -11, y: 54 },
  farShoulder: { x: 3, y: 13 },
  farElbow: { x: 10, y: 33 },
  farHand: { x: 12, y: 54 },
  nearHip: { x: 2, y: 42 },
  nearKnee: { x: -6, y: 72 },
  nearFoot: { x: -5, y: 104 },
  farHip: { x: 2, y: 42 },
  farKnee: { x: 9, y: 72 },
  farFoot: { x: 11, y: 104 },
};

export function drawMeatHooks(ctx: Ctx, time: number) {
  for (const h of meatHooks(time)) {
    ctx.save();
    ctx.lineCap = 'round';
    const gemini = propReady('meatHook');
    if (gemini) {
      // Gemini's chain and hook, swaying with the body (its chain kept to the inside, clear of the timing circles)
      ctx.translate(h.hook.x, h.hook.y);
      ctx.rotate(h.sway);
      drawPropAt(ctx, 'meatHook', 0, 0, (h.hook.y - h.chainTop.y) / HOOK_CHAIN, 0, h.hook.x > 0);
    }
    // The chain, a dashed steel line up out of sight
    if (!gemini) {
      ctx.strokeStyle = 'rgba(160, 166, 180, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(h.chainTop.x, h.chainTop.y);
      ctx.lineTo(h.hook.x, h.hook.y - 6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.translate(h.hook.x, h.hook.y);
      ctx.rotate(h.sway);
      // The hook: a steel J through the back of the collar
      ctx.strokeStyle = '#c9ced6';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 2);
      ctx.quadraticCurveTo(0, 7, 4, 6);
      ctx.stroke();
    }
    // The body, small and limp
    ctx.scale(h.scale, h.scale);
    drawNeonBody(ctx, HUNG, {
      color: h.color,
      glow: 10,
      shoulderHalf: 11,
      waistHalf: 6,
      limbScale: 1,
    });
    neonHead(ctx, HUNG.head, 9, { color: h.color, glow: 10 });
    // Cartoon X eyes: out cold
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const ex of [-1, 5]) {
      ctx.moveTo(HUNG.head.x + ex - 2, HUNG.head.y - 3);
      ctx.lineTo(HUNG.head.x + ex + 2, HUNG.head.y + 1);
      ctx.moveTo(HUNG.head.x + ex + 2, HUNG.head.y - 3);
      ctx.lineTo(HUNG.head.x + ex - 2, HUNG.head.y + 1);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Saw Face: a stitched-together mask with a dark eye hole and messy hair, a
 * white shirt and a dark tie under a grimy butcher's apron, and the
 * chainsaw in both hands: an orange engine with the rear handle, and a long
 * steel bar with its chain running round it.
 */
function drawSawFaceOutfit(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, art = false) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const down = { x: sx / sl, y: sy / sl };
  const nx = -down.y;
  const ny = down.x;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!art) {
    // (Gemini's art wears his shirt, apron and mask)
    // White shirt collar and a dark tie at the top of the chest
    ctx.fillStyle = '#e9e6dc';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 7, c.y + ny * 7 - 2);
    ctx.lineTo(c.x - nx * 7, c.y - ny * 7 - 2);
    ctx.lineTo(c.x + down.x * 7, c.y + down.y * 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5a1420';
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 1.6, c.y + ny * 1.6);
    ctx.lineTo(c.x - nx * 1.6, c.y - ny * 1.6);
    ctx.lineTo(c.x + down.x * 13 - nx * 2.4, c.y + down.y * 13 - ny * 2.4);
    ctx.lineTo(c.x + down.x * 16, c.y + down.y * 16);
    ctx.lineTo(c.x + down.x * 13 + nx * 2.4, c.y + down.y * 13 + ny * 2.4);
    ctx.closePath();
    ctx.fill();
    // The butcher's apron: from mid-chest down past the hips to his thighs
    const knees = {
      x: (pose.leftKnee.x + pose.rightKnee.x) / 2,
      y: (pose.leftKnee.y + pose.rightKnee.y) / 2,
    };
    const top = { x: c.x + down.x * 9, y: c.y + down.y * 9 };
    const hem = {
      x: p.x + (knees.x - p.x) * 0.75,
      y: p.y + (knees.y - p.y) * 0.75,
    };
    ctx.fillStyle = '#cbbd98';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = '#cbbd98';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(top.x + nx * 7, top.y + ny * 7);
    ctx.lineTo(top.x - nx * 7, top.y - ny * 7);
    ctx.lineTo(hem.x - nx * 11, hem.y - ny * 11);
    ctx.lineTo(hem.x + nx * 11, hem.y + ny * 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Its strap round the neck
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#8c7d5c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(top.x + nx * 6, top.y + ny * 6);
    ctx.lineTo(c.x + nx * 3 - down.x * 4, c.y + ny * 3 - down.y * 4);
    ctx.moveTo(top.x - nx * 6, top.y - ny * 6);
    ctx.lineTo(c.x - nx * 3 - down.x * 4, c.y - ny * 3 - down.y * 4);
    ctx.stroke();
    // Old grime on the apron (brown, not blood)
    ctx.fillStyle = 'rgba(92, 62, 34, 0.6)';
    for (const [t, side, r] of [
      [0.35, 0.4, 2.6],
      [0.7, -0.5, 3.4],
      [0.85, 0.3, 2],
    ] as const) {
      const at = {
        x: top.x + (hem.x - top.x) * t + nx * side * 8,
        y: top.y + (hem.y - top.y) * t + ny * side * 8,
      };
      ctx.beginPath();
      ctx.ellipse(at.x, at.y, r, r * 0.7, 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Messy dark hair sticking out over the top and the back of the head
    const h = pose.head;
    ctx.fillStyle = '#3a2a1e';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    const hc = { x: h.x - facing * 1.5, y: h.y - 1 };
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (1 + i / 8);
      const r = i % 2 ? 10 : 13.5;
      ctx.lineTo(hc.x + Math.cos(a) * r, hc.y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    // The mask: pale stitched patches of skin over his face
    ctx.fillStyle = '#e6cda2';
    ctx.shadowColor = '#e6cda2';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.ellipse(h.x + facing * 2, h.y + 1, 8, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Stitches: a seam across the brow and one down the cheek, with cross ticks
    ctx.strokeStyle = '#5a3a24';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(h.x - facing * 4, h.y - 5);
    ctx.quadraticCurveTo(h.x + facing * 3, h.y - 7, h.x + facing * 9, h.y - 4);
    ctx.moveTo(h.x + facing * 1, h.y - 1);
    ctx.lineTo(h.x + facing * 2, h.y + 8);
    for (let i = 0; i < 4; i++) {
      const x = h.x + facing * (-2 + i * 3.4);
      ctx.moveTo(x, h.y - 7.6);
      ctx.lineTo(x + facing * 0.6, h.y - 3.8);
    }
    for (let i = 0; i < 3; i++) {
      const y = h.y + 1 + i * 2.8;
      ctx.moveTo(h.x, y);
      ctx.lineTo(h.x + facing * 3, y + 0.3);
    }
    ctx.stroke();
    // The eye hole and a crooked slit of a mouth
    ctx.fillStyle = '#05050c';
    ctx.beginPath();
    ctx.ellipse(h.x + facing * 5.5, h.y - 1.5, 2.2, 1.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(h.x + facing * 3, h.y + 5);
    ctx.lineTo(h.x + facing * 5.5, h.y + 4.2);
    ctx.lineTo(h.x + facing * 8.5, h.y + 5.2);
    ctx.stroke();
  }
  // The chainsaw: the bar along his lead forearm, the engine behind his lead hand (Gemini's chainsaw hand brings its own)
  if (art && heroSwordHandsReady('sawFace')) {
    ctx.restore();
    return;
  }
  const { lead: arm, rear } = arms(pose, facing);
  const bar = weaponAt(arm.hand, arm.elbow, SAW_BAR);
  const d = bar.dir;
  const n = { x: -d.y * facing, y: d.x * facing }; // toward the saw's underside
  const along = (t: number, side = 0) => ({
    x: arm.hand.x + d.x * t + n.x * side,
    y: arm.hand.y + d.y * t + n.y * side,
  });
  // The bar: a long steel blade with a rounded nose
  const barStart = along(3);
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(barStart.x, barStart.y);
  ctx.lineTo(bar.muzzle.x, bar.muzzle.y);
  ctx.stroke();
  ctx.strokeStyle = '#c9ced6';
  ctx.shadowColor = '#e8eef6';
  ctx.shadowBlur = 8;
  ctx.lineWidth = 5;
  ctx.stroke();
  // The chain running round the bar
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#3a3a44';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([2, 2]);
  ctx.lineDashOffset = -time * 60;
  ctx.beginPath();
  const edgeA = along(3, -3.2);
  const edgeB = along(3, 3.2);
  const tipA = { x: bar.muzzle.x - n.x * 3.2, y: bar.muzzle.y - n.y * 3.2 };
  const tipB = { x: bar.muzzle.x + n.x * 3.2, y: bar.muzzle.y + n.y * 3.2 };
  ctx.moveTo(edgeA.x, edgeA.y);
  ctx.lineTo(tipA.x, tipA.y);
  ctx.quadraticCurveTo(bar.muzzle.x + d.x * 4, bar.muzzle.y + d.y * 4, tipB.x, tipB.y);
  ctx.lineTo(edgeB.x, edgeB.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // The engine: an orange block behind his lead hand, the pull-start on its side
  const corners = [along(-15, -5), along(2, -5), along(2, 7), along(-15, 7)];
  ctx.fillStyle = '#ff7a1a';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.5;
  ctx.shadowColor = '#ff7a1a';
  ctx.shadowBlur = 10;
  ctx.beginPath();
  corners.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  const pull = along(-7, 2);
  ctx.fillStyle = '#2a2a30';
  ctx.beginPath();
  ctx.arc(pull.x, pull.y, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // The front handle hooped over his lead hand, and the rear handle back to his rear hand
  ctx.strokeStyle = '#1c1c22';
  ctx.lineWidth = 2.4;
  const hoopA = along(-2, -5);
  const hoopTop = along(0, -9.5);
  const hoopB = along(2, -5);
  ctx.beginPath();
  ctx.moveTo(hoopA.x, hoopA.y);
  ctx.quadraticCurveTo(hoopTop.x, hoopTop.y, hoopB.x, hoopB.y);
  const back = along(-15, 0);
  ctx.moveTo(back.x, back.y);
  ctx.lineTo(rear.hand.x, rear.hand.y);
  ctx.stroke();
  ctx.restore();
}

/**
 * The Scarecrow's flying arm: on his big hits an arm comes right off and
 * flies into them fist first, trailing straw, then snaps back on as the hit
 * fades. The arm keeps its shape, moved out along the hit so its fist lands
 * at the end of the trail. Facing left mirrors the pose, which swaps the sides.
 */
export function flyingArmOf(pose: SkeletonPose, facing: 1 | -1) {
  if (!pose.flyingArm || !pose.bladeSlash) return null;
  const left = (pose.flyingArm === 'front') === facing > 0;
  const shoulder = left ? pose.leftShoulder : pose.rightShoulder;
  const elbow = left ? pose.leftElbow : pose.rightElbow;
  const hand = left ? pose.leftHand : pose.rightHand;
  const dx = pose.bladeSlash.end.x - hand.x;
  const dy = pose.bladeSlash.end.y - hand.y;
  const move = (q: Point2D) => ({ x: q.x + dx, y: q.y + dy });
  return {
    left,
    stump: shoulder,
    shoulder: move(shoulder),
    elbow: move(elbow),
    hand: move(hand),
  };
}

/**
 * The Scarecrow's flying arm drawn again over his hit effect (callers draw
 * it after the slash), so the fist flying in isn't hidden under the slash.
 */
export function drawFlyingArmOverHit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1) {
  const fly = flyingArmOf(pose, facing);
  if (fly) drawFlyingArm(ctx, fly, tier, facing);
}

/** The flying arm itself: the neon arm out in the air, straw bursting from its torn end and from his empty shoulder. */
function drawFlyingArm(ctx: Ctx, fly: NonNullable<ReturnType<typeof flyingArmOf>>, tier: FighterTier, facing: 1 | -1) {
  const art = heroSpritesReady('scarecrow');
  if (art) drawHeroLooseArm(ctx, 'scarecrow', fly.shoulder, fly.elbow, fly.hand, tier.color, facing);
  else {
    neonLimb(ctx, fly.shoulder, fly.elbow, LIMB_WIDTH.upperArm, tier.color, bodyFill(tier.color), tier.glow);
    neonLimb(ctx, fly.elbow, fly.hand, LIMB_WIDTH.forearm, tier.color, bodyFill(tier.color), tier.glow);
  }
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f2c94c';
  ctx.shadowColor = '#f2c94c';
  ctx.shadowBlur = 5;
  ctx.lineWidth = 1.4;
  const back = Math.atan2(fly.stump.y - fly.shoulder.y, fly.stump.x - fly.shoulder.x);
  // The cuff straw at the fist, and the torn end
  const fist = Math.atan2(fly.hand.y - fly.elbow.y, fly.hand.x - fly.elbow.x);
  if (!art) strawTuft(ctx, fly.hand, fist, 5, 6); // (his drawn arm has its straw hand)
  strawTuft(ctx, fly.shoulder, back, 6, 7);
  strawTuft(ctx, fly.stump, back + Math.PI, 5, 6);
  // A trail of loose straw between them
  ctx.beginPath();
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    const x = fly.stump.x + (fly.shoulder.x - fly.stump.x) * t;
    const y = fly.stump.y + (fly.shoulder.y - fly.stump.y) * t + (i % 2 ? -2.5 : 2.5);
    ctx.moveTo(x - Math.cos(back + 0.5) * 2.5, y - Math.sin(back + 0.5) * 2.5);
    ctx.lineTo(x + Math.cos(back + 0.5) * 2.5, y + Math.sin(back + 0.5) * 2.5);
  }
  ctx.stroke();
  ctx.restore();
}

/** How far The Scarecrow's pole reaches past his lead hand (matches his pole hits, see scarecrow.ts), and back past it. */
const POLE_FRONT = 44;
const POLE_BACK = 30;
/** How far behind his lead fist his rear fist holds it */
const POLE_REAR_FIST = 13;

/** The two ends of The Scarecrow's pole: it lies along his lead forearm. */
export function poleEnds(pose: SkeletonPose, facing: 1 | -1) {
  const { lead } = arms(pose, facing);
  const { dir, muzzle } = weaponAt(lead.hand, lead.elbow, POLE_FRONT);
  return {
    tip: muzzle,
    back: {
      x: lead.hand.x - dir.x * POLE_BACK,
      y: lead.hand.y - dir.y * POLE_BACK,
    },
  };
}

/** The floor, where the foot of his post is stuck in. */
const POST_FLOOR = 68;
const POST_ABOVE_CHEST = 46;
const POST_BAR = 36;

/**
 * The post The Scarecrow hangs on in tier 4: it runs up his spine from the
 * floor to above his head, with a crossbar behind his shoulders. It tips
 * with him, so its foot stays where it is stuck in the ground.
 */
export function postEnds(pose: SkeletonPose) {
  const c = pose.chest;
  const dx = pose.pelvis.x - c.x;
  const dy = pose.pelvis.y - c.y;
  const len = Math.hypot(dx, dy) || 1;
  const down = { x: dx / len, y: dy / len };
  const toFloor = down.y > 0.2 ? (POST_FLOOR - c.y) / down.y : len;
  return {
    foot: { x: c.x + down.x * toFloor, y: c.y + down.y * toFloor },
    top: {
      x: c.x - down.x * POST_ABOVE_CHEST,
      y: c.y - down.y * POST_ABOVE_CHEST,
    },
    barLeft: { x: c.x + down.y * POST_BAR, y: c.y - down.x * POST_BAR },
    barRight: { x: c.x - down.y * POST_BAR, y: c.y + down.x * POST_BAR },
  };
}

/**
 * The Scarecrow's top-level form: he gets a brain. It sits glowing in the
 * open top of his sack head, his hat lifted off it like a lid, with a few
 * sparks of genius crackling round it.
 */
export function scarecrowBrain(pose: SkeletonPose, time: number, facing: 1 | -1) {
  const h = pose.head;
  const brain = {
    x: h.x - facing * 0.5,
    y: h.y - 11,
    r: 7.5,
    glow: 0.7 + Math.sin(time * 5) * 0.3,
  };
  const sparks = Array.from({ length: 4 }, (_, i) => {
    const a = time * 2.2 + (i / 4) * Math.PI * 2;
    const r = 14 + Math.sin(time * 7 + i * 2) * 2.5;
    return {
      x: brain.x + Math.cos(a) * r,
      y: brain.y - 3 + Math.sin(a) * r * 0.7,
      size: 2 + ((i + Math.floor(time * 6)) % 2),
    };
  });
  return { brain, sparks };
}

/** The Scarecrow's pole, along his lead forearm (under his hands). */
function drawScarecrowPole(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1) {
  const { tip, back } = poleEnds(pose, facing);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(back.x, back.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#a0703a';
  ctx.shadowColor = '#c9925a';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 3.2;
  ctx.stroke();
  ctx.restore();
}

/** Tier 4: the post he hangs on, stuck in the ground and tipped with him. Drawn behind his body. */
function drawScarecrowPost(ctx: Ctx, pose: SkeletonPose) {
  const c = pose.chest;
  ctx.save();
  ctx.lineCap = 'round';
  const { foot, top, barLeft, barRight } = postEnds(pose);
  if (propReady('post')) {
    // Gemini's post, crossed at his chest and standing on the floor
    const along = Math.hypot(foot.x - c.x, foot.y - c.y);
    drawPropAt(ctx, 'post', c.x, c.y, along / POST_FOOT, Math.atan2(foot.y - c.y, foot.x - c.x) - Math.PI / 2);
    ctx.restore();
    return;
  }
  for (const [a, b, w] of [[foot, top, 5.4], [barLeft, barRight, 4.4]] as const) {
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = w + 2.3;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#a0703a';
    ctx.shadowColor = '#c9925a';
    ctx.shadowBlur = 6;
    ctx.lineWidth = w;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  // Rope lashing the crossbar to the post
  ctx.strokeStyle = '#d9b44a';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(c.x - 4, c.y - 2);
  ctx.lineTo(c.x + 4, c.y + 4);
  ctx.moveTo(c.x + 4, c.y - 2);
  ctx.lineTo(c.x - 4, c.y + 4);
  ctx.stroke();
  ctx.restore();
}

/** A tuft of straw sticking out at `at`, fanning round the direction `dir` (radians). */
function strawTuft(ctx: Ctx, at: Point2D, dir: number, count = 5, length = 6) {
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const a = dir + (i - (count - 1) / 2) * 0.32;
    const l = length * (0.75 + ((i * 37) % 10) / 30);
    ctx.moveTo(at.x, at.y);
    ctx.lineTo(at.x + Math.cos(a) * l, at.y + Math.sin(a) * l);
  }
  ctx.stroke();
}

/** Straw bursting out of whatever he just hit, at the end of the hit's trail (drawn with the hit effect). */
export function drawStrawBurst(ctx: Ctx, pose: SkeletonPose) {
  const end = pose.bladeSlash?.end;
  if (!end) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f2c94c';
  ctx.shadowColor = '#f2c94c';
  ctx.shadowBlur = 6;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const r0 = 4 + (i % 3) * 2;
    const r1 = r0 + 7 + ((i * 5) % 4);
    ctx.moveTo(end.x + Math.cos(a) * r0, end.y + Math.sin(a) * r0);
    ctx.lineTo(end.x + Math.cos(a + 0.25) * r1, end.y + Math.sin(a + 0.25) * r1);
  }
  ctx.stroke();
  ctx.restore();
}

/** His floppy pointed hat: a wide brim, and a cone that slumps over backwards. */
function drawScarecrowHat(ctx: Ctx, at: Point2D, facing: 1 | -1) {
  const back = -facing;
  ctx.fillStyle = '#5a4527';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(at.x - 8, at.y);
  ctx.quadraticCurveTo(at.x + back * 2, at.y - 20, at.x + back * 10, at.y - 18);
  ctx.quadraticCurveTo(at.x + back * 15, at.y - 16, at.x + back * 13, at.y - 11);
  ctx.quadraticCurveTo(at.x + back * 6, at.y - 12, at.x + 8, at.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(at.x, at.y, 14, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // A straw band round it
  ctx.strokeStyle = '#d9b44a';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(at.x - 7.5, at.y - 2);
  ctx.lineTo(at.x + 7.5, at.y - 2);
  ctx.stroke();
}

/**
 * The Scarecrow: a burlap sack head with a stitched smile and button-dark
 * eyes, a floppy pointed hat, a patched blue shirt with a rope belt, straw
 * poking out at his collar, cuffs and boots, and (when he has it) the
 * wooden pole. In his top-level form the hat lifts off and his new brain
 * glows in the top of his head.
 */
function drawScarecrowOutfit(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, brainy: boolean, art = false) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const down = { x: sx / sl, y: sy / sl };
  const nx = -down.y;
  const ny = down.x;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (!art && pose.prop === 'pole') drawScarecrowPole(ctx, pose, facing);

  if (!art) {
    // (Gemini's art wears his shirt, straw and sack head)
    // Patched blue shirt over the torso
    ctx.fillStyle = '#4f72a8';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = '#6f94cc';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 9.5, c.y + ny * 9.5);
    ctx.lineTo(c.x - nx * 9.5, c.y - ny * 9.5);
    ctx.lineTo(p.x - nx * 7.5, p.y - ny * 7.5);
    ctx.lineTo(p.x + nx * 7.5, p.y + ny * 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // A red patch, stitched on
    const patch = {
      x: c.x + down.x * 13 + nx * 2.5 * facing,
      y: c.y + down.y * 13 + ny * 2.5 * facing,
    };
    ctx.fillStyle = '#c0504d';
    ctx.beginPath();
    ctx.moveTo(patch.x - 3.5, patch.y - 3.5);
    ctx.lineTo(patch.x + 3.5, patch.y - 3);
    ctx.lineTo(patch.x + 3, patch.y + 3.5);
    ctx.lineTo(patch.x - 3.5, patch.y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f2e6c8';
    ctx.lineWidth = 0.8;
    ctx.setLineDash([1.2, 1.2]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Rope belt
    ctx.strokeStyle = '#b58a4a';
    ctx.lineWidth = 2.2;
    const belt = { x: p.x - down.x * 4, y: p.y - down.y * 4 };
    ctx.beginPath();
    ctx.moveTo(belt.x + nx * 8, belt.y + ny * 8);
    ctx.lineTo(belt.x - nx * 8, belt.y - ny * 8);
    ctx.stroke();

    // Straw at the cuffs, the boots and the collar
    ctx.strokeStyle = '#f2c94c';
    ctx.shadowColor = '#f2c94c';
    ctx.shadowBlur = 4;
    ctx.lineWidth = 1.3;
    for (const [joint, end] of [
      [pose.leftElbow, pose.leftHand],
      [pose.rightElbow, pose.rightHand],
      [pose.leftKnee, pose.leftFoot],
      [pose.rightKnee, pose.rightFoot],
    ] as const) {
      strawTuft(ctx, end, Math.atan2(end.y - joint.y, end.x - joint.x), 5, 6);
    }
    const neck = { x: c.x - down.x * 3, y: c.y - down.y * 3 };
    strawTuft(ctx, { x: neck.x + nx * 5, y: neck.y + ny * 5 }, Math.atan2(-down.y + ny * 0.8, -down.x + nx * 0.8), 3, 5);
    strawTuft(ctx, { x: neck.x - nx * 5, y: neck.y - ny * 5 }, Math.atan2(-down.y - ny * 0.8, -down.x - nx * 0.8), 3, 5);
    ctx.shadowBlur = 0;

    // The sack head: burlap, a stitched smile and two dark triangle eyes
    const h = pose.head;
    ctx.fillStyle = '#d4b483';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = '#d4b483';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 9.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#1a1208';
    for (const ex of [2.5, 7]) {
      const e = { x: h.x + facing * ex, y: h.y - 2 };
      ctx.beginPath();
      ctx.moveTo(e.x - 1.8, e.y - 1.2);
      ctx.lineTo(e.x + 1.8, e.y - 1.2);
      ctx.lineTo(e.x, e.y + 1.8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = '#3a2410';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(h.x + facing * 0.5, h.y + 3.5);
    ctx.quadraticCurveTo(h.x + facing * 5, h.y + 7.5, h.x + facing * 9, h.y + 3);
    for (let i = 0; i < 4; i++) {
      const t = 0.15 + i * 0.23;
      const sxp = h.x + facing * (0.5 + t * 8.5);
      const syp = h.y + 3.5 + Math.sin(t * Math.PI) * 3.3;
      ctx.moveTo(sxp, syp - 1.4);
      ctx.lineTo(sxp, syp + 1.4);
    }
    ctx.stroke();
  }
  const h = pose.head;
  const hatAt = { x: h.x - facing * 0.5, y: h.y - 7.5 };
  if (art) {
    // Gemini's art: the hat is on his head, and in his top form his opened head with its brain replaces it;
    // the sparks of genius still dance round it
    if (brainy) {
      ctx.fillStyle = '#fff3a8';
      ctx.shadowColor = '#ffe14f';
      ctx.shadowBlur = 8;
      for (const sp of scarecrowBrain(pose, time, facing).sparks) {
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y - sp.size * 1.6);
        ctx.lineTo(sp.x + sp.size * 0.5, sp.y);
        ctx.lineTo(sp.x, sp.y + sp.size * 1.6);
        ctx.lineTo(sp.x - sp.size * 0.5, sp.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (brainy) {
    const { brain, sparks } = scarecrowBrain(pose, time, facing);
    // The brain, pink and glowing, with its folds
    ctx.save();
    ctx.fillStyle = '#ff9fd0';
    ctx.strokeStyle = '#7a2350';
    ctx.lineWidth = 1;
    ctx.shadowColor = '#ff6fbf';
    ctx.shadowBlur = 10 + brain.glow * 10;
    ctx.beginPath();
    ctx.ellipse(brain.x, brain.y, brain.r, brain.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(brain.x, brain.y - brain.r * 0.7);
    ctx.lineTo(brain.x, brain.y + brain.r * 0.6);
    for (const [ox, oy] of [
      [-4.5, -1.5],
      [-3, 2],
      [3.5, -2],
      [4, 2],
    ]) {
      ctx.moveTo(brain.x + ox - 1.6, brain.y + oy);
      ctx.quadraticCurveTo(brain.x + ox, brain.y + oy - 2, brain.x + ox + 1.6, brain.y + oy);
    }
    ctx.stroke();
    // Sparks of genius
    ctx.fillStyle = '#fff3a8';
    ctx.shadowColor = '#ffe14f';
    ctx.shadowBlur = 8;
    for (const s of sparks) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - s.size * 1.6);
      ctx.lineTo(s.x + s.size * 0.5, s.y);
      ctx.lineTo(s.x, s.y + s.size * 1.6);
      ctx.lineTo(s.x - s.size * 0.5, s.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // The hat lifted right off, tipped back like an opened lid
    ctx.save();
    ctx.translate(hatAt.x - facing * 5, hatAt.y - 17);
    ctx.rotate(-facing * 0.35);
    drawScarecrowHat(ctx, { x: 0, y: 0 }, facing);
    ctx.restore();
  } else {
    drawScarecrowHat(ctx, hatAt, facing);
  }
  ctx.restore();
}

/** How far The Tin Man's axe head is past his hand (matches his axe hits, see tinMan.ts). */
const AXE_HEAD = 30;
/** World units per pixel of its picture, and from the picture's anchor (on the leather grip) to the middle of its head */
const TIN_AXE_SCALE = 0.145;
const TIN_AXE_ANCHOR = 250 * TIN_AXE_SCALE;
/** How far up the handle from his near fist his other fist holds it */
const TIN_AXE_GAP = 13;

/**
 * The Tin Man's axe in both his drawn hands, the way a woodsman holds it: his near fist near the end, his far one
 * further up the handle, his arms coming up to the handle from below so it crosses his fists. The axe head stays where
 * the move's hit lands. His rear hand lets go for a punch, for his oil can and for his heart. `at`: a fist on the handle,
 * `head`: from there to the axe head. Undefined until his drawings load.
 */
function tinAxeHeld(skeleton: SkeletonPose, facing: 1 | -1, top = false) {
  if (!heroSpritesReady('tinMan')) return undefined;
  const stood = heroStanding('tinMan', skeleton, top);
  const near = heroDrawnArm('tinMan', stood, facing, 'near', top);
  const far = heroDrawnArm('tinMan', stood, facing, 'far', top);
  if (!near || !far) return undefined;
  const ease = (lo: number, hi: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    return t * t * (3 - 2 * t);
  };
  const { lead, rear } = arms(stood, facing);
  const target = axeHead(stood, facing);
  const S = near.shoulder;
  // Which way the axe head lies from his shoulder (up is more), and his fists lower than that
  const up = Math.atan2(S.y - target.y, (target.x - S.x) * facing);
  // (on guard the axe is held out in front of him, far enough for his far elbow to hang down under the handle)
  const leadShoulder = facing > 0 ? stood.leftShoulder : stood.rightShoulder;
  const upperDir = weaponAt(lead.elbow, leadShoulder, 1).dir;
  const foreDir = weaponAt(lead.hand, lead.elbow, 1).dir;
  const out1 = ease(0.6, 0.85, upperDir.x * foreDir.x + upperDir.y * foreDir.y);
  const angle = Math.max(-1.3, up <= 0 ? up - 0.55 : -0.55 + Math.max(0, up - 0.7) * 2);
  const out = (near.upper + near.fore) * (0.95 - 0.07 * out1);
  const fist = { x: S.x + facing * Math.cos(angle) * out, y: S.y - Math.sin(angle) * out };
  const reach = Math.hypot(target.x - fist.x, target.y - fist.y) || 1;
  const dir = { x: (target.x - fist.x) / reach, y: (target.y - fist.y) / reach };
  const head = Math.max(34, Math.min(42, reach));
  // (on guard no steeper than this, or his far fist would come back over its own shoulder)
  const steep = Math.atan2(-dir.y, dir.x * facing);
  const tilt = steep > 0.8 ? steep + (0.8 - steep) * (1 - out1) * (1 - ease(0.7, 1.2, up)) : steep;
  const aim = { x: facing * Math.cos(tilt), y: -Math.sin(tilt) };
  const grip = { x: target.x - dir.x * head, y: target.y - dir.y * head };
  let end = reachTwoBones(near.shoulder, { x: fist.x + (grip.x - fist.x) * out1, y: fist.y + (grip.y - fist.y) * out1 }, near.upper, near.fore, facing);
  let upper = end;
  for (let i = 0; i < 3; i++) {
    upper = reachTwoBones(far.shoulder, { x: end.hand.x + aim.x * TIN_AXE_GAP, y: end.hand.y + aim.y * TIN_AXE_GAP }, far.upper, far.fore, facing);
    end = reachTwoBones(near.shoulder, { x: upper.hand.x - aim.x * TIN_AXE_GAP, y: upper.hand.y - aim.y * TIN_AXE_GAP }, near.upper, near.fore, facing);
  }
  // His rear hand busy: out in front of him (a punch), at his heart, or at his jaw with the oil can
  const from = (p: Point2D) => Math.hypot(rear.hand.x - p.x, rear.hand.y - p.y);
  const free = Math.max(ease(9, 18, (rear.hand.x - stood.chest.x) * facing), 1 - ease(10, 22, from(stood.chest)), 1 - ease(13, 30, from(stood.head)));
  const rearArm = facing > 0 ? far : near;
  const held = facing > 0 ? upper : end;
  const loose = free <= 0 ? held : turnArm(rearArm.shoulder, rearArm.upper, rearArm.fore, held, rearArm, free);
  const n = facing > 0 ? end : loose;
  const f = facing > 0 ? loose : upper;
  return {
    pose: { ...stood, leftElbow: n.elbow, leftHand: n.hand, rightElbow: f.elbow, rightHand: f.hand } as SkeletonPose,
    at: facing > 0 ? end.hand : upper.hand,
    head: facing > 0 ? head : head - TIN_AXE_GAP,
    dir: aim,
    free,
    farHolds: facing < 0 || free < 0.3,
  };
}

/** Where The Tin Man's axe head is: at the end of the handle, along his lead forearm. */
export function axeHead(pose: SkeletonPose, facing: 1 | -1): Point2D {
  const { lead } = arms(pose, facing);
  return weaponAt(lead.hand, lead.elbow, AXE_HEAD).muzzle;
}

/** The Tin Man's top-level form: his new heart, glowing red in his chest and beating like a clock ticks. */
export function tinHeart(pose: SkeletonPose, time: number) {
  const beat = Math.abs(Math.sin(time * 6));
  // Below the chest core, so the core's glow doesn't cover it
  return {
    x: pose.chest.x,
    y: pose.chest.y + 13,
    size: 7.5 * (1 + beat * 0.18),
    glow: 0.5 + beat * 0.5,
  };
}

function heartPath(ctx: Ctx, x: number, y: number, s: number) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.4, y + s * 0.1, x - s * 0.9, y - s * 0.95, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.9, y - s * 0.95, x + s * 1.4, y + s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}

/** A rivet: a little tin dot with a dark rim. */
function rivet(ctx: Ctx, at: Point2D, r = 1.5) {
  ctx.beginPath();
  ctx.arc(at.x, at.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** The Tin Man's axe: a wooden handle along his lead forearm, a tin head on the end. */
function drawTinAxe(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, color: string, held?: ReturnType<typeof tinAxeHeld>) {
  if (held && propReady('tinAxe')) {
    const { at, dir, head } = held;
    drawPropAt(ctx, 'tinAxe', at.x + dir.x * (head - TIN_AXE_ANCHOR), at.y + dir.y * (head - TIN_AXE_ANCHOR), TIN_AXE_SCALE, Math.atan2(dir.y, dir.x) - (facing < 0 ? Math.PI : 0), facing < 0, 0, color);
    return;
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const arm = arms(pose, facing).lead;
  const { dir: d } = weaponAt(arm.hand, arm.elbow, AXE_HEAD);
  const n = { x: -d.y * facing, y: d.x * facing };
  const along = (t: number, side = 0) => ({
    x: arm.hand.x + d.x * t + n.x * side,
    y: arm.hand.y + d.y * t + n.y * side,
  });
  const butt = along(-7);
  const top = along(AXE_HEAD + 2);
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(butt.x, butt.y);
  ctx.lineTo(top.x, top.y);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  const blade = [along(AXE_HEAD - 9, -1), along(AXE_HEAD + 1, -1), along(AXE_HEAD + 4, 10), along(AXE_HEAD - 12, 10)];
  ctx.fillStyle = '#cfd8e2';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.3;
  ctx.shadowColor = '#e6eef7';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(blade[0].x, blade[0].y);
  ctx.lineTo(blade[1].x, blade[1].y);
  const edgeMid = along(AXE_HEAD - 4, 13);
  ctx.lineTo(blade[2].x, blade[2].y);
  ctx.quadraticCurveTo(edgeMid.x, edgeMid.y, blade[3].x, blade[3].y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.restore();
}

/**
 * The Tin Man: a tin face with a riveted jaw, a funnel for a hat, a tin
 * chest plate, rivets at his elbows and knees, the axe in his lead hand,
 * and (when he oils himself) an oil can in his rear hand. In his top-level
 * form his new heart glows in his chest.
 */
function drawTinManOutfit(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, hearty: boolean, art = false) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const tin = '#cfd8e2';

  if (!art) {
    // (Gemini's art is all tin)
    // Tin chest plate with rivets in the corners
    ctx.fillStyle = tin;
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.4;
    ctx.shadowColor = '#e6eef7';
    ctx.shadowBlur = 6;
    const corners = [
      { x: c.x + nx * 9, y: c.y + ny * 9 },
      { x: c.x - nx * 9, y: c.y - ny * 9 },
      { x: p.x - nx * 7, y: p.y - ny * 7 },
      { x: p.x + nx * 7, y: p.y + ny * 7 },
    ];
    ctx.beginPath();
    corners.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#8b97a5';
    ctx.lineWidth = 0.7;
    for (const q of corners)
      rivet(
        ctx,
        {
          x: q.x + (c.x - q.x) * 0.18 + (p.x - c.x) * 0.06,
          y: q.y + (c.y - q.y) * 0.18 + (p.y - c.y) * 0.06,
        },
        1.2
      );
    // Rivets at the elbows and knees
    for (const j of [pose.leftElbow, pose.rightElbow, pose.leftKnee, pose.rightKnee]) rivet(ctx, j, 2);
  }
  // His new heart (top-level form), glowing through the chest plate (Gemini's top-form chest has its own: see the call)
  if (hearty) {
    const h = tinHeart(pose, time);
    ctx.save();
    ctx.fillStyle = '#ff2d55';
    ctx.shadowColor = '#ff2d55';
    ctx.shadowBlur = 10 + h.glow * 14;
    heartPath(ctx, h.x, h.y, h.size);
    ctx.fill();
    ctx.restore();
  }

  // (with Gemini's art the axe goes in under his fist: see the call to drawHeroSpriteBody)
  if (!art) drawTinAxe(ctx, pose, facing, '#00f3ff');

  // The oil can, in his rear hand, spout up at his jaw
  if (pose.prop === 'oilcan') {
    const rear = arms(pose, facing).rear;
    const to = {
      x: pose.head.x - rear.hand.x,
      y: pose.head.y + 6 - rear.hand.y,
    };
    const tl = Math.hypot(to.x, to.y) || 1;
    const u = { x: to.x / tl, y: to.y / tl };
    ctx.fillStyle = '#d9a441';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(rear.hand.x - u.x * 2, rear.hand.y - u.y * 2, 4.2, 3.4, Math.atan2(u.y, u.x), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#b07f28';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rear.hand.x + u.x * 2, rear.hand.y + u.y * 2);
    ctx.lineTo(rear.hand.x + u.x * 9, rear.hand.y + u.y * 9);
    ctx.stroke();
  }

  if (!art) {
    // (Gemini's art has his face and funnel)
    // The tin face: dark eyes, a little cone nose and a riveted hinged jaw
    const h = pose.head;
    ctx.fillStyle = tin;
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = '#e6eef7';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 9.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#10141c';
    for (const ex of [2.5, 6.8]) {
      ctx.beginPath();
      ctx.arc(h.x + facing * ex, h.y - 1.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#9aa6b4';
    ctx.beginPath();
    ctx.moveTo(h.x + facing * 6, h.y + 0.5);
    ctx.lineTo(h.x + facing * 11, h.y + 2);
    ctx.lineTo(h.x + facing * 6, h.y + 3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5d6876';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(h.x - facing * 3, h.y + 4.5);
    ctx.lineTo(h.x + facing * 8.5, h.y + 4.5);
    ctx.stroke();
    ctx.fillStyle = '#8b97a5';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 0.6;
    rivet(ctx, { x: h.x - facing * 4, y: h.y + 4.5 }, 1.1);

    // The funnel for a hat: wide over his head, narrowing to a spout
    ctx.fillStyle = tin;
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = '#e6eef7';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(h.x - 9, h.y - 6);
    ctx.lineTo(h.x + 9, h.y - 6);
    ctx.lineTo(h.x + 2, h.y - 18);
    ctx.lineTo(h.x + 1.6, h.y - 26);
    ctx.lineTo(h.x - 1.6, h.y - 26);
    ctx.lineTo(h.x - 2, h.y - 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The Lion's mane: shaggy tufts all round his head. In his top-level form
 * (his courage) they're a blazing mane of fire, flickering and much bigger.
 */
export function lionMane(pose: SkeletonPose, time: number, blazing: boolean) {
  const count = blazing ? 14 : 18;
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const flicker = blazing ? Math.sin(time * 9 + i * 1.7) * 3.5 + Math.sin(time * 13 + i) * 2.5 : 0;
    const length = (blazing ? 23 : 17) + (i % 2 ? -2.5 : 2) * (blazing ? 1 : 0.6) + flicker;
    return { a, length };
  });
}

const lionTailReady = (blazing: boolean) => heroSpritesReady('lion') && propReady(blazing ? 'lionTailFire' : 'lionTail');
/** World units per pixel of Gemini's tail and axe pictures */
const LION_TAIL_SCALE = 0.115;
/** Gemini's tail for the Lion, hung from the back of his hips: down and out, its tuft turned up, swinging slowly. */
function drawLionTail(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, blazing: boolean, color: string) {
  const p = pose.pelvis;
  const swing = Math.sin(time * 3) * 0.16 + Math.sin(time * 1.3) * 0.07;
  drawPropAt(ctx, blazing ? 'lionTailFire' : 'lionTail', p.x - facing * 5, p.y + 1, LION_TAIL_SCALE, -facing * (0.5 + swing), facing < 0, 0, color);
}

/** His eyes, from the middle of his drawn head */
const LION_EYES = { x: 6, y: -2 };
/** How far this hand of the Lion's is over his face: he can't look. */
function lionHides(pose: SkeletonPose, hand: Point2D): number {
  // (from tier 4 on he looks: a fist up by his head is a flex)
  return (pose.hides ?? 0) * (1 - smooth(10, 20, Math.hypot(hand.x - pose.head.x, hand.y - pose.head.y)));
}

/**
 * The Lion: a big mane round a lion's face (a muzzle, a dark nose,
 * whiskers), tawny fur over his body, clawed paws, and a long tail with a
 * tuft swishing behind him. In his top-level form his mane is fire.
 */
function drawLionOutfit(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, blazing: boolean, art = false) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  const back = -facing;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // The tail, swishing out behind him (Gemini's is drawn behind his body instead: drawLionTail)
  if (!lionTailReady(blazing)) {
    const swish = Math.sin(time * 4) * 6;
    const tailEnd = { x: p.x + back * 30, y: p.y - 14 + swish };
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(p.x + back * 4, p.y + 2);
    ctx.quadraticCurveTo(p.x + back * 22, p.y + 14, tailEnd.x, tailEnd.y);
    ctx.stroke();
    ctx.strokeStyle = '#c98f3c';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = blazing ? '#ff8a1e' : '#8a4a16';
    ctx.beginPath();
    ctx.ellipse(tailEnd.x, tailEnd.y, 4, 5.5, 0.4 * back, 0, Math.PI * 2);
    ctx.fill();
  }

  if (!art) {
    // (Gemini's art has his fur, mane and face)
    // Tawny fur over the body (much broader once he's bulked up)
    // Jacked: a big V from broad shoulders down to a narrow waist
    const chestHalf = blazing ? 18 : 9.5;
    const waistHalf = blazing ? 7 : 7.5;
    ctx.fillStyle = '#c98f3c';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.3;
    ctx.shadowColor = blazing ? '#ff9a2e' : '#e0a656';
    ctx.shadowBlur = blazing ? 12 : 6;
    ctx.beginPath();
    ctx.moveTo(c.x + nx * chestHalf, c.y + ny * chestHalf);
    ctx.lineTo(c.x - nx * chestHalf, c.y - ny * chestHalf);
    ctx.lineTo(p.x - nx * waistHalf, p.y - ny * waistHalf);
    ctx.lineTo(p.x + nx * waistHalf, p.y + ny * waistHalf);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    // A paler belly
    ctx.fillStyle = '#e9c78a';
    ctx.beginPath();
    ctx.ellipse((c.x + p.x) / 2 + nx * 2 * facing, (c.y + p.y) / 2 + ny * 2 * facing, blazing ? 5.5 : 4, 9, Math.atan2(sy, sx) - Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
    if (blazing) {
      // Muscles: two big pecs and a six-pack
      const at = (t: number, side: number) => ({
        x: c.x + (p.x - c.x) * t + nx * side,
        y: c.y + (p.y - c.y) * t + ny * side,
      });
      ctx.strokeStyle = '#7a4314';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const a = at(0.12, side * 1);
        const m = at(0.4, side * 7);
        const b = at(0.22, side * 12);
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(m.x, m.y, b.x, b.y);
      }
      for (const t of [0.55, 0.7, 0.85]) {
        const l = at(t, -4);
        const r = at(t, 4);
        ctx.moveTo(l.x, l.y);
        ctx.lineTo(r.x, r.y);
      }
      const top = at(0.45, 0);
      const bottom = at(0.92, 0);
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bottom.x, bottom.y);
      ctx.stroke();
    }

    // The mane (or, with his courage, a mane of fire)
    const h = pose.head;
    const tufts = lionMane(pose, time, blazing);
    ctx.save();
    if (blazing) {
      const g = ctx.createRadialGradient(h.x, h.y, 6, h.x, h.y, 28);
      g.addColorStop(0, '#fff3a0');
      g.addColorStop(0.45, '#ffb020');
      g.addColorStop(1, 'rgba(255, 60, 20, 0.9)');
      ctx.fillStyle = g;
      ctx.shadowColor = '#ff7a1a';
      ctx.shadowBlur = 18;
    } else {
      ctx.fillStyle = '#9a561d';
      ctx.strokeStyle = '#05050c';
      ctx.lineWidth = 1;
    }
    ctx.beginPath();
    tufts.forEach((t, i) => {
      const next = tufts[(i + 1) % tufts.length];
      const mid = (t.a + (i === tufts.length - 1 ? next.a + Math.PI * 2 : next.a)) / 2;
      const tip = {
        x: h.x + Math.cos(t.a) * t.length,
        y: h.y + Math.sin(t.a) * t.length - (blazing ? 3 : 0),
      };
      // A shaggy ring when calm (shallow gaps between tufts), deep tongues of fire when blazing
      const dip = blazing ? 9.5 : 13.5;
      const valley = {
        x: h.x + Math.cos(mid) * dip,
        y: h.y + Math.sin(mid) * dip,
      };
      if (i === 0) ctx.moveTo(tip.x, tip.y);
      else ctx.lineTo(tip.x, tip.y);
      ctx.lineTo(valley.x, valley.y);
    });
    ctx.closePath();
    ctx.fill();
    if (!blazing) ctx.stroke();
    ctx.restore();

    // His face: a muzzle, a dark nose, eyes and whiskers
    ctx.fillStyle = '#e8b866';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 8.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f6dca6';
    ctx.beginPath();
    ctx.ellipse(h.x + facing * 4.5, h.y + 3, 4.5, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a1608';
    ctx.beginPath();
    ctx.moveTo(h.x + facing * 6.5, h.y + 0.5);
    ctx.lineTo(h.x + facing * 9.5, h.y + 0.5);
    ctx.lineTo(h.x + facing * 8, h.y + 2.6);
    ctx.closePath();
    ctx.fill();
    // Eyes: they glow once he's found his courage
    ctx.save();
    if (blazing) {
      ctx.fillStyle = '#ffe14f';
      ctx.shadowColor = '#ffb020';
      ctx.shadowBlur = 8;
    }
    for (const ex of [1.5, 5.5]) {
      ctx.beginPath();
      ctx.arc(h.x + facing * ex, h.y - 2.5, blazing ? 1.4 : 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#2a1608';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const wy of [2.5, 4]) {
      ctx.moveTo(h.x + facing * 7, h.y + wy);
      ctx.lineTo(h.x + facing * 13, h.y + wy - 1 + (wy - 3));
    }
    ctx.stroke();
  }

  // Paws with claws, on top (so when he cowers they cover his face)
  const h = pose.head;
  for (const [hand, elbow] of [
    [pose.leftHand, pose.leftElbow],
    [pose.rightHand, pose.rightElbow],
  ] as const) {
    const a = Math.atan2(hand.y - elbow.y, hand.x - elbow.x);
    // A paw held over his face: the forearm comes across in front of his mane, and the paw is big enough to hide his eyes
    const hiding = lionHides(pose, hand) > 0.5;
    const big = (blazing ? 1.4 : 1) * (hiding ? 1.45 : 1);
    // (Gemini's art has his paws, and draws one held over his face over his head)
    if (art) continue;
    if (hiding) {
      for (const [color, width] of [['#05050c', 7.4], ['#d9a24e', 5.2]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(elbow.x, elbow.y);
        ctx.lineTo(hand.x, hand.y);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#d9a24e';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 4.2 * big, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Claws (glowing hot in his top-level form)
    ctx.save();
    ctx.strokeStyle = blazing ? '#fff1b0' : '#ffffff';
    if (blazing) {
      ctx.shadowColor = '#ff9a2e';
      ctx.shadowBlur = 8;
    }
    ctx.lineWidth = 1.1 * big;
    ctx.beginPath();
    for (const k of [-0.5, 0, 0.5]) {
      const ca = a + k;
      ctx.moveTo(hand.x + Math.cos(ca) * 3.5 * big, hand.y + Math.sin(ca) * 3.5 * big);
      ctx.lineTo(hand.x + Math.cos(ca) * 7.5 * big, hand.y + Math.sin(ca) * 7.5 * big);
    }
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/** The Disco King's top-level form: where the disco ball hangs and how far it has turned, and the lit floor tiles. */
export function discoFever(pose: SkeletonPose, time: number) {
  const ball = {
    x: pose.chest.x,
    y: pose.head.y - 52,
    radius: 22,
    turn: time * 1.6,
  };
  const colors = ['#ff4fd8', '#4fd8ff', '#ffe14f', '#7dff6a'];
  // Five tiles across, two rows deep, under his feet; the colours step round on the beat-ish clock
  const step = Math.floor(time * 4);
  const tiles = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 5; col++) {
      tiles.push({
        x: pose.pelvis.x - 60 + col * 24,
        y: 66 + row * 9,
        color: colors[(col + row * 2 + step) % colors.length],
      });
    }
  }
  return { ball, tiles };
}

/** A giant mirror ball turning over his head, beams of light sweeping down, and a light-up floor. */
function drawDiscoFever(ctx: Ctx, pose: SkeletonPose, time: number) {
  const { ball, tiles } = discoFever(pose, time);
  ctx.save();
  // The floor: glowing tiles, a little in perspective
  for (const t of tiles) {
    ctx.fillStyle = t.color;
    ctx.globalAlpha = 0.45;
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 12;
    ctx.fillRect(t.x, t.y, 22, 8);
  }
  ctx.globalAlpha = 1;
  // Beams of light from the ball, sweeping as it turns
  ctx.shadowBlur = 0;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + Math.sin(ball.turn * 0.7 + i * 1.3) * 0.9;
    ctx.strokeStyle = ['rgba(255,79,216,0.25)', 'rgba(79,216,255,0.25)', 'rgba(255,225,79,0.25)'][i % 3];
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(ball.x + Math.cos(a) * 170, ball.y + Math.sin(a) * 170);
    ctx.stroke();
  }
  // The chain, and the ball: silver, with a grid of mirror facets that slide round as it turns
  ctx.strokeStyle = '#8a90a6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(ball.x, ball.y - ball.radius - 30);
  ctx.lineTo(ball.x, ball.y - ball.radius);
  ctx.stroke();
  if (propReady('mirrorBall')) {
    // Gemini's mirror ball, rocking gently as it turns
    drawPropAt(ctx, 'mirrorBall', ball.x, ball.y, ball.radius / MIRROR_BALL_R, Math.sin(ball.turn) * 0.12, false, MIRROR_BALL_R + 6);
    ctx.restore();
    return;
  }
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fillStyle = '#b9c0d4';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.shadowBlur = 0;
  const facet = 6;
  const shift = ((ball.turn * 10) % facet) - facet;
  for (let y = ball.y - ball.radius; y < ball.y + ball.radius; y += facet) {
    for (let x = ball.x - ball.radius + shift; x < ball.x + ball.radius; x += facet) {
      const glint = Math.sin(x * 0.9 + y * 1.3 + ball.turn * 3) > 0.6;
      ctx.fillStyle = glint ? '#ffffff' : (Math.floor((x - shift) / facet + y / facet) % 2 === 0 ? '#9aa1b6' : '#d6dbe8');
      ctx.fillRect(x + 0.5, y + 0.5, facet - 1, facet - 1);
    }
  }
  ctx.restore();
  ctx.restore();
}

/**
 * The Disco King: a white suit jacket with huge pointed collar, an open
 * black shirt, flared white trousers and big dark feathered hair.
 */
function drawDiscoSuit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // White jacket over the torso
  ctx.fillStyle = '#f4f4f8';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 11, c.y + ny * 11);
  ctx.lineTo(c.x - nx * 11, c.y - ny * 11);
  ctx.lineTo(p.x - nx * 9, p.y - ny * 9);
  ctx.lineTo(p.x + nx * 9, p.y + ny * 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // The open black shirt: a deep V down the chest
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#16121c';
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 5, c.y + ny * 5);
  ctx.lineTo(c.x + sx * 0.55, c.y + sy * 0.55);
  ctx.lineTo(c.x - nx * 5, c.y - ny * 5);
  ctx.closePath();
  ctx.fill();
  // The huge collar: two long white points spread out over the shoulders
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.2;
  for (const side of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(c.x + nx * 4 * side, c.y + ny * 4 * side - 1);
    ctx.lineTo(c.x + nx * 15 * side + sx * 0.18, c.y + ny * 15 * side + sy * 0.18);
    ctx.lineTo(c.x + nx * 6 * side + sx * 0.22, c.y + ny * 6 * side + sy * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Flares: the trouser legs bell out over each foot
  for (const [knee, foot] of [
    [pose.leftKnee, pose.leftFoot],
    [pose.rightKnee, pose.rightFoot],
  ] as const) {
    const dx = foot.x - knee.x;
    const dy = foot.y - knee.y;
    const l = Math.hypot(dx, dy) || 1;
    const fnx = -dy / l;
    const fny = dx / l;
    const top = { x: foot.x - (dx / l) * 12, y: foot.y - (dy / l) * 12 };
    ctx.fillStyle = '#f4f4f8';
    ctx.beginPath();
    ctx.moveTo(top.x + fnx * 2.5, top.y + fny * 2.5);
    ctx.lineTo(foot.x + fnx * 6, foot.y + fny * 6);
    ctx.lineTo(foot.x - fnx * 6, foot.y - fny * 6);
    ctx.lineTo(top.x - fnx * 2.5, top.y - fny * 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  // Big dark feathered hair: full on top and swept back over the ears
  const h = pose.head;
  ctx.fillStyle = '#2a1a12';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(h.x + facing * 9, h.y - 3);
  ctx.quadraticCurveTo(h.x + facing * 8, h.y - 15, h.x - facing * 2, h.y - 14);
  ctx.quadraticCurveTo(h.x - facing * 15, h.y - 12, h.x - facing * 13, h.y + 6);
  ctx.quadraticCurveTo(h.x - facing * 8, h.y + 2, h.x - facing * 4, h.y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The Spartan's red cape: from his shoulders, flowing back and down behind him. */
function drawSpartanCape(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, time: number, size = 1) {
  const c = pose.chest;
  const back = -facing;
  const sway = Math.sin(time * 3) * 3;
  const hemY = Math.max(pose.pelvis.y + 34, c.y + 50 * size);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(c.x + facing * 4, c.y - 2);
  ctx.quadraticCurveTo(c.x + back * 22 * size, c.y + 14, c.x + back * (30 * size + sway), hemY);
  ctx.lineTo(c.x + back * (8 + sway * 0.5), hemY + 4);
  ctx.quadraticCurveTo(c.x + back * 4, c.y + 20, c.x - facing * 2, c.y);
  ctx.closePath();
  ctx.fillStyle = '#b3121f';
  ctx.strokeStyle = '#ff4a3d';
  ctx.lineWidth = 1.4;
  ctx.shadowColor = '#ff2a2a';
  ctx.shadowBlur = 8;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The spear's length behind and in front of his hand, and the shield's size. */
const SPEAR_BACK = 30;
const SPEAR_FRONT = 34;
const SHIELD_R = 16;

/** Where his spear's tip is (it lies along his rear forearm). */
export function spearTip(pose: SkeletonPose, facing: 1 | -1): Point2D {
  const { rear } = arms(pose, facing);
  return weaponAt(rear.hand, rear.elbow, SPEAR_FRONT).muzzle;
}

/** A bronze plate laid along one bone, from `a` to `b` (a greave or an arm guard). */
function bronzeGuard(ctx: Ctx, a: Point2D, b: Point2D, width: number) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = width + 2.4;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = '#c9822e';
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 215, 150, 0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** The Spartan's battle plate: a bronze muscle breastplate, shin greaves and forearm guards. */
export function battlePlate(pose: SkeletonPose) {
  const along = (a: Point2D, b: Point2D, from: number, to: number): [Point2D, Point2D] => [
    { x: a.x + (b.x - a.x) * from, y: a.y + (b.y - a.y) * from },
    { x: a.x + (b.x - a.x) * to, y: a.y + (b.y - a.y) * to },
  ];
  return {
    greaves: [along(pose.leftKnee, pose.leftFoot, 0.05, 0.8), along(pose.rightKnee, pose.rightFoot, 0.05, 0.8)],
    armGuards: [along(pose.leftElbow, pose.leftHand, 0.25, 0.85), along(pose.rightElbow, pose.rightHand, 0.25, 0.85)],
  };
}

function drawBattlePlate(ctx: Ctx, pose: SkeletonPose) {
  const plate = battlePlate(pose);
  ctx.save();
  ctx.shadowBlur = 0;
  for (const [a, b] of plate.greaves) bronzeGuard(ctx, a, b, 6);
  for (const [a, b] of plate.armGuards) bronzeGuard(ctx, a, b, 5);
  // The breastplate over the torso, with the chest and stomach muscles hammered into it
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#c9822e';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 1.8;
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 12, c.y + ny * 12 - 1);
  ctx.lineTo(c.x - nx * 12, c.y - ny * 12 - 1);
  ctx.lineTo(p.x - nx * 9 - sx * 0.05, p.y - ny * 9 - sy * 0.05);
  ctx.lineTo(p.x + nx * 9 - sx * 0.05, p.y + ny * 9 - sy * 0.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(80, 40, 10, 0.75)';
  ctx.lineWidth = 1.2;
  const at = (t: number, side: number) => ({
    x: c.x + sx * t + nx * side,
    y: c.y + sy * t + ny * side,
  });
  // Chest: two curves meeting in the middle
  for (const side of [1, -1]) {
    const a = at(0.12, 0);
    const m = at(0.32, side * 6);
    const e = at(0.2, side * 10);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo(m.x, m.y, e.x, e.y);
    ctx.stroke();
  }
  // Stomach: a line down the middle and two across
  const top = at(0.3, 0);
  const bottom = at(0.9, 0);
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(bottom.x, bottom.y);
  for (const t of [0.5, 0.7]) {
    const l = at(t, -6);
    const r = at(t, 6);
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * The Spartan's gear over the body: a bronze helmet with a red crest, a
 * leather war skirt, the spear in his rear hand and the round bronze
 * shield on his lead arm. In his top-level form (`plated`) he wears full
 * battle plate: a bronze muscle breastplate, shin greaves, forearm guards
 * and a closed helmet with glowing eye slits under a bigger crest.
 */
function drawSpartanGear(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1, plated = false, art = false) {
  const { lead, rear } = arms(pose, facing);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!art) {
    // (Gemini's art wears his skirt; his top-form plate is Gemini's)
    // War skirt: leather strips hanging from the waist
    const p = pose.pelvis;
    ctx.strokeStyle = '#6b4220';
    ctx.lineWidth = 3;
    ctx.shadowBlur = 0;
    for (const dx of [-7, -3.5, 0, 3.5, 7]) {
      ctx.beginPath();
      ctx.moveTo(p.x + dx, p.y - 2);
      ctx.lineTo(p.x + dx * 1.2, p.y + 11);
      ctx.stroke();
    }
    if (plated) drawBattlePlate(ctx, pose);
  }
  // The spear along the rear forearm: a dark shaft and a bronze leaf-shaped tip
  const spear = weaponAt(rear.hand, rear.elbow, SPEAR_FRONT);
  const butt = {
    x: rear.hand.x - spear.dir.x * SPEAR_BACK,
    y: rear.hand.y - spear.dir.y * SPEAR_BACK,
  };
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(butt.x, butt.y);
  ctx.lineTo(spear.muzzle.x, spear.muzzle.y);
  ctx.stroke();
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 2;
  ctx.stroke();
  const n = { x: -spear.dir.y, y: spear.dir.x };
  const t = spear.muzzle;
  ctx.fillStyle = '#ffcf7a';
  ctx.shadowColor = '#ffb347';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(t.x + spear.dir.x * 9, t.y + spear.dir.y * 9);
  ctx.lineTo(t.x + n.x * 3, t.y + n.y * 3);
  ctx.lineTo(t.x - spear.dir.x * 3, t.y - spear.dir.y * 3);
  ctx.lineTo(t.x - n.x * 3, t.y - n.y * 3);
  ctx.closePath();
  ctx.fill();
  if (!art) {
    // (Gemini's art wears his helmet)
    // Bronze helmet: a dome over the head, cheek guard down the face, a tall red crest front to back
    const h = pose.head;
    ctx.fillStyle = '#c9822e';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(h.x, h.y, 10.5, Math.PI, Math.PI * 2);
    ctx.lineTo(h.x + facing * 10.5, h.y + 7);
    ctx.lineTo(h.x + facing * 4, h.y + 9);
    ctx.lineTo(h.x + facing * 3, h.y + 1);
    ctx.lineTo(h.x - facing * 10.5, h.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // The crest: taller and sweeping further back in his battle plate
    const crest = plated ? 1.4 : 1;
    ctx.fillStyle = '#d6202f';
    ctx.shadowColor = '#ff2a2a';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.moveTo(h.x + facing * 9, h.y - 8);
    ctx.quadraticCurveTo(h.x, h.y - 26 * crest, h.x - facing * 16 * crest, h.y - 4);
    ctx.quadraticCurveTo(h.x - facing * 4, h.y - 14, h.x + facing * 9, h.y - 8);
    ctx.fill();
    if (plated) {
      // The closed helmet: bronze over the whole face, a T of dark slits, eyes glowing in the dark
      ctx.fillStyle = '#b8742a';
      ctx.strokeStyle = '#05050c';
      ctx.lineWidth = 1.6;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(h.x, h.y, 10.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#100a08';
      ctx.fillRect(h.x + facing * 1 - (facing < 0 ? 9 : 0), h.y - 2.5, 9, 3);
      ctx.fillRect(h.x + facing * 5 - 1.2, h.y - 1, 2.4, 9);
      ctx.fillStyle = '#ff6a1a';
      ctx.shadowColor = '#ff3b00';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(h.x + facing * 7, h.y - 1, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The shield on the lead forearm: a big bronze disc seen at an angle, its face to the enemy
  const fx = lead.hand.x - lead.elbow.x;
  const fy = lead.hand.y - lead.elbow.y;
  const centre = { x: lead.elbow.x + fx * 0.65, y: lead.elbow.y + fy * 0.65 };
  ctx.translate(centre.x, centre.y);
  ctx.rotate(Math.atan2(fy, fx));
  ctx.beginPath();
  ctx.ellipse(0, 0, SHIELD_R * 0.45, SHIELD_R, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#b8742a';
  ctx.strokeStyle = '#05050c';
  ctx.lineWidth = 3;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 10;
  ctx.stroke();
  ctx.fill();
  ctx.strokeStyle = '#ffcf7a';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

/** The Kid's crane (his top-level form): where it sits, how wide its wings reach, and how far they are raised (0..1). */
export function kidCrane(pose: SkeletonPose, time: number) {
  return {
    x: pose.chest.x,
    y: pose.chest.y - 6,
    span: 150,
    lift: 0.5 + 0.5 * Math.sin(time * 2.2),
  };
}

/**
 * The Kid's top-level form: a giant white crane behind him, wings spread
 * wide and slowly beating, its long neck rising over his head and a red
 * crown on top.
 */
function drawCraneSpirit(ctx: Ctx, pose: SkeletonPose, time: number, facing: 1 | -1) {
  const c = kidCrane(pose, time);
  if (propReady('crane') && propReady('craneWing')) {
    // Gemini's crane, standing on the floor just behind him and facing the way he does, its head over his.
    // One wing reaches back and one forward, both raised (clear above the timing circles) and slowly beating.
    // A spirit: see-through, so he stays easy to read in front of it.
    // (Its hanging wing feathers must stay out of the timing circles: hence it stands a step behind him, and the
    // wings are held high, never lower than about 46 degrees.)
    const s = 0.25;
    const feet = { x: pose.pelvis.x - facing * 6, y: 68 };
    const root = {
      x: feet.x + facing * (CRANE_WING_ROOT.x - PROP_PICTURES.crane.anchor.x) * s,
      y: feet.y + (CRANE_WING_ROOT.y - PROP_PICTURES.crane.anchor.y) * s,
    };
    const raise = 0.8 + c.lift * 0.35;
    ctx.save();
    ctx.globalAlpha *= 0.55;
    drawPropAt(ctx, 'craneWing', root.x, root.y, s * 0.75, facing * raise, facing > 0); // the far wing, reaching back
    drawPropAt(ctx, 'crane', feet.x, feet.y, s, 0, facing < 0);
    drawPropAt(ctx, 'craneWing', root.x, root.y, s * 0.8, -facing * raise, facing < 0); // the near wing, reaching forward
    ctx.restore();
    return;
  }
  const half = c.span / 2;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = '#bfe9ff';
  ctx.shadowBlur = 18;
  // Two wings: a sweep of long feathers fanning out from the shoulders
  for (const side of [-1, 1]) {
    const tipY = c.y - 40 - c.lift * 30;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.quadraticCurveTo(c.x + side * half * 0.5, tipY - 20, c.x + side * half, tipY);
    // The trailing edge, ragged with feather tips
    const feathers = 6;
    for (let i = 1; i <= feathers; i++) {
      const t = i / feathers;
      const fx = c.x + side * half * (1 - t * 0.75);
      const fy = tipY + 18 + t * 38;
      ctx.lineTo(fx + side * 6, fy - 8);
      ctx.lineTo(fx, fy);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(235, 246, 255, 0.28)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 246, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Black wingtips, like a real crane
    ctx.fillStyle = 'rgba(20, 22, 34, 0.8)';
    ctx.beginPath();
    ctx.arc(c.x + side * half, tipY, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The long neck rising over his head, the head turned toward the enemy, a red crown on top
  const neckTop = { x: c.x - facing * 6, y: pose.head.y - 46 };
  ctx.strokeStyle = 'rgba(235, 246, 255, 0.9)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y);
  ctx.quadraticCurveTo(c.x - facing * 26, pose.head.y - 10, neckTop.x, neckTop.y);
  ctx.stroke();
  ctx.fillStyle = 'rgba(235, 246, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(neckTop.x + facing * 4, neckTop.y, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd36b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(neckTop.x + facing * 10, neckTop.y);
  ctx.lineTo(neckTop.x + facing * 22, neckTop.y + 2);
  ctx.stroke();
  ctx.fillStyle = '#ff3b4a';
  ctx.shadowColor = '#ff3b4a';
  ctx.beginPath();
  ctx.arc(neckTop.x + facing * 3, neckTop.y - 4, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * The Kid: a white karate gi with crossed lapels, a black belt with its
 * ends hanging, and a white headband with a red sun on the forehead, its
 * tails fluttering behind him.
 */
function drawKidOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1, time: number) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // White gi jacket over the torso, flaring a little at the hem
  ctx.fillStyle = '#eef2fa';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 10, c.y + ny * 10);
  ctx.lineTo(c.x - nx * 10, c.y - ny * 10);
  ctx.lineTo(p.x - nx * 10 + sx * 0.15, p.y - ny * 10 + sy * 0.15);
  ctx.lineTo(p.x + nx * 10 + sx * 0.15, p.y + ny * 10 + sy * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // The crossed lapels: a V from the neck down to the belt
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#9aa6bf';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 5, c.y + ny * 5);
  ctx.lineTo(c.x + sx * 0.7, c.y + sy * 0.7);
  ctx.lineTo(c.x - nx * 5, c.y - ny * 5);
  ctx.stroke();
  // Black belt, its two ends hanging at the front
  const belt = { x: c.x + sx * 0.82, y: c.y + sy * 0.82 };
  ctx.strokeStyle = '#121218';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(belt.x + nx * 10.5, belt.y + ny * 10.5);
  ctx.lineTo(belt.x - nx * 10.5, belt.y - ny * 10.5);
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(belt.x + facing * 3, belt.y);
  ctx.lineTo(belt.x + facing * 5, belt.y + 9);
  ctx.moveTo(belt.x + facing * 3, belt.y);
  ctx.lineTo(belt.x + facing * 1, belt.y + 10);
  ctx.stroke();
  // Headband: a white band round the head, a red sun on the forehead, tails flowing back
  const h = pose.head;
  ctx.strokeStyle = '#f4f6fb';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 4;
  ctx.beginPath();
  ctx.moveTo(h.x - 9.5, h.y - 3);
  ctx.lineTo(h.x + 9.5, h.y - 3);
  ctx.stroke();
  const flutter = Math.sin(time * 9) * 2.5;
  const knot = { x: h.x - facing * 9, y: h.y - 3 };
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(knot.x, knot.y);
  ctx.quadraticCurveTo(knot.x - facing * 8, knot.y + 2 + flutter, knot.x - facing * 16, knot.y + 5 - flutter);
  ctx.moveTo(knot.x, knot.y);
  ctx.quadraticCurveTo(knot.x - facing * 7, knot.y + 6 - flutter, knot.x - facing * 13, knot.y + 11 + flutter);
  ctx.stroke();
  ctx.fillStyle = '#ff3b4a';
  ctx.shadowColor = '#ff3b4a';
  ctx.beginPath();
  ctx.arc(h.x + facing * 4, h.y - 3, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Where The Stallion's sunrise sits (his top-level form): a big low sun behind his shoulders. */
export function stallionSun(pose: SkeletonPose, time: number) {
  return {
    x: pose.chest.x,
    y: pose.chest.y + 6,
    radius: 52,
    rays: 14,
    turn: time * 0.15,
  };
}

/**
 * The Stallion's top-level form: he stands at the top of the long stone
 * steps at dawn, a huge golden sun rising behind him, its rays turning
 * slowly. The steps fall away behind his feet.
 */
function drawSunriseSteps(ctx: Ctx, pose: SkeletonPose, time: number) {
  const sun = stallionSun(pose, time);
  ctx.save();
  // Rays
  ctx.strokeStyle = 'rgba(255, 200, 90, 0.35)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ffb000';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  for (let i = 0; i < sun.rays; i++) {
    const a = sun.turn + (i / sun.rays) * Math.PI * 2;
    ctx.moveTo(sun.x + Math.cos(a) * (sun.radius + 8), sun.y + Math.sin(a) * (sun.radius + 8));
    ctx.lineTo(sun.x + Math.cos(a) * (sun.radius + 30), sun.y + Math.sin(a) * (sun.radius + 30));
  }
  ctx.stroke();
  // The sun itself: warm at the rim, pale gold in the middle
  const g = ctx.createRadialGradient(sun.x, sun.y, sun.radius * 0.2, sun.x, sun.y, sun.radius);
  g.addColorStop(0, 'rgba(255, 244, 200, 0.75)');
  g.addColorStop(1, 'rgba(255, 150, 40, 0.55)');
  ctx.fillStyle = g;
  ctx.shadowBlur = 30;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sun.radius, 0, Math.PI * 2);
  ctx.fill();
  // The steps, falling away below and behind him
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(20, 16, 30, 0.85)';
  ctx.strokeStyle = 'rgba(255, 200, 90, 0.55)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const w = 60 + i * 26;
    const y = 68 + i * 7;
    ctx.beginPath();
    ctx.rect(pose.pelvis.x - w / 2, y, w, 7);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The Stallion: grey sweats with a hood bunched at the neck, a black knit
 * beanie, and big red boxing gloves on both hands.
 */
function drawStallionOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1) {
  const c = pose.chest;
  const p = pose.pelvis;
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Grey sweatshirt over the torso
  ctx.fillStyle = '#5d6170';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 11, c.y + ny * 11);
  ctx.lineTo(c.x - nx * 11, c.y - ny * 11);
  ctx.lineTo(p.x - nx * 8, p.y - ny * 8);
  ctx.lineTo(p.x + nx * 8, p.y + ny * 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Sweat-darkened patch down the chest, and the hood bunched round the neck
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(30, 32, 44, 0.55)';
  ctx.beginPath();
  ctx.ellipse(c.x + sx * 0.35, c.y + sy * 0.35, 4.5, 8, Math.atan2(sy, sx) - Math.PI / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a8fa0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c.x, c.y - 1, 6, Math.PI * 0.95, Math.PI * 2.05);
  ctx.stroke();
  // Black knit beanie
  const h = pose.head;
  ctx.fillStyle = '#121218';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.arc(h.x - facing * 0.5, h.y - 1, 10, Math.PI * 1.02, Math.PI * 1.98);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#26262f';
  ctx.fillRect(h.x - 10.5, h.y - 3.2, 21, 3.4);
  // Big red boxing gloves, with a white cuff
  for (const [hand, elbow] of [
    [pose.leftHand, pose.leftElbow],
    [pose.rightHand, pose.rightElbow],
  ] as const) {
    const dx = hand.x - elbow.x;
    const dy = hand.y - elbow.y;
    const l = Math.hypot(dx, dy) || 1;
    const glove = { x: hand.x + (dx / l) * 2, y: hand.y + (dy / l) * 2 };
    ctx.fillStyle = '#e8eaf2';
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(hand.x - (dx / l) * 4, hand.y - (dy / l) * 4, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d6202f';
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ff4a3d';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(glove.x, glove.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Where Baba Yaga's gold coin halo sits and how wide it looks as it spins (1 = face on). */
export function coinHalo(pose: SkeletonPose, time: number) {
  return {
    center: { x: pose.head.x, y: pose.head.y + 8 },
    radius: 34,
    // Spinning round its vertical axis, but never quite edge-on so it never vanishes
    squash: Math.max(0.2, Math.abs(Math.cos(time * 1.4))),
  };
}

/**
 * Baba Yaga's top-level form: a huge gold assassin's coin spinning slowly
 * behind his head and shoulders like a halo. A milled rim, an inner ring and
 * a crossed-pistols mark. Flat shapes only, about the cost of the wings.
 * (His suit also gets gold trim, see drawBabaYagaOutfit.)
 */
function drawGoldCoinHalo(ctx: Ctx, pose: SkeletonPose, time: number) {
  const { center: c, radius: r, squash } = coinHalo(pose, time);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(squash, 1);
  ctx.globalAlpha *= 0.9;
  if (propReady('coin')) {
    // Gemini's gold coin (drawn below while it loads)
    drawPropAt(ctx, 'coin', 0, 0, r / COIN_R);
    ctx.restore();
    return;
  }
  // Face of the coin
  ctx.fillStyle = '#9a6a10';
  ctx.strokeStyle = '#ffd34d';
  ctx.shadowColor = '#ffb000';
  ctx.shadowBlur = 22;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  // Milled edge: ticks between the rim and the inner ring
  ctx.strokeStyle = '#ffe9a0';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const t = (i / 24) * Math.PI * 2;
    ctx.moveTo(Math.cos(t) * (r - 2), Math.sin(t) * (r - 2));
    ctx.lineTo(Math.cos(t) * (r - 7), Math.sin(t) * (r - 7));
  }
  ctx.stroke();
  ctx.strokeStyle = '#ffd34d';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r - 9, 0, Math.PI * 2);
  ctx.stroke();
  // Crossed pistols in the middle
  ctx.strokeStyle = '#ffe9a0';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * -13, 11);
    ctx.lineTo(side * 11, -11);
    // grip
    ctx.moveTo(side * -13, 11);
    ctx.lineTo(side * -17, 5);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Baba Yaga's suit, kept simple so it reads at game size: a dark jacket over
 * the torso, a white collar V and slicked-back hair. Gold-trimmed in his
 * top-level form, to match the coin halo.
 */
function drawBabaYagaOutfit(ctx: Ctx, pose: SkeletonPose, tier: FighterTier, facing: 1 | -1) {
  const c = pose.chest;
  const p = pose.pelvis;
  const along = (t: number) => ({
    x: c.x + (p.x - c.x) * t,
    y: c.y + (p.y - c.y) * t,
  });
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Jacket over the torso (as wide as the drawn body), edged in the combo colour
  const sx = p.x - c.x;
  const sy = p.y - c.y;
  const sl = Math.hypot(sx, sy) || 1;
  const nx = -sy / sl;
  const ny = sx / sl;
  const trim = tier.ascended ? '#ffc23a' : tier.color;
  ctx.fillStyle = '#0b0b12';
  ctx.strokeStyle = trim;
  ctx.lineWidth = tier.ascended ? 2 : 1.2;
  ctx.shadowColor = trim;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(c.x + nx * 10, c.y + ny * 10);
  ctx.lineTo(c.x - nx * 10, c.y - ny * 10);
  ctx.lineTo(p.x - nx * 6.5 + (sx / sl) * 3, p.y - ny * 6.5 + (sy / sl) * 3);
  ctx.lineTo(p.x + nx * 6.5 + (sx / sl) * 3, p.y + ny * 6.5 + (sy / sl) * 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // White shirt collar V (gold lapels in his top-level form)
  ctx.shadowBlur = 0;
  const v = along(0.3);
  ctx.strokeStyle = tier.ascended ? '#ffd34d' : '#f2f2f7';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(c.x - 4, c.y - 1);
  ctx.lineTo(v.x, v.y);
  ctx.lineTo(c.x + 4, c.y - 1);
  ctx.stroke();
  // Slicked-back hair: a dark cap swept into a point behind the head
  const h = pose.head;
  const back = -facing;
  ctx.fillStyle = '#0d0d16';
  ctx.strokeStyle = tier.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = tier.color;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(h.x + facing * 8, h.y - 4);
  ctx.quadraticCurveTo(h.x, h.y - 13, h.x + back * 10, h.y - 6);
  ctx.lineTo(h.x + back * 13, h.y + 1);
  ctx.quadraticCurveTo(h.x + back * 6, h.y - 4, h.x + facing * 8, h.y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Barrel lengths past the hand. Big on purpose: the guns must read at game size. */
const PISTOL_LENGTH = 18;
const SHOTGUN_LENGTH = 32;
/** Gemini's gun pictures are fully drawn (not a thin line), so they read at a smaller size: this much of the length */
const GUN_PICTURE_SIZE = { pistol: 1.05, shotgun: 0.98 } as const;

/** A weapon gripped in a hand: which way it points (along the forearm) and where its muzzle is. */
function weaponAt(hand: Point2D, elbow: Point2D, length: number) {
  const dx = hand.x - elbow.x;
  const dy = hand.y - elbow.y;
  const l = Math.hypot(dx, dy) || 1;
  const dir = { x: dx / l, y: dy / l };
  return {
    dir,
    muzzle: { x: hand.x + dir.x * length, y: hand.y + dir.y * length },
  };
}

/** The lead (gun) arm and the rear arm. Facing left mirrors the pose, which swaps the sides. */
function arms(pose: SkeletonPose, facing: 1 | -1) {
  const left = { hand: pose.leftHand, elbow: pose.leftElbow };
  const right = { hand: pose.rightHand, elbow: pose.rightElbow };
  return facing > 0 ? { lead: left, rear: right } : { lead: right, rear: left };
}

/** Which way a chair or plank held in both hands points: from the rear hand of the move's own pose to its lead one. */
function twoHandedAim(pose: SkeletonPose, facing: 1 | -1): Point2D {
  const { lead, rear } = arms(pose, facing);
  const dx = lead.hand.x - rear.hand.x;
  const dy = lead.hand.y - rear.hand.y;
  const l = Math.hypot(dx, dy);
  return l > 3 ? { x: dx / l, y: dy / l } : weaponAt(lead.hand, lead.elbow, 1).dir;
}

/** The drawn fist further along `d` (a drawn far arm can reach past the near one): it holds the chair or plank. */
function frontFist(pose: SkeletonPose, facing: 1 | -1, d: Point2D): Point2D {
  const { lead, rear } = arms(pose, facing);
  const along = (p: Point2D) => p.x * d.x + p.y * d.y;
  return along(rear.hand) > along(lead.hand) ? rear.hand : lead.hand;
}

/** The muzzle of the gun firing this pose's shot, if it fires. */
export function muzzlePoint(move: SkeletonPose, facing: 1 | -1, hero?: string): Point2D | undefined {
  if (!move.shot || !move.bladeSlash) return undefined;
  const held = hero === 'babaYaga' && move.prop === 'shotgun' ? shotgunHeld(move, facing) : undefined;
  if (held) {
    const { lead } = arms(alongShotgun(held, facing), facing);
    return gunMuzzle(held, lead.hand, lead.elbow);
  }
  const pistol = hero === 'babaYaga' && move.prop === 'pistol' ? pistolHeld(move, facing) : undefined;
  const pose = pistol ? gunArmLeads(pistol, facing) : hero && heroSpritesReady(hero) ? heroDrawnPose(hero, move, facing) : move;
  const { lead, rear } = arms(pose, facing);
  const arm = pose.shot === 'rear' ? rear : lead;
  if (hero && (pose.prop === 'pistol' || pose.prop === 'pistols' || pose.prop === 'shotgun')) {
    // A drawn fighter's hand piece with the gun in it (the lead hand is the near one facing right, the far one left)
    const leadNear = facing > 0;
    const near = pose.shot === 'rear' ? !leadNear : leadNear;
    const m = heroGunMuzzle(hero, pose, facing, near ? 'near' : 'far', pose.prop === 'shotgun' ? 'shotgun' : 'pistol');
    if (m) return m;
  }
  return gunMuzzle(pose, arm.hand, arm.elbow);
}

/** Where the gun in this hand fires from: Gemini's gun pictures are held by the grip, so their bore sits above the hand */
function gunMuzzle(pose: SkeletonPose, hand: Point2D, elbow: Point2D): Point2D {
  const gun = pose.prop === 'shotgun' ? 'shotgun' : 'pistol';
  const length = gun === 'shotgun' ? SHOTGUN_LENGTH : PISTOL_LENGTH;
  if ((pose.prop === 'pistol' || pose.prop === 'pistols' || pose.prop === 'shotgun') && propReady(gun)) {
    const drawn = length * GUN_PICTURE_SIZE[gun];
    const { dir, muzzle } = weaponAt(hand, elbow, drawn);
    const rise = (GUN_RISE[gun] * drawn) / GUN_BORE[gun];
    const up = dir.x < 0 ? { x: -dir.y, y: dir.x } : { x: dir.y, y: -dir.x };
    return { x: muzzle.x + up.x * rise, y: muzzle.y + up.y * rise };
  }
  return weaponAt(hand, elbow, length).muzzle;
}

/**
 * Pistol(s), shotgun or pencil. The bullet streak is the pose's trail and
 * the flash is drawShotFlash. In the top-level form a red laser sight runs
 * out from the lead gun.
 */
function drawHandWeapons(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, laser: boolean, only?: 'lead' | 'rear', color?: string) {
  const { lead, rear } = arms(pose, facing);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  /** Stroke the current path with a dark outline, then bright on top, so it stands out from the neon body. */
  const outlined = (width: number, color: string) => {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#05050c';
    ctx.lineWidth = width + 3;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  if (pose.prop === 'pencil') {
    const { dir, muzzle: tip } = weaponAt(lead.hand, lead.elbow, 13);
    ctx.beginPath();
    ctx.moveTo(lead.hand.x - dir.x * 3, lead.hand.y - dir.y * 3);
    ctx.lineTo(tip.x, tip.y);
    outlined(3, '#ffd23f');
    ctx.restore();
    return;
  }

  /**
   * Gemini's gun picture in the hand, along the forearm, its muzzle `length` ahead of the hand. Kept upright: when it
   * points left it's mirrored rather than turned upside down.
   */
  const gunPicture = (name: 'pistol' | 'shotgun', hand: Point2D, elbow: Point2D, length: number) => {
    const { dir } = weaponAt(hand, elbow, length);
    const left = dir.x < 0;
    const angle = Math.atan2(dir.y, dir.x) + (left ? Math.PI : 0);
    drawPropAt(ctx, name, hand.x, hand.y, (length * GUN_PICTURE_SIZE[name]) / GUN_BORE[name], angle, left, 0, color);
  };
  const pistol = (hand: Point2D, elbow: Point2D) => {
    if (propReady('pistol')) {
      gunPicture('pistol', hand, elbow, PISTOL_LENGTH);
      return;
    }
    const { dir, muzzle } = weaponAt(hand, elbow, PISTOL_LENGTH);
    ctx.beginPath();
    ctx.moveTo(hand.x - dir.x * 2, hand.y - dir.y * 2);
    ctx.lineTo(muzzle.x, muzzle.y);
    // Grip, hanging below the slide
    ctx.moveTo(hand.x, hand.y);
    ctx.lineTo(hand.x - dir.x * 3 - dir.y * 8, hand.y - dir.y * 3 + dir.x * 8);
    outlined(6, '#e6eaf7');
  };
  // `only`: just the gun in the lead hand (with the laser) or just the rear pistol, for a drawn fighter whose two
  // hands are drawn at different depths (each gun goes in under its own hand)
  if (only === 'rear') {
    if (pose.prop === 'pistols') pistol(rear.hand, rear.elbow);
    ctx.restore();
    return;
  }
  const gunLength = pose.prop === 'shotgun' ? SHOTGUN_LENGTH : PISTOL_LENGTH;
  const { dir, muzzle } = weaponAt(lead.hand, lead.elbow, gunLength);
  if (pose.prop === 'shotgun' && propReady('shotgun')) {
    gunPicture('shotgun', lead.hand, lead.elbow, SHOTGUN_LENGTH);
  } else if (pose.prop === 'shotgun') {
    ctx.beginPath();
    ctx.moveTo(lead.hand.x - dir.x * 24, lead.hand.y - dir.y * 24 + 3);
    ctx.lineTo(lead.hand.x - dir.x * 13, lead.hand.y - dir.y * 13);
    ctx.lineTo(muzzle.x, muzzle.y);
    outlined(6, '#e6eaf7');
    // Wooden pump grip under the barrel
    ctx.beginPath();
    ctx.moveTo(lead.hand.x + dir.x * 4 - dir.y * 3, lead.hand.y + dir.y * 4 + dir.x * 3);
    ctx.lineTo(lead.hand.x + dir.x * 14 - dir.y * 3, lead.hand.y + dir.y * 14 + dir.x * 3);
    outlined(5, '#b8875a');
  } else {
    pistol(lead.hand, lead.elbow);
    if (pose.prop === 'pistols' && !only) pistol(rear.hand, rear.elbow);
  }

  if (laser) drawLaserSight(ctx, gunMuzzle(pose, lead.hand, lead.elbow), dir);

  ctx.restore();
}

/** The top-level form's red laser sight, out from a muzzle along `dir` */
function drawLaserSight(ctx: Ctx, from: Point2D, dir: Point2D) {
  ctx.save();
  ctx.globalAlpha *= 0.6;
  ctx.strokeStyle = '#ff2a3d';
  ctx.shadowColor = '#ff2a3d';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(from.x + dir.x * 260, from.y + dir.y * 260);
  ctx.stroke();
  ctx.restore();
}

/**
 * The muzzle flash for a pose that fires: a bold white starburst at the
 * muzzle and a white core down the tracer. Drawn AFTER the slash
 * crescent (the bullet streak), or the streak would cover it.
 */
export function drawShotFlash(ctx: Ctx, pose: SkeletonPose, facing: 1 | -1, hero?: string) {
  ctx.save();
  const m = muzzlePoint(pose, facing, hero);
  if (m && pose.bladeSlash) {
    const e = pose.bladeSlash.end;
    const a = Math.atan2(e.y - m.y, e.x - m.x);
    const big = pose.prop === 'shotgun' ? 1.5 : 1;
    // White core down the tracer
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = '#ffd27a';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(m.x, m.y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();
    // Starburst: a glowing orange disc with eight white spikes, the longest pointing down the barrel
    ctx.fillStyle = 'rgba(255, 170, 60, 0.85)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(m.x, m.y, 9 * big, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = (i % 2 === 1 ? 4 : i === 0 ? 24 : 14) * big;
      const t = a + (i * Math.PI) / 8;
      ctx.lineTo(m.x + Math.cos(t) * r, m.y + Math.sin(t) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** The One's ripple rings where a strike lands: two thin ellipses round the end of the trail. */
export function drawImpactRipple(ctx: Ctx, pose: SkeletonPose) {
  const e = pose.bladeSlash?.end;
  if (!e) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(160, 255, 190, 0.8)';
  ctx.shadowColor = '#39ff6a';
  ctx.shadowBlur = 12;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(e.x, e.y, 6, 14, 0, 0, Math.PI * 2);
  ctx.moveTo(e.x + 11, e.y);
  ctx.ellipse(e.x, e.y, 11, 24, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Crescent-shaped slash: thick in the middle, tapering to points at both ends. */
export function drawSlashCrescent(
  ctx: CanvasRenderingContext2D,
  slash: { start: Point2D; end: Point2D; curveOffset: number; color: string }
) {
  const midX = (slash.start.x + slash.end.x) / 2;
  const midY = (slash.start.y + slash.end.y) / 2 + slash.curveOffset;
  // Push the outer curve away from the chord to give the crescent its thickness.
  const dx = slash.end.x - slash.start.x;
  const dy = slash.end.y - slash.start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const side = slash.curveOffset >= 0 ? 1 : -1;
  const thick = 9;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(slash.start.x, slash.start.y);
  ctx.quadraticCurveTo(midX + nx * thick * side, midY + ny * thick * side, slash.end.x, slash.end.y);
  ctx.quadraticCurveTo(midX - nx * thick * 0.4 * side, midY - ny * thick * 0.4 * side, slash.start.x, slash.start.y);
  ctx.closePath();
  ctx.fillStyle = colorWithAlpha(slash.color, 0.55);
  ctx.shadowColor = slash.color;
  ctx.shadowBlur = 26;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(slash.start.x, slash.start.y);
  ctx.quadraticCurveTo(midX + nx * thick * 0.5 * side, midY + ny * thick * 0.5 * side, slash.end.x, slash.end.y);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.2;
  ctx.shadowBlur = 12;
  ctx.stroke();
  ctx.restore();
}

function colorWithAlpha(hex: string, alpha: number): string {
  if (hex.startsWith('#') && hex.length === 7) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return hex;
}
