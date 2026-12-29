import { describe, expect, it } from 'vitest';
import { drumLagSec } from './drumLag';

const SR = 44100;
const drums = Array.from({ length: 40 }, (_, i) => 1 + i * 0.4);

/** A click with a deep boom at every drum, over a bass that is quiet under the drum */
function song(): Float32Array {
  const x = new Float32Array(SR * 18);
  for (let i = 0; i < x.length; i++) x[i] = 0.2 * Math.sin((2 * Math.PI * 55 * i) / SR);
  let seed = 1;
  for (const t of drums) {
    const from = Math.round(t * SR);
    for (let k = 0; k < SR * 0.08; k++) {
      seed = (seed * 16807) % 2147483647;
      x[from + k] = 0.3 * (seed / 1073741823 - 1) * Math.exp(-k / (SR * 0.01)) + 0.4 * Math.sin((2 * Math.PI * 60 * k) / SR);
    }
  }
  return x;
}

describe('drumLagSec', () => {
  it('finds how late a chart is, to within 5 ms', () => {
    for (const late of [0.015, 0.025, 0.038]) {
      expect(Math.abs(drumLagSec(drums.map((t) => t + late), song(), SR) - late)).toBeLessThan(0.005);
    }
  });

  it('never moves a chart more than 40 ms', () => {
    expect(drumLagSec(drums.map((t) => t + 0.055), song(), SR)).toBe(0.04);
  });

  it('leaves a chart alone that is on the drums, or early', () => {
    expect(drumLagSec(drums, song(), SR)).toBe(0);
    expect(drumLagSec(drums.map((t) => t - 0.03), song(), SR)).toBe(0);
  });

  it('leaves a chart alone when there is no clear drum', () => {
    expect(drumLagSec(drums, new Float32Array(SR * 18), SR)).toBe(0);
  });
});
