import { BACKDROP_ITEMS, BACKDROP_LAYERS, BACKDROP_UNLOCK_PATH, backdropsEarned, nextBackdrop } from './backdrops';
import { ENEMY_MOTION_STYLES } from './enemyMotion';
import { getHero, HEROES, HeroId } from './heroes';
import { HERO_UNLOCKS, heroesOpenedByAd, isHeroUnlocked, LifetimeStats, newlyUnlocked, UNLOCK_ORDER } from './heroUnlocks';
import { enemySetInfo, enemySetsOpenedByAd, ENEMY_SET_ORDER, isEnemySetUnlocked, nextEnemySet } from './enemySetUnlocks';
import { nextStance, STANCE_UNLOCK_ORDER, stancesEarned } from './stanceUnlocks';
import type { UnlockKind } from './seenUnlocks';

/**
 * Everything one song unlocked (heroes, sets of enemies, stances, backdrop pieces),
 * for the unlock popup after the song, and the one thing a rewarded ad
 * could unlock next (the popup's last card offers it).
 */

export interface RunUnlock {
  kind: UnlockKind;
  id: string;
}

/** What unlocked between two sets of totals: heroes first (in path order), then sets of enemies, then stances, then backdrop pieces. */
export function unlocksBetween(before: LifetimeStats, after: LifetimeStats): RunUnlock[] {
  const heroIds = UNLOCK_ORDER.filter((id) => HEROES.some((h) => h.id === id));
  const heroes = newlyUnlocked(heroIds, before, after).map((id) => ({ kind: 'hero' as const, id }));
  const enemies = ENEMY_SET_ORDER.filter((id) => !isEnemySetUnlocked(id, before) && isEnemySetUnlocked(id, after)).map((id) => ({ kind: 'enemies' as const, id }));
  const stances = STANCE_UNLOCK_ORDER.slice(stancesEarned(before), stancesEarned(after)).map((id) => ({ kind: 'stance' as const, id }));
  const backdrops = BACKDROP_UNLOCK_PATH.slice(backdropsEarned(before), backdropsEarned(after)).map((id) => ({ kind: 'backdrop' as const, id }));
  return [...heroes, ...enemies, ...stances, ...backdrops];
}

/**
 * The next thing a rewarded ad would unlock, or null when there's nothing
 * left. The OAPs come first (the user's choice: new enemies change every
 * song at once), then the ad hero, The Bride. After them it takes turns: a
 * stance, a hero (the next locked one on the path), a set of enemies, and
 * round again, going by how many ads have opened. When a kind runs out it's
 * the next one's turn; when all have, the next backdrop piece. Every one of
 * these can also be earned by playing (CrazyGames requires it).
 */
export function adOffer(stats: LifetimeStats): RunUnlock | null {
  if (!isEnemySetUnlocked('oaps', stats)) return { kind: 'enemies', id: 'oaps' };
  const bride = UNLOCK_ORDER.find((id) => HERO_UNLOCKS[id]?.ad && !isHeroUnlocked(id, stats));
  if (bride) return { kind: 'hero', id: bride };
  const stance = nextStance(stats);
  const hero = UNLOCK_ORDER.find((id) => !isHeroUnlocked(id, stats));
  const enemies = nextEnemySet(stats);
  const turns: (RunUnlock | null)[] = [stance && { kind: 'stance', id: stance }, hero ? { kind: 'hero', id: hero } : null, enemies && { kind: 'enemies', id: enemies }];
  // (the first two ads, for the OAPs and The Bride, are not turns)
  const taken = stats.adUnlocks + heroesOpenedByAd(stats) + enemySetsOpenedByAd({ ...stats, adEnemies: stats.adEnemies - (stats.adEnemies % 2) });
  const offer = [0, 1, 2].map((i) => turns[(taken + i) % 3]).find((t) => t);
  if (offer) return offer;
  const piece = nextBackdrop(stats);
  if (piece) return { kind: 'backdrop', id: piece.id };
  return null;
}

/** The backdrop layer a piece belongs to (for equipping it). */
export function backdropLayerOf(id: string) {
  return BACKDROP_ITEMS.find((b) => b.id === id)?.layer ?? null;
}

/** What to call an unlock in the popup: the kind ("New fighter"), its name and what it is. */
export function describeUnlock(u: RunUnlock): { kind: string; name: string; description: string } {
  if (u.kind === 'hero') {
    const hero = getHero(u.id as HeroId);
    return { kind: 'New fighter', name: hero.label, description: hero.tagline };
  }
  if (u.kind === 'enemies') {
    const set = enemySetInfo(u.id);
    return { kind: 'New enemies', name: set?.label ?? u.id, description: set?.description ?? '' };
  }
  if (u.kind === 'stance') {
    const stance = ENEMY_MOTION_STYLES.find((m) => m.id === u.id);
    return { kind: 'New enemy stance', name: stance?.label ?? u.id, description: stance?.description ?? '' };
  }
  const piece = BACKDROP_ITEMS.find((b) => b.id === u.id);
  const layer = BACKDROP_LAYERS.find((l) => l.layer === piece?.layer)?.label ?? 'Backdrop';
  return { kind: `New backdrop: ${layer.toLowerCase()}`, name: piece?.label ?? u.id, description: piece?.description ?? '' };
}
