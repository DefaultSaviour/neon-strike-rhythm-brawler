import { describe, expect, it } from 'vitest';
import { ENEMY_SET_ORDER, ENEMY_SET_UNLOCKS, enemySetsOpenedByAd, enemySetToPlay, isEnemySetUnlocked, nextEnemySet, withAdEnemySet } from './enemySetUnlocks';
import { ENEMY_SET_LIST } from './enemyStyles';
import { addRun, EMPTY_STATS, loadStats, saveStats } from './heroUnlocks';
import { unlocksBetween } from './runUnlocks';

const stats = (s: Partial<typeof EMPTY_STATS>) => ({ ...EMPTY_STATS, ...s });

describe('earning the sets of enemies', () => {
  it('starts with the machines only, and every other set has a goal and a place in the order', () => {
    expect(ENEMY_SET_LIST.filter((s) => isEnemySetUnlocked(s.id, EMPTY_STATS)).map((s) => s.id)).toEqual(['machines']);
    expect([...ENEMY_SET_ORDER].sort()).toEqual(Object.keys(ENEMY_SET_UNLOCKS).sort());
  });

  it('opens each at its goal', () => {
    expect(isEnemySetUnlocked('oaps', stats({ songsCleared: 2 }))).toBe(false);
    expect(isEnemySetUnlocked('oaps', stats({ songsCleared: 3 }))).toBe(true);
    expect(isEnemySetUnlocked('pirates', stats({ enemiesDefeated: 999 }))).toBe(false);
    expect(isEnemySetUnlocked('pirates', stats({ enemiesDefeated: 1000 }))).toBe(true);
    expect(isEnemySetUnlocked('ninjas', stats({ songsCleared: 10 }))).toBe(true);
    expect(nextEnemySet(stats({ songsCleared: 3 }))).toBe('pirates');
  });

  it('tells the popup after the song that reached the goal', () => {
    expect(unlocksBetween(stats({ songsCleared: 2 }), stats({ songsCleared: 3 }))).toEqual([{ kind: 'enemies', id: 'oaps' }]);
  });

  it('an ad opens one set, for good', () => {
    const store = new Map<string, string>();
    saveStats({ setItem: (k, v) => void store.set(k, v) }, withAdEnemySet(EMPTY_STATS, 'ninjas'));
    const s = addRun(loadStats({ getItem: (k) => store.get(k) ?? null }), { enemiesDefeated: 1, perfects: 0, oks: 0, misses: 0, accuracy: 100, maxCombo: 1, cleared: false, seconds: 10, score: 10 });
    expect(ENEMY_SET_ORDER.filter((id) => isEnemySetUnlocked(id, s))).toEqual(['ninjas']);
    expect(enemySetsOpenedByAd(s)).toBe(1);
    expect(withAdEnemySet(s, 'ninjas')).toBe(s);
  });

  it('plays the machines while the picked set is locked', () => {
    expect(enemySetToPlay('oaps', EMPTY_STATS)).toBe('machines');
    expect(enemySetToPlay('oaps', stats({ songsCleared: 3 }))).toBe('oaps');
    expect(enemySetToPlay(undefined, EMPTY_STATS)).toBe('machines');
  });
});
