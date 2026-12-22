import type { MoveKey, Point2D, SkeletonPose } from '../types/game';
import type { HeroDefinition, HeroId } from './heroes';

/**
 * Arms held out to both sides (a flex, a spin, the crane). The drawn fighters stand half turned to you, so facing one
 * way their near arm hangs from the shoulder at the back, and a pose that has it in front crossed both arms over the
 * chest or the face. In these poses the two arms swap, so they open wide as they do facing the other way.
 *
 * The poses are marked once (`wide`: the way he faces when they must swap) and swapped BEFORE two poses are blended,
 * so each arm turns smoothly from one to the other.
 */

/** Fighters whose arms cross facing right */
const OPENS_ARMS: HeroId[] = ['proWrestler', 'discoKing', 'scarecrow', 'stallion', 'lion', 'kid', 'theOne'];

type Side = NonNullable<SkeletonPose['wide']>;

/** The way this fighter faces when this pose's arms must swap, if any. (For a pose facing right.) */
function wideSide(hero: HeroId, pose: SkeletonPose): Side | undefined {
  const { leftHand: lead, rightHand: rear, chest } = pose;
  // (the White Swan with both arms up over her head: facing left, her near one would cross her face)
  if (hero === 'ballerina') return lead.y < pose.leftShoulder.y && rear.y < pose.rightShoulder.y ? 'left' : undefined;
  if (!OPENS_ARMS.includes(hero) || pose.flyingArm || pose.prop === 'pole' || pose.prop === 'post') return undefined;
  // (upright: lying in the air or on the floor, his arms are part of the dive)
  const upright = pose.pelvis.y - chest.y > 18;
  // (the Pro Wrestler's flex, with one fist closer in than the other)
  if (hero === 'proWrestler' && lead.y < chest.y && rear.y < chest.y && lead.x - chest.x > 4 && chest.x - rear.x > 4) return 'right';
  return upright && lead.x - chest.x > 15 && chest.x - rear.x > 15 && Math.abs(lead.y - rear.y) < 14 ? 'right' : undefined;
}

const shift = (p: Point2D, from: Point2D, to: Point2D): Point2D => ({ x: p.x + to.x - from.x, y: p.y + to.y - from.y });

/**
 * The pose with its two arms swapped, each still hanging from its own shoulder. Opening wide, each hand goes right to
 * where the other one was; the White Swan's keep their shape, so they still meet over her head.
 */
export function openArms(pose: SkeletonPose): SkeletonPose {
  const { leftShoulder: l, rightShoulder: r } = pose;
  if (pose.wide === 'right') return { ...pose, wide: undefined, leftElbow: pose.rightElbow, leftHand: pose.rightHand, rightElbow: pose.leftElbow, rightHand: pose.leftHand };
  return { ...pose, wide: undefined, leftElbow: shift(pose.rightElbow, r, l), leftHand: shift(pose.rightHand, r, l), rightElbow: shift(pose.leftElbow, l, r), rightHand: shift(pose.leftHand, l, r) };
}

/** This pose as it is drawn facing this way: its arms swapped if it must */
export function armsFor(pose: SkeletonPose, facing: Side): SkeletonPose {
  return pose.wide === facing ? openArms(pose) : pose;
}

/** The same for a keyframe */
export function keyArmsFor(key: MoveKey, facing: Side): MoveKey {
  if (key.wide !== facing) return key.wide ? { ...key, wide: undefined } : key;
  const p = key.pose;
  const { frontShoulder: f, backShoulder: b } = p;
  if (facing === 'right') return { ...key, wide: undefined, pose: { ...p, frontElbow: p.backElbow, frontHand: p.backHand, backElbow: p.frontElbow, backHand: p.frontHand } };
  return { ...key, wide: undefined, pose: { ...p, frontElbow: shift(p.backElbow, b, f), frontHand: shift(p.backHand, b, f), backElbow: shift(p.frontElbow, f, b), backHand: shift(p.frontHand, f, b) } };
}

/** A keyframe marked if its arms must swap */
export function markKey(hero: HeroId, key: MoveKey, poseOf: (key: MoveKey) => SkeletonPose): MoveKey {
  const wide = wideSide(hero, poseOf(key));
  return wide ? { ...key, wide } : key;
}

/** The fighter with every such pose marked. `poseOf`: a keyframe as a player pose. */
export function markWideArms(hero: HeroDefinition, poseOf: (key: MoveKey) => SkeletonPose): HeroDefinition {
  const mark = (pose: SkeletonPose): SkeletonPose => {
    const wide = wideSide(hero.id, pose);
    return wide ? { ...pose, wide } : pose;
  };
  return {
    ...hero,
    idlePose: mark(hero.idlePose),
    moves: hero.moves.map((m) =>
      m.still
        ? m
        : {
            ...m,
            pose: mark(m.pose),
            ...(m.restPose && { restPose: mark(m.restPose) }),
            ...(m.sequence && {
              sequence: m.sequence.map((k) => markKey(hero.id, k, poseOf)),
            }),
          }
    ),
  };
}
