import { describe, expect, it } from 'vitest';
import { foldIntoOctave, HIT_TONE_FALLBACK_HZ, HIT_TONE_LOW_HZ } from './hitTone';

describe('foldIntoOctave', () => {
  it('moves a bass note up by octaves into the tone register', () => {
    expect(foldIntoOctave(55)).toBeCloseTo(220); // A1 -> A3
    expect(foldIntoOctave(49)).toBeCloseTo(392); // G1 -> G4
  });

  it('moves a high note down by octaves', () => {
    expect(foldIntoOctave(3520)).toBeCloseTo(220); // A7 -> A3
  });

  it('keeps the same musical note (only whole octaves)', () => {
    for (const hz of [41.2, 98, 233, 1000, 5000]) {
      const ratio = foldIntoOctave(hz) / hz;
      expect(Math.log2(ratio) % 1).toBeCloseTo(0, 9);
      expect(foldIntoOctave(hz)).toBeGreaterThanOrEqual(HIT_TONE_LOW_HZ);
      expect(foldIntoOctave(hz)).toBeLessThan(HIT_TONE_LOW_HZ * 2);
    }
  });

  it('falls back to A3 for missing or broken pitches', () => {
    expect(foldIntoOctave(0)).toBe(HIT_TONE_FALLBACK_HZ);
    expect(foldIntoOctave(NaN)).toBe(HIT_TONE_FALLBACK_HZ);
  });
});
