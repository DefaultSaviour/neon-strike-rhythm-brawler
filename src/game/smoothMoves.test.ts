import { describe, expect, it } from 'vitest';
import type { Point2D, SkeletonPose } from '../types/game';
import { getOrientedPose } from './animations';
import { comboDuration, comboFrame, COMBO_SNAP_SEC } from './combo';
import { getHero, HEROES } from './heroes';
import { keyToPlayerPose } from './heroMoves/poseBuilder';
import { armsFor } from './openArms';

const heroes = HEROES.map((h) => getHero(h.id));
const angle = (a: Point2D, b: Point2D) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const turn = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
const bones = (p: SkeletonPose) => [
  ['front upper arm', p.leftShoulder, p.leftElbow],
  ['front forearm', p.leftElbow, p.leftHand],
  ['rear upper arm', p.rightShoulder, p.rightElbow],
  ['rear forearm', p.rightElbow, p.rightHand],
  ['front thigh', p.leftHip, p.leftKnee],
  ['front shin', p.leftKnee, p.leftFoot],
  ['rear thigh', p.rightHip, p.rightKnee],
  ['rear shin', p.rightKnee, p.rightFoot],
] as const;

describe('every fighter moves smoothly from pose to pose', () => {
  it('no arm or leg snaps across in one instant after the hit', () => {
    const jumps: string[] = [];
    for (const hero of heroes) for (const move of hero.moves.filter((m) => m.sequence && !m.still)) for (const side of ['right', 'left'] as const) {
      const orient = (p: SkeletonPose) => getOrientedPose(p, side);
      const rest = orient(move.restPose ?? hero.idlePose);
      let last: number[] | undefined;
      for (let t = COMBO_SNAP_SEC + 0.002; t < comboDuration(move.sequence!); t += 0.001) {
        const b = bones(comboFrame(t, rest, move.sequence!, rest, 0, orient).pose);
        const now = b.map(([, from, to]) => angle(from, to));
        now.forEach((a, i) => { if (last && turn(a, last[i]) > 75) jumps.push(`${hero.id} ${move.name} ${side} ${Math.round(t * 1000)} ms: ${b[i][0]} ${turn(a, last[i]).toFixed()}`); });
        last = now;
      }
    }
    expect(jumps).toEqual([]);
  });
});

describe('arms held out to both sides', () => {
  const spin = getHero('discoKing').moves.find((m) => m.name === 'Disco Spin')!;

  it('open wide facing right: the near arm is the one behind him', () => {
    const p = armsFor(keyToPlayerPose(spin.sequence![0]), 'right');
    expect(p.leftHand.x).toBeLessThan(p.chest.x);
    expect(p.rightHand.x).toBeGreaterThan(p.chest.x);
    expect(p.wide).toBeUndefined();
  });

  it('are left alone facing left, and in a punch', () => {
    const left = getOrientedPose(keyToPlayerPose(spin.sequence![0]), 'left');
    expect(armsFor(left, 'left')).toBe(left);
    for (const m of getHero('kid').moves.filter((q) => q.tier === 1)) for (const k of m.sequence!) expect(k.wide, m.name).toBeUndefined();
  });
});

it('the Lion only covers his eyes until tier 4', () => {
  for (const m of getHero('lion').moves) for (const k of m.sequence!) expect(!!k.hides, m.name).toBe(m.tier < 4);
});
