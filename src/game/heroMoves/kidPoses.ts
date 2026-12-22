import { PoseRig } from '../enemyMotion';
import type { HeroPoseEdit } from '../heroPoses';

/**
 * The Kid's poses drawn in the Pose Studio by the designer. They replace
 * the built-in keyframes of the moves named here (see theKid.ts); each
 * pose keeps the hit effect of the keyframe it replaces.
 */

/** A studio rig: joint positions, plus which way each elbow and knee bends (front arm, back arm, front leg, back leg). */
function pose(p: Omit<PoseRig, 'bends' | 'shoulderSpread'>, [frontArm, backArm, frontLeg, backLeg]: number[]): PoseRig {
  return { ...p, bends: { frontArm, backArm, frontLeg, backLeg }, shoulderSpread: 3 } as PoseRig;
}

export const KID_POSE_EDITS: Record<string, HeroPoseEdit> = {
  'The Crane': {
    ms: [0, 170],
    poses: [
      pose({ pelvis: { x: 0, y: 8 }, chest: { x: 0, y: -22 }, head: { x: 4.7, y: -47.6 }, frontHand: { x: 22, y: -54.7 }, backHand: { x: 23.4, y: -52.8 }, frontFoot: { x: 63, y: 6.3 }, backFoot: { x: 6, y: 68 } }, [-1, 1, 1, -1]),
      pose({ pelvis: { x: 0, y: 8 }, chest: { x: 0, y: -22 }, head: { x: 0, y: -48 }, frontHand: { x: 16.6, y: -60.6 }, backHand: { x: 12.7, y: -59.9 }, frontFoot: { x: 21.3, y: 56 }, backFoot: { x: -4, y: 68 } }, [-1, 1, -1, -1]),
    ],
  },
  'Crane Snap': {
    ms: [170, 0, 120],
    poses: [
      pose({ pelvis: { x: 0, y: 8 }, chest: { x: 0, y: -22 }, head: { x: 0, y: -48 }, frontHand: { x: 16.6, y: -60.6 }, backHand: { x: 12.7, y: -59.9 }, frontFoot: { x: 26.1, y: 49.4 }, backFoot: { x: -4, y: 68 } }, [-1, 1, -1, -1]),
      pose({ pelvis: { x: 0, y: 8 }, chest: { x: 0, y: -22 }, head: { x: -5, y: -47.5 }, frontHand: { x: 18.5, y: -56.2 }, backHand: { x: 15.8, y: -56.2 }, frontFoot: { x: -0.2, y: 68 }, backFoot: { x: 27.1, y: 42.7 } }, [-1, 1, -1, -1]),
      pose({ pelvis: { x: 0, y: 8 }, chest: { x: 0, y: -22 }, head: { x: -5, y: -47.5 }, frontHand: { x: 18.5, y: -56.2 }, backHand: { x: 15.8, y: -56.2 }, frontFoot: { x: 56.7, y: -19.4 }, backFoot: { x: 11.1, y: 68 } }, [-1, 1, 1, -1]),
    ],
  },
  'High Crane': {
    ms: [170, 120, 120],
    poses: [
      pose({ pelvis: { x: -9.4, y: 6.3 }, chest: { x: -9.4, y: -23.7 }, head: { x: -12.1, y: -49.6 }, frontHand: { x: -2.2, y: -61.7 }, backHand: { x: 5.2, y: -55.5 }, frontFoot: { x: 25.9, y: 41.3 }, backFoot: { x: -4.4, y: 68 } }, [-1, 1, -1, -1]),
      pose({ pelvis: { x: -9.4, y: 6.3 }, chest: { x: -5.8, y: -23.5 }, head: { x: -5.4, y: -49.5 }, frontHand: { x: 1.4, y: -61.4 }, backHand: { x: 8.8, y: -55.3 }, frontFoot: { x: 17.5, y: 58.7 }, backFoot: { x: 40.9, y: 40 } }, [-1, 1, -1, -1]),
      pose({ pelvis: { x: -9.4, y: 6.3 }, chest: { x: -5.8, y: -23.5 }, head: { x: -5.4, y: -49.5 }, frontHand: { x: -7.4, y: -56.6 }, backHand: { x: 11.4, y: -49.9 }, frontFoot: { x: -17.7, y: 68 }, backFoot: { x: 50.3, y: -14.1 } }, [-1, 1, -1, -1]),
    ],
  },
};
