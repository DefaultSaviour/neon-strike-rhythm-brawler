/**
 * Which note of the song sounds on each hit, for the hit tone (see hitTone.ts).
 *
 * The loudest frequency on a beat is often a drum, and a tone at a drum's pitch sounds wrong next to the music. So this
 * looks at the whole song first: how high it is tuned, and which seven notes it is written in. Each hit then gets the one
 * of those seven that sounds loudest at that moment.
 */

/** Where melodies and chords are: above the kick and the bass, below the cymbals */
const LOW_HZ = 180;
const HIGH_HZ = 1400;

export interface Peak {
  hz: number;
  weight: number;
}

/** The clear tones in an FFT result: its peaks, each placed between the bins with a parabola. `binHz`: the width of a bin. */
export function tonesIn(re: ArrayLike<number>, im: ArrayLike<number>, binHz: number): Peak[] {
  const power = (k: number) => re[k] * re[k] + im[k] * im[k];
  const from = Math.max(2, Math.floor(LOW_HZ / binHz));
  const to = Math.min(re.length / 2 - 2, Math.ceil(HIGH_HZ / binHz));
  const peaks: Peak[] = [];
  for (let k = from; k <= to; k++) {
    const p = power(k);
    if (!(p > 1e-12) || p < power(k - 1) || p <= power(k + 1)) continue;
    const a = Math.log(power(k - 1) + 1e-12);
    const b = Math.log(p);
    const c = Math.log(power(k + 1) + 1e-12);
    const bend = a - 2 * b + c;
    const shift = Math.abs(bend) > 1e-9 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : 0;
    // (the root: one loud tone does not drown the rest of the chord)
    peaks.push({ hz: (k + shift) * binHz, weight: Math.sqrt(p) });
  }
  return peaks;
}

/** Semitones above A4, not rounded */
const semitones = (hz: number) => 12 * Math.log2(hz / 440);
const pitchClass = (semitone: number) => ((Math.round(semitone) % 12) + 12) % 12;

/** How strongly each step above the keynote belongs to a major and to a minor key (Krumhansl's listening tests) */
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const MINOR_STEPS = [0, 2, 3, 5, 7, 8, 10];

function likeness(a: number[], b: number[]): number {
  const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
  const [ma, mb] = [mean(a), mean(b)];
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += (a[i] - ma) * (b[i] - mb);
    aa += (a[i] - ma) ** 2;
    bb += (b[i] - mb) ** 2;
  }
  return ab / Math.sqrt(aa * bb + 1e-12);
}

export interface SongKey {
  /** How much higher than usual the song is tuned (semitones, -0.5 to 0.5) */
  tuning: number;
  /** The seven notes it is written in (0 = A, 1 = A sharp, ...) */
  scale: number[];
}

/** A song's tuning and scale, and the note each hit gets (Hz, between A4 and the A above; undefined: nothing sounded). */
export function keyAndNotes(hits: Peak[][]): { key: SongKey; notes: (number | undefined)[] } {
  // Tuning: how far the tones lie from the usual notes, on average (round a circle, as half a semitone up is half a semitone down)
  let x = 0;
  let y = 0;
  for (const peaks of hits)
    for (const { hz, weight } of peaks) {
      const a = semitones(hz) * Math.PI * 2;
      x += Math.cos(a) * weight;
      y += Math.sin(a) * weight;
    }
  const tuning = x || y ? Math.atan2(y, x) / (Math.PI * 2) : 0;

  // How much of each of the twelve notes there is: in every hit, and in the song (each hit counts the same)
  const all: number[] = new Array(12).fill(0);
  const each = hits.map((peaks) => {
    const has: number[] = new Array(12).fill(0);
    for (const { hz, weight } of peaks) has[pitchClass(semitones(hz) - tuning)] += weight;
    const sum = has.reduce((s, v) => s + v, 0);
    if (sum > 0) for (let i = 0; i < 12; i++) all[i] += (has[i] /= sum);
    return sum > 0 ? has : null;
  });

  let best = -Infinity;
  let scale = MINOR_STEPS;
  for (let root = 0; root < 12; root++)
    for (const [profile, steps] of [[MAJOR, MAJOR_STEPS], [MINOR, MINOR_STEPS]]) {
      const fit = likeness(all, all.map((_, i) => profile[(i - root + 12) % 12]));
      if (fit > best) {
        best = fit;
        scale = steps.map((s) => (s + root) % 12);
      }
    }

  const songSum = all.reduce((s, v) => s + v, 0) || 1;
  const notes = each.map((has) => {
    if (!has) return undefined;
    // (the song's favourite notes win when two sound about as loud)
    const score = (i: number) => has[i] + (0.5 * all[i]) / songSum;
    const note = scale.reduce((a, b) => (score(b) > score(a) ? b : a));
    return 440 * 2 ** ((note + tuning) / 12);
  });
  return { key: { tuning, scale: [...scale].sort((a, b) => a - b) }, notes };
}
