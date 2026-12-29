/**
 * The time of every beat of a song, one by one.
 *
 * The songs drift a little, so one fixed tempo slides off the music: the fighters bounced more than
 * 80 ms off the beat for up to half of a song. The enemies are already on the real beat (see
 * beatSnap.ts), so the beats are read off them.
 *
 * `slotsPerBeat` is the grid the enemies sit on (2 = half beats, 4 = quarter beats in slow songs), and
 * `kickAt` says how hard the kick drum strikes at a time: the beat is where the kicks are.
 */
export function realBeats(times: readonly number[], bpm: number, slotsPerBeat: number, kickAt: (time: number) => number): number[] {
  if (times.length < 2) return [];
  const step = 60 / bpm / slotsPerBeat;
  const slots: number[] = [];
  for (let i = 0; i < times.length - 1; i++) {
    const n = Math.max(1, Math.round((times[i + 1] - times[i]) / step));
    for (let k = 0; k < n; k++) slots.push(times[i] + (k * (times[i + 1] - times[i])) / n);
  }
  slots.push(times[times.length - 1]);

  // Back to the start of the song, at the tempo of its first bars: an intro without drums has a beat too
  const bars = Math.min(slots.length - 1, slotsPerBeat * 8);
  const early = (slots[bars] - slots[0]) / bars;
  while (slots[0] - early >= 0) slots.unshift(slots[0] - early);

  const kicks = Array.from({ length: slotsPerBeat }, () => 0);
  const counts = [...kicks];
  slots.forEach((t, i) => {
    kicks[i % slotsPerBeat] += kickAt(t);
    counts[i % slotsPerBeat]++;
  });
  const mean = kicks.map((k, i) => k / Math.max(1, counts[i]));
  const onBeat = mean.indexOf(Math.max(...mean));
  return slots.filter((_, i) => i % slotsPerBeat === onBeat);
}
