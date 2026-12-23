import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Point2D, SkeletonPose } from '../types/game';
import { getOrientedPose } from '../game/animations';
import { comboDuration, comboFrame, COMBO_SNAP_SEC } from '../game/combo';
import { getHero, HEROES } from '../game/heroes';
import { keyToPlayerPose } from '../game/heroMoves/poseBuilder';
import { elbowBend, posedFor } from './fighterArt';
import { heroDrawnArm, heroSpritesReady, heroStanding } from './heroSprites';

const angle = (a: Point2D, b: Point2D) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
const turn = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);

const FIGHTERS = HEROES.map((h) => h.id);

describe('the arms as they are drawn', () => {
  beforeAll(() => {
    // (their pictures count as loaded: only where the arms are drawn is tested)
    vi.stubGlobal('Image', class { complete = true; naturalWidth = 1; onload = () => {}; set src(_: string) { this.onload(); } });
  });
  afterAll(() => vi.unstubAllGlobals());

  it.each(FIGHTERS)('%s: never snap across from one pose to the next', (id) => {
    expect(heroSpritesReady(id)).toBe(true);
    const hero = getHero(id);
    const jumps: string[] = [];
    for (const move of hero.moves.filter((m) => m.sequence && !m.still)) for (const facing of [1, -1] as const) {
      const orient = (p: SkeletonPose) => (facing > 0 ? p : getOrientedPose(p, 'left'));
      const rest = orient(move.restPose ?? hero.idlePose);
      const top = move.tier === 5;
      let last: number[] | undefined;
      for (let t = COMBO_SNAP_SEC + 0.002; t < comboDuration(move.sequence!); t += 0.001) {
        const pose = comboFrame(t, rest, move.sequence!, rest, 0, orient).pose;
        const p = posedFor(pose, id, facing, top);
        const stood = heroStanding(id, pose, top);
        const near = heroDrawnArm(id, stood, facing, 'near', top)!.shoulder;
        const far = heroDrawnArm(id, stood, facing, 'far', top)!.shoulder;
        const now = [angle(near, p.leftElbow), angle(p.leftElbow, p.leftHand), angle(far, p.rightElbow), angle(p.rightElbow, p.rightHand)];
        now.forEach((a, i) => { if (last && turn(a, last[i]) > 40) jumps.push(`${move.name} ${facing} ${Math.round(t * 1000)} ms, bone ${i}: ${turn(a, last[i]).toFixed()}`); });
        last = now;
      }
    }
    expect(jumps).toEqual([]);
  });

  // The rule: where an upper arm hangs down, the hand is never behind the elbow with the elbow pointing forward.
  // The Bride's hands are both on her sword, and an arm with a weapon in line with it stays on its aim.
  it.each(FIGHTERS.filter((id) => id !== 'bride'))('%s: no elbow bends backwards', (id) => {
    const hero = getHero(id);
    const wrong: string[] = [];
    let seen = 0;
    const look = (label: string, given: SkeletonPose, top: boolean) => {
      if (['pistol', 'pistols', 'shotgun', 'nunchaku'].includes(given.prop ?? '') || given.pelvis.y - given.chest.y < 20) return;
      for (const facing of [1, -1] as const) {
        const pose = facing > 0 ? given : getOrientedPose(given, 'left');
        const p = posedFor(pose, id, facing, top);
        const stood = heroStanding(id, pose, top);
        for (const side of ['near', 'far'] as const) {
          const [elbow, hand] = side === 'near' ? [p.leftElbow, p.leftHand] : [p.rightElbow, p.rightHand];
          const { upper, flex } = elbowBend(heroDrawnArm(id, stood, facing, side, top)!.shoulder, elbow, hand, facing);
          seen++;
          if (upper > 45 && upper < 150 && flex > 10 && upper + flex < 205) wrong.push(`${label} ${facing} ${side}: upper arm ${upper.toFixed()}, bent back ${flex.toFixed()}`);
        }
      }
    };
    look('default pose', hero.idlePose, false);
    look('default pose, top form', hero.idlePose, true);
    for (const m of hero.moves) {
      if (m.restPose) look(`tier ${m.tier} pose`, m.restPose, m.tier === 5);
      m.sequence?.forEach((k, i) => look(`${m.name} ${i + 1}`, keyToPlayerPose(k), m.tier === 5));
    }
    expect(seen).toBeGreaterThan(8);
    expect(wrong).toEqual([]);
  });

  it("the Bride's katana swings down past her hip, never up behind her head", () => {
    const hero = getHero('bride');
    const move = hero.moves.find((m) => m.name === 'Cut and Sheathe')!;
    let seen = 0;
    for (let t = COMBO_SNAP_SEC + 0.002; t < comboDuration(move.sequence!); t += 0.002) {
      const { bladeDir } = posedFor(comboFrame(t, hero.idlePose, move.sequence!, hero.idlePose, 0, (p) => p).pose, 'bride', 1);
      if (!bladeDir) continue;
      seen++;
      expect(bladeDir.x < 0 && bladeDir.y < 0, `${Math.round(t * 1000)} ms`).toBe(false);
    }
    expect(seen).toBeGreaterThan(20);
  });
});
