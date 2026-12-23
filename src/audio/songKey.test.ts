import { describe, expect, it } from 'vitest';
import { keyAndNotes, type Peak, tonesIn } from './songKey';

const hz = (semitone: number, tuning = 0) => 440 * 2 ** ((semitone + tuning) / 12);
/** A chord of the song, and a drum with a pitch of its own that is as loud */
const chord = (notes: number[], tuning = 0, drum?: number): Peak[] => [...notes.map((n) => ({ hz: hz(n, tuning), weight: 1 })), ...(drum === undefined ? [] : [{ hz: hz(drum, tuning), weight: 1.2 }])];

// A minor, its chords: Am, F, C, G, Dm, Em
const A_MINOR = [0, 2, 3, 5, 7, 8, 10];
const SONG = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5], [5, 8, 12], [7, 10, 14], [0, 3, 7], [0, 3, 7]];

describe('the note of a hit', () => {
  it('is in the scale of the song, and sounds in the music at that moment', () => {
    const { key, notes } = keyAndNotes(SONG.map((c) => chord(c)));
    expect(key.scale).toEqual(A_MINOR);
    notes.forEach((note, i) => {
      const step = Math.round(12 * Math.log2(note! / 440)) % 12;
      expect(SONG[i].map((n) => (n + 12) % 12)).toContain(step);
    });
  });

  it('is never the pitch of a drum that is not in the scale', () => {
    const { key, notes } = keyAndNotes(SONG.map((c, i) => chord(c, 0, i % 2 ? 1 : undefined)));
    expect(key.scale).toEqual(A_MINOR);
    for (const note of notes) expect(A_MINOR).toContain(Math.round(12 * Math.log2(note! / 440)) % 12);
  });

  it('is tuned to a song that is a little higher or lower than usual', () => {
    for (const tuning of [-0.3, 0.2]) {
      const { key, notes } = keyAndNotes(SONG.map((c) => chord(c, tuning)));
      expect(key.tuning).toBeCloseTo(tuning, 2);
      const off = 12 * Math.log2(notes[0]! / 440) - tuning;
      expect(Math.abs(off - Math.round(off))).toBeLessThan(0.01);
    }
  });

  it('is missing where the song is silent', () => {
    expect(keyAndNotes([[], chord([0, 3, 7])]).notes[0]).toBeUndefined();
  });
});

describe('tonesIn', () => {
  it('finds two notes that sound together, and leaves out the kick', () => {
    const n = 2048;
    const rate = 8000;
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    const wave = (t: number) => Math.sin((2 * Math.PI * 440 * t) / rate) + Math.sin((2 * Math.PI * 659.3 * t) / rate) + 3 * Math.sin((2 * Math.PI * 55 * t) / rate);
    for (let k = 0; k < n / 2; k++)
      for (let t = 0; t < n; t++) {
        const v = wave(t) * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / (n - 1)));
        re[k] += v * Math.cos((2 * Math.PI * k * t) / n);
        im[k] -= v * Math.sin((2 * Math.PI * k * t) / n);
      }
    const two = tonesIn(re, im, rate / n).sort((a, b) => b.weight - a.weight).slice(0, 2).map((p) => p.hz).sort((a, b) => a - b);
    expect(two[0]).toBeCloseTo(440, 0);
    expect(two[1]).toBeCloseTo(659.3, 0);
  });
});
