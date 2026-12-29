/**
 * How late a chart is against the drums you hear.
 *
 * The chart maker listens to the kick and the bass only. Many songs turn the bass down under every
 * kick, so it finds the bass coming back and not the click of the drum: 30 to 55 ms late. The click
 * is sharp in the higher sounds, so look there, at all the notes together. The lateness is not the
 * same in every part of a song (up to 20 ms either way), so this is the best single number for it.
 */

/** Never move a chart further than this, so the quieter parts do not come too early */
const MOST_LAG_MS = 40;
/** Below this nobody can feel it, and the measurement itself is not that exact */
const LEAST_LAG_MS = 6;
/** How far the attack must stand out from the sounds around it to be trusted */
const CLEAR = 1.2;
const REACH_MS = 110;
/** Where the click can be: this long before the enemy, or a little after it */
const BEFORE_MS = 65;
const AFTER_MS = 20;
/** A drum is a few sounds within some 15 ms (click, slap, hiss): find the middle of them */
const BLUR_MS = 8;

export function drumLagSec(times: readonly number[], mono: Float32Array, sampleRate: number): number {
  const step = Math.round(sampleRate / 1000);
  const count = Math.floor(mono.length / step);
  if (times.length < 16 || count < 1000) return 0;

  // Loudness in every millisecond, without the bass (two gentle high-pass filters at 400 Hz)
  const keep = Math.exp((-2 * Math.PI * 400) / sampleRate);
  const sum = new Float64Array(count + 1);
  let x1 = 0, y1 = 0, y2 = 0;
  for (let m = 0; m < count; m++) {
    let e = 0;
    for (let i = m * step; i < (m + 1) * step; i++) {
      const a = keep * (y1 + mono[i] - x1);
      y2 = keep * (y2 + a - y1);
      x1 = mono[i];
      y1 = a;
      e += y2 * y2;
    }
    sum[m + 1] = sum[m] + Math.sqrt(e / step);
  }

  // How suddenly it gets louder there: the 4 ms after against the 4 ms before
  const rise = (m: number) =>
    m < 4 || m + 4 > count ? 0 : Math.max(0, Math.log((sum[m + 4] - sum[m]) / 4 + 1e-3) - Math.log((sum[m] - sum[m - 4]) / 4 + 1e-3));
  const total: number[] = [];
  for (let d = -REACH_MS - BLUR_MS; d <= REACH_MS + BLUR_MS; d++) {
    total.push(times.reduce((s, t) => s + rise(Math.round((t * sampleRate) / step) + d), 0));
  }
  const around = total.slice(BLUR_MS, -BLUR_MS).map((_, i) =>
    total.slice(i, i + 2 * BLUR_MS + 1).reduce((s, v, k) => s + v * (BLUR_MS + 1 - Math.abs(k - BLUR_MS)), 0)
  );
  let best = REACH_MS;
  for (let i = REACH_MS - BEFORE_MS; i <= REACH_MS + AFTER_MS; i++) if (around[i] > around[best]) best = i;
  const usual = [...around].sort((a, b) => a - b)[Math.floor(around.length / 2)];
  const late = REACH_MS - best;
  if (around[best] < CLEAR * usual || late < LEAST_LAG_MS) return 0;
  return Math.min(late, MOST_LAG_MS) / 1000;
}
