import { describe, expect, it } from 'vitest';
import type { Enemy } from '../types/game';
import { hitsIn, planTough, thrownX, withTough } from './toughEnemies';

const BEAT = 0.42;
const song = (beats: number[], boss = Infinity) =>
  beats.map((b, i) => ({ id: `${i}`, targetTime: 2 + b * BEAT, lane: i % 2 ? 'right' : 'left', bossAttack: b >= boss, x: 0 }) as Enemy);
const every = Array.from({ length: 120 }, (_, i) => i);

describe('tough enemies', () => {
  it('come every two bars, then every bar in the second half, at the same place in the bar', () => {
    const e = song(every);
    const starts = [...planTough(e, BEAT).keys()].map((i) => e[i].targetTime);
    const apart = starts.slice(1).map((t, i) => Math.round((t - starts[i]) / BEAT));
    expect(apart.filter((b) => b === 8).length).toBeGreaterThan(4);
    expect(apart.filter((b) => b === 4).length).toBeGreaterThan(10);
    // (never more seldom again once they come faster)
    expect(apart).toEqual([...apart].sort((a, b) => b - a));
  });

  it('keep every press of the song on its beat', () => {
    const before = song(every);
    const after = withTough(before, BEAT);
    expect(after.length).toBeLessThan(before.length);
    expect(hitsIn(after)).toBe(before.length);
    const times = after.flatMap((e) => (e.thenAt === undefined ? [e.targetTime] : [e.targetTime, e.thenAt])).sort((a, b) => a - b);
    expect(times).toEqual(before.map((e) => e.targetTime));
  });

  it('never use half-beat pairs, a crowded place or the boss fight', () => {
    expect(planTough(song(every.map((b) => b / 2)), BEAT).size).toBe(0);
    const e = song(every, 60);
    for (const [a, b] of planTough(e, BEAT)) expect(e[a].bossAttack || e[b].bossAttack).toBe(false);
  });

  it('fly back after the first hit and are at the strike line on the second beat', () => {
    for (const lane of ['left', 'right'] as const) {
      const side = lane === 'left' ? -1 : 1;
      const e = { lane, targetTime: 10.42, thrownAt: 10, thrownFrom: side * 90 };
      expect(thrownX(e, 10, 78)).toBeCloseTo(side * 90, 5);
      expect(Math.abs(thrownX(e, 10.15, 78))).toBeGreaterThan(150);
      expect(thrownX(e, 10.42, 78)).toBeCloseTo(side * 78, 5);
      expect(Math.abs(thrownX(e, 10.5, 78))).toBeLessThan(78);
    }
  });
});
