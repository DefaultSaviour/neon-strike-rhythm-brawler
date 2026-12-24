import { describe, expect, it } from 'vitest';
import { firstLevel, frameDue, speedWatch } from './graphicsLevel';

const run = (watch: (ms: number, limit: number) => boolean, ms: number, seconds: number, limit = 22) => {
  let drops = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (watch(ms, limit)) drops++;
  return drops;
};

describe('how much a device has to draw', () => {
  it('starts low on a cheap phone, with pictures on other phones and weak computers, and at the top on a good computer', () => {
    expect(firstLevel({ touch: true, memory: 4 })).toBe(2);
    expect(firstLevel({ touch: true, memory: 8 })).toBe(1);
    expect(firstLevel({ touch: true })).toBe(1); // (an iPhone does not say)
    expect(firstLevel({ touch: false, memory: 4 })).toBe(1);
    expect(firstLevel({ touch: false, memory: 8, threads: 4 })).toBe(1);
    expect(firstLevel({ touch: false, memory: 8, threads: 8 })).toBe(0);
    expect(firstLevel({ touch: false, threads: 12 })).toBe(0); // (Safari and Firefox do not say how much memory)
    expect(firstLevel({ touch: true, firefox: true })).toBe(2);
    expect(firstLevel({ touch: false, firefox: true })).toBe(0);
    expect(firstLevel({ touch: false, asked: '1' })).toBe(1);
    expect(firstLevel({ touch: true, memory: 4, asked: 'x' })).toBe(2);
  });

  it('goes down within four seconds when frames are slow, however slow they are', () => {
    for (const ms of [25, 33, 100, 250]) expect(run(speedWatch(), ms, 4), `${ms} ms`).toBeGreaterThan(0);
  });

  it('stays where it is at 60 or 50 frames a second', () => {
    expect(run(speedWatch(), 16.7, 30)).toBe(0);
    expect(run(speedWatch(), 20, 30)).toBe(0);
    expect(run(speedWatch(), 33.3, 30, 36)).toBe(0);
  });

  it('draws 30 times a second on a slow device, on every kind of screen, and every frame on a fast one', () => {
    for (const hz of [60, 90, 120]) for (const [level, fps] of [[0, hz], [1, hz], [2, 30], [3, 30]] as const) {
      let drawn = 0;
      let last = 0;
      for (let i = 1; i <= hz * 10; i++) {
        // (the times a browser gives are not exact)
        const now = (i * 1000) / hz + (i % 3) * 0.4;
        if (!frameDue(now - last, level)) continue;
        drawn++;
        last = now;
      }
      expect(Math.abs(drawn / 10 - fps), `level ${level} at ${hz} Hz`).toBeLessThan(0.5);
    }
  });

  it('does not count a hitch, or a tab that was hidden', () => {
    const watch = speedWatch();
    let drops = 0;
    for (let i = 0; i < 2000; i++) if (watch(i % 40 === 0 ? 150 : i % 500 === 0 ? 5000 : 16.7, 22)) drops++;
    expect(drops).toBe(0);
  });
});
