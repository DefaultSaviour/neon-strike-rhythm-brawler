import { describe, expect, it } from 'vitest';
import { realBeats } from './realBeats';

/** A song that slows down from 150 to 140 BPM; the enemies leave gaps and sit on half or quarter beats */
function driftingSong(slotsPerBeat: number, firstBeat = 0) {
  const beats = [0.3];
  while (beats.length < 200) beats.push(beats[beats.length - 1] + 60 / (150 - beats.length / 20));
  const at = (q: number) => beats[Math.floor(q)] + (q % 1) * (beats[Math.floor(q) + 1] - beats[Math.floor(q)]);
  const times: number[] = [];
  for (let s = firstBeat * slotsPerBeat; s < 198 * slotsPerBeat; s++) if (s % slotsPerBeat === 0 ? s % 3 : s % 5 === 1) times.push(at(s / slotsPerBeat));
  const kickAt = (t: number) => (beats.some((b) => Math.abs(b - t) < 0.02) ? 1 : 0.1);
  return { beats, times, kickAt };
}

describe('realBeats', () => {
  for (const slotsPerBeat of [2, 4]) {
    it(`finds every beat of a song that drifts (${slotsPerBeat} places a beat)`, () => {
      const { beats, times, kickAt } = driftingSong(slotsPerBeat);
      const found = realBeats(times, 145, slotsPerBeat, kickAt);
      expect(found.length).toBeGreaterThan(190);
      for (const t of found) expect(Math.min(...beats.map((b) => Math.abs(b - t)))).toBeLessThan(0.005);
    });
  }

  it('goes back through an intro without enemies to the start of the song', () => {
    const { beats, times, kickAt } = driftingSong(2, 12);
    const found = realBeats(times, 145, 2, kickAt);
    expect(found[0]).toBeLessThan(0.45);
    expect(found[0]).toBeGreaterThanOrEqual(0);
    expect(Math.abs(found[0] - beats[0])).toBeLessThan(0.03);
  });

  it('gives nothing for a song without enemies', () => {
    expect(realBeats([], 140, 2, () => 0)).toEqual([]);
    expect(realBeats([1], 140, 2, () => 0)).toEqual([]);
  });
});
