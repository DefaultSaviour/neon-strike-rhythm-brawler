import { DEFAULT_ENEMY_SET, ENEMY_SET_LIST, type EnemySet } from './enemyStyles';
import type { LifetimeStats, UnlockGoal } from './heroUnlocks';

/**
 * The sets of enemies (who you fight) are earned by playing, like the fighters: each has one goal on the player's
 * lifetime totals. A rewarded ad can open the next one early. The OAPs are the first thing any ad offers (see adOffer):
 * they change every song at once, and they are the funniest. The iron animals are free. Goals from the user, 2026-12-24.
 */
export const ENEMY_SET_UNLOCKS: Partial<Record<EnemySet, UnlockGoal>> = {
  oaps: { stat: 'songsCleared', target: 3, label: 'Complete 3 songs' },
  pirates: { stat: 'enemiesDefeated', target: 1000, label: 'Defeat 1,000 enemies' },
  ninjas: { stat: 'songsCleared', target: 10, label: 'Complete 10 songs' },
};

/** The locked sets in the order they are earned, and each one's bit in `adEnemies` (saved: only ever add to the end) */
export const ENEMY_SET_ORDER: EnemySet[] = ['oaps', 'pirates', 'ninjas'];

function openedByAd(id: EnemySet, stats: LifetimeStats): boolean {
  const bit = ENEMY_SET_ORDER.indexOf(id);
  return bit >= 0 && Math.floor(stats.adEnemies / 2 ** bit) % 2 === 1;
}

export function isEnemySetUnlocked(id: EnemySet, stats: LifetimeStats): boolean {
  const goal = ENEMY_SET_UNLOCKS[id];
  return !goal || stats[goal.stat] >= goal.target || openedByAd(id, stats);
}

/** Totals with this set marked as opened by an ad */
export function withAdEnemySet(stats: LifetimeStats, id: EnemySet): LifetimeStats {
  const bit = ENEMY_SET_ORDER.indexOf(id);
  return bit < 0 || openedByAd(id, stats) ? stats : { ...stats, adEnemies: stats.adEnemies + 2 ** bit };
}

/** How many sets ads have opened */
export function enemySetsOpenedByAd(stats: LifetimeStats): number {
  return ENEMY_SET_ORDER.filter((id) => openedByAd(id, stats)).length;
}

/** The next locked set, or null when all are open */
export function nextEnemySet(stats: LifetimeStats): EnemySet | null {
  return ENEMY_SET_ORDER.find((id) => !isEnemySetUnlocked(id, stats)) ?? null;
}

/** The set to fight: the one picked, or the free one while that is locked */
export function enemySetToPlay(picked: EnemySet | undefined, stats: LifetimeStats): EnemySet {
  return picked && isEnemySetUnlocked(picked, stats) ? picked : DEFAULT_ENEMY_SET;
}

export const enemySetInfo = (id: string) => ENEMY_SET_LIST.find((s) => s.id === id);
