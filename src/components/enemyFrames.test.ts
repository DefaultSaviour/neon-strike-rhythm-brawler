import { describe, expect, it } from 'vitest';
import { getActiveAnimations } from '../game/animationLibrary';
import { enemyPeriod, enemyPoseFor } from '../game/customAnimation';
import { ENEMY_MOTION_STYLES } from '../game/enemyMotion';
import { stepAt } from './enemyFrames';

describe('enemies drawn as one picture', () => {
  it('every movement really repeats after its period, so the kept pictures always fit', () => {
    const library = getActiveAnimations();
    for (const { id } of ENEMY_MOTION_STYLES) for (const band of ['sub', 'bass', 'high'] as const) for (const tier of [1, 2, 3] as const) {
      const period = enemyPeriod(id, band, tier, library);
      for (let beat = 0; beat < period; beat += 0.13) {
        const a = enemyPoseFor(id, beat, band, tier, library);
        const b = enemyPoseFor(id, beat + period, band, tier, library);
        for (const joint of ['head', 'pelvis', 'frontHand', 'backHand', 'frontFoot', 'backFoot'] as const) {
          expect(Math.hypot(a[joint].x - b[joint].x, a[joint].y - b[joint].y), `${id} ${band} ${tier} ${joint}`).toBeLessThan(0.01);
        }
      }
    }
  });

  it('a step is always one of the movement, on the beat and before the song starts too', () => {
    expect(stepAt(0, 2)).toBe(0);
    expect(stepAt(1, 2)).toBe(8);
    expect(stepAt(2, 2)).toBe(0);
    expect(stepAt(-0.5, 2)).toBe(12);
    for (let b = -5; b < 5; b += 0.07) expect(stepAt(b, 4)).toBeGreaterThanOrEqual(0);
  });
});
