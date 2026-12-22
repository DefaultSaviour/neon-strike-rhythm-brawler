import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Point2D, SkeletonPose } from '../types/game';
import { getOrientedPose } from '../game/animations';
import { comboDuration, comboFrame, COMBO_SNAP_SEC } from '../game/combo';
import { getHero } from '../game/heroes';
import { posedFor } from './fighterArt';
import { heroDrawnArm, heroSpritesReady, heroStanding } from './heroSprites';

const hero = getHero('babaYaga');
const facings = [1, -1] as const;
const orient = (facing: 1 | -1) => (p: SkeletonPose) => (facing > 0 ? p : getOrientedPose(p, 'left'));
const angle = (a: Point2D, b: Point2D) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const turn = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

/** The angles of his drawn arm bones, `t` seconds into a move */
function armsAt(name: string, facing: 1 | -1, t: number) {
  const move = hero.moves.find((m) => m.name === name)!;
  const top = move.tier === 5;
  const rest = orient(facing)(hero.idlePose);
  const pose = comboFrame(t, rest, move.sequence!, rest, 0, orient(facing)).pose;
  const drawn = posedFor(pose, 'babaYaga', facing, top);
  const stood = heroStanding('babaYaga', pose, top);
  const near = heroDrawnArm('babaYaga', stood, facing, 'near', top)!.shoulder;
  const far = heroDrawnArm('babaYaga', stood, facing, 'far', top)!.shoulder;
  return [angle(near, drawn.leftElbow), angle(drawn.leftElbow, drawn.leftHand), angle(far, drawn.rightElbow), angle(drawn.rightElbow, drawn.rightHand)];
}

describe("Baba Yaga's arms", () => {
  beforeAll(() => {
    // (his pictures count as loaded: only where his arms are drawn is tested)
    vi.stubGlobal('Image', class { complete = true; naturalWidth = 1; onload = () => {}; set src(_: string) { this.onload(); } });
    heroSpritesReady('babaYaga');
  });
  afterAll(() => vi.unstubAllGlobals());

  it('never jump from one pose to another in his pistol moves', () => {
    expect(heroSpritesReady('babaYaga')).toBe(true);
    const step = 0.0005;
    for (const move of hero.moves.filter((m) => m.sequence!.every((k) => k.prop === 'pistol'))) {
      for (const facing of facings) {
        let last = armsAt(move.name, facing, COMBO_SNAP_SEC + step);
        for (let t = COMBO_SNAP_SEC + 2 * step; t < comboDuration(move.sequence!); t += step) {
          const now = armsAt(move.name, facing, t);
          now.forEach((a, i) => { if (turn(a, last[i]) > 14) expect.fail(`${move.name}, facing ${facing}, bone ${i}, ${Math.round(t * 1000)} ms: ${turn(a, last[i]).toFixed()} degrees at once`); });
          last = now;
        }
      }
    }
  });

  it('unfold up and over in Elbow-Shot: his gun arm never bends backwards', () => {
    const move = hero.moves.find((m) => m.name === 'Elbow-Shot')!;
    for (const facing of facings) for (let t = COMBO_SNAP_SEC + 0.001; t < comboDuration(move.sequence!) - 0.15; t += 0.004) {
      const arm = armsAt('Elbow-Shot', facing, t);
      // (his gun arm is the near one facing right and the far one facing left)
      const [upper, fore] = facing > 0 ? arm : arm.slice(2);
      const bend = facing * ((((fore - upper) % 360) + 540) % 360 - 180);
      expect(bend > 25, `facing ${facing}, ${Math.round(t * 1000)} ms, bent ${bend.toFixed()}`).toBe(false);
    }
  });

  it('hang straight down at his sides at the end of Blacklisted', () => {
    const move = hero.moves.find((m) => m.name === 'Blacklisted')!;
    for (const facing of facings) for (const a of armsAt('Blacklisted', facing, comboDuration(move.sequence!) - 0.15)) expect(turn(a, 90)).toBeLessThan(15);
  });

  it('only hold the pistol in both hands when the pose says so', () => {
    const [elbow, , shot] = hero.moves.find((m) => m.name === 'Elbow-Shot')!.sequence!;
    expect(elbow.twoHands ?? 0).toBe(0);
    expect(shot.twoHands ?? 0).toBe(0);
    expect(hero.idlePose.twoHands).toBe(1);
    expect(hero.moves.find((m) => m.name === 'Double Tap')!.sequence!.every((k) => k.twoHands === 1)).toBe(true);
  });
});
