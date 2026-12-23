/**
 * Hit tone: a soft, short note played when you strike an enemy (only when the player picks it in Options).
 *
 * To make it sound like part of the song instead of a random beep, we use the
 * note of the song's scale that sounds at that enemy's beat (see songKey.ts)
 * and move it up or down by whole octaves into a low, warm register.
 * Moving by octaves keeps it the same musical note, so it stays in key.
 */

/** Bottom of the register the tone is placed in (A3). The top is one octave up. */
export const HIT_TONE_LOW_HZ = 220;
/** Used when a note has no measured pitch (A3) */
export const HIT_TONE_FALLBACK_HZ = 220;

/** Shift a frequency by whole octaves until it lands in [lowHz, 2 * lowHz). */
export function foldIntoOctave(hz: number, lowHz = HIT_TONE_LOW_HZ): number {
  if (!(hz > 0) || !Number.isFinite(hz)) return HIT_TONE_FALLBACK_HZ;
  let f = hz;
  while (f < lowHz) f *= 2;
  while (f >= lowHz * 2) f /= 2;
  return f;
}
