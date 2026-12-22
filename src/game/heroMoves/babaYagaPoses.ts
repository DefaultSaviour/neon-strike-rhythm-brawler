import { PoseRig } from '../enemyMotion';
import type { HeroPoseEdit } from '../heroPoses';

/**
 * Baba Yaga's poses drawn in the Pose Studio by the designer. They replace
 * the built-in keyframes of the moves named here (see babaYaga.ts); each
 * pose keeps the hit effect of the keyframe it replaces.
 */

/** A studio rig: joint positions, plus which way each elbow and knee bends (front arm, back arm, front leg, back leg). */
function pose(p: Omit<PoseRig, 'bends' | 'shoulderSpread'>, [frontArm, backArm, frontLeg, backLeg]: number[]): PoseRig {
  return { ...p, bends: { frontArm, backArm, frontLeg, backLeg }, shoulderSpread: 3 } as PoseRig;
}

export const BABA_YAGA_POSE_EDITS: Record<string, HeroPoseEdit> = {
  // (the first pose is the designer's, with the shotgun levelled at the enemy as it fires: they asked for it)
  'Shotgun Blast': {
    ms: [0, 200],
    poses: [
      pose({ pelvis: { x: 2, y: 14 }, chest: { x: 7.2, y: -15.5 }, head: { x: 11.7, y: -41.1 }, frontHand: { x: 46, y: 0.3 }, backHand: { x: 31, y: 0.3 }, frontFoot: { x: 24, y: 68 }, backFoot: { x: -22, y: 68 } }, [1, 1, -1, -1]),
      pose({ pelvis: { x: -6, y: 12 }, chest: { x: -11.2, y: -17.5 }, head: { x: -15.7, y: -43.1 }, frontHand: { x: 33.8, y: -15.9 }, backHand: { x: 27.8, y: -17.2 }, frontFoot: { x: 14, y: 68 }, backFoot: { x: -30, y: 68 } }, [1, 1, -1, -1]),
    ],
  },
};
