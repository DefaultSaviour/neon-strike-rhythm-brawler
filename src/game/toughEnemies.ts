import type { Enemy, Lane } from '../types/game';

/**
 * Tough enemies (Hard mode, see hardMode.ts): one carries a shield and needs two hits, on two
 * beats one after the other. The first breaks the shield and throws it back, the second finishes it.
 * The second hit takes the place of the next enemy, so the presses stay on the same beats of the song.
 */

export const SHIELD_COLOR = '#ffd23f';

/** A tough enemy comes about every two bars, and every bar in the second half of the song */
const EVERY_BEATS = 8;
const EVERY_BEATS_LATER = 4;
/** None among the first enemies of a song: the player is still finding the beat */
const FIRST_AFTER = 6;
/** Less than this between two presses and the shield cannot be seen to break */
const LEAST_GAP_SEC = 0.28;
/** Least time before and after the pair (half a beat of most songs), so its two hits can be seen */
const ROOM_SEC = 0.19;
/** How far the first hit throws it back (world units) */
const THROWN = 85;

type Planned = Pick<Enemy, 'targetTime' | 'lane' | 'bossAttack'>;

/** Which enemies are tough: index of the enemy → index of the one whose beat its second hit takes. */
export function planTough(enemies: readonly Planned[], beatSec: number): Map<number, number> {
  const pairs = new Map<number, number>();
  const fits = (i: number) => {
    const a = enemies[i];
    const b = enemies[i + 1];
    if (!a || !b || a.bossAttack || b.bossAttack) return false;
    const gap = b.targetTime - a.targetTime;
    const before = i > 0 ? a.targetTime - enemies[i - 1].targetTime : Infinity;
    const after = i + 2 < enemies.length ? enemies[i + 2].targetTime - b.targetTime : Infinity;
    return gap >= Math.max(LEAST_GAP_SEC, 0.8 * beatSec) && gap <= 1.25 * beatSec && before >= ROOM_SEC && after >= ROOM_SEC;
  };
  const walking = enemies.filter((e) => !e.bossAttack);
  const half = walking.length ? (walking[0].targetTime + walking[walking.length - 1].targetTime) / 2 : 0;
  let last = -1;
  for (let i = FIRST_AFTER; i < enemies.length - 1; i++) {
    if (!fits(i)) continue;
    if (last >= 0) {
      const every = enemies[i].targetTime < half ? EVERY_BEATS : EVERY_BEATS_LATER;
      const beats = (enemies[i].targetTime - enemies[last].targetTime) / beatSec;
      // At the same place in the bar as the last one; else the next place that fits
      if (beats < every - 0.3) continue;
      const due = enemies.findIndex((e, k) => k > i && fits(k) && Math.abs((e.targetTime - enemies[last].targetTime) / beatSec - 2 * every) < 0.3);
      if (Math.abs(beats - every) >= 0.3 && due > i && beats < 2 * every) i = due;
    }
    pairs.set(i, i + 1);
    last = i;
    i++;
  }
  return pairs;
}

/** Turn a song's enemies into the same song with tough ones among them. */
export function withTough(enemies: readonly Enemy[], beatSec: number): Enemy[] {
  const pairs = planTough(enemies, beatSec);
  const taken = new Set(pairs.values());
  return enemies.flatMap((e, i) => {
    if (taken.has(i)) return [];
    const second = pairs.get(i);
    return second === undefined ? [e] : [{ ...e, tough: true, thenAt: enemies[second].targetTime }];
  });
}

/** How many hits it takes to clear them all. */
export const hitsIn = (enemies: readonly Enemy[]) => enemies.reduce((n, e) => n + (e.thenAt === undefined ? 1 : 2), 0);

/** The first hit, at the song time of the press: the shield is gone, and it comes back for the second beat. */
export function breakShield(enemy: Enemy, songTime: number) {
  enemy.thrownAt = songTime;
  enemy.thrownFrom = enemy.x;
  enemy.targetTime = enemy.thenAt ?? enemy.targetTime;
  enemy.thenAt = undefined;
}

/** Where it is after the first hit: quickly out, then back to the strike line on its second beat. */
export function thrownX(enemy: { lane: Lane; targetTime: number; thrownAt?: number; thrownFrom?: number }, songTime: number, hitLine: number): number {
  const side = enemy.lane === 'left' ? -1 : 1;
  const start = enemy.thrownAt ?? songTime;
  const u = Math.max(0, Math.min(1, (songTime - start) / Math.max(0.05, enemy.targetTime - start)));
  const out = Math.sin(Math.PI * Math.pow(u, 0.6)) * THROWN;
  const from = Math.abs(enemy.thrownFrom ?? hitLine);
  // Late: it presses in on the player like any other enemy
  const late = Math.max(0, songTime - enemy.targetTime) * 230;
  return side * (from + (hitLine - from) * u + out - late);
}
