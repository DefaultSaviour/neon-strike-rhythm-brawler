import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bossName } from './boss';
import { enemyArtName, enemySetInUse, setEnemySet, withEnemySet } from './enemyStyles';
import { GameEngine } from './gameEngine';

/** Hits used to play a note by default ('both'); now the default is just the song boost. */
describe('the hit sound default', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => (store[k] = v),
      removeItem: (k: string) => delete store[k],
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const load = () => {
    const engine = new GameEngine({ onScoreUpdate: () => {}, onGameOver: () => {}, onJudgement: () => {} });
    engine.loadSettings();
    return engine.settings;
  };

  it('is the boost for a new player', () => {
    expect(load().hitSound).toBe('surge');
  });

  it('moves a save still on the old default over to the boost', () => {
    store.neon_strike_settings = JSON.stringify({ volume: 0.5, hitSound: 'both' });
    const s = load();
    expect(s.hitSound).toBe('surge');
    expect(s.volume).toBe(0.5);
  });

  it('keeps Both when the player picked it after the change', () => {
    store.neon_strike_settings = JSON.stringify({ hitSound: 'both', settingsVersion: 2 });
    expect(load().hitSound).toBe('both');
  });

  it('keeps any other old choice', () => {
    store.neon_strike_settings = JSON.stringify({ hitSound: 'tone' });
    expect(load().hitSound).toBe('tone');
  });
});

describe('the set of enemies', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => (store[k] = v),
      removeItem: (k: string) => delete store[k],
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setEnemySet('machines');
  });
  const start = () => new GameEngine({ onScoreUpdate: () => {}, onGameOver: () => {}, onJudgement: () => {} });

  it('is the machines for a new player, and for a save from before there were sets', () => {
    start();
    expect(enemySetInUse()).toBe('machines');
    store.neon_strike_settings = JSON.stringify({ volume: 0.5 });
    start();
    expect(enemyArtName('sub', 1)).toBe('titan');
  });

  const earned = () => (store.neon_strike_lifetime_v1 = JSON.stringify({ songsCleared: 10, enemiesDefeated: 1000 }));

  it('stays the machines while the picked set is locked', () => {
    start().saveSettings({ enemySet: 'oaps' });
    expect(enemySetInUse()).toBe('machines');
  });

  it('is played at once when picked, and again the next time the game starts', () => {
    earned();
    start().saveSettings({ enemySet: 'oaps' });
    expect(enemyArtName('sub', 1)).toBe('granny');
    setEnemySet('machines');
    start();
    expect(enemyArtName('sub', 1)).toBe('granny');
  });

  it('goes back to the machines when the save names a set we do not know', () => {
    store.neon_strike_settings = JSON.stringify({ enemySet: 'toString' });
    expect(start().settings.enemySet).toBeUndefined();
    expect(enemySetInUse()).toBe('machines');
  });

  it('is new once earned, until looked at', () => {
    expect(start().unseenUnlocks().enemies).toEqual([]);
    earned();
    store.neon_strike_seen_unlocks_v1 = JSON.stringify(['hero:striker']);
    const engine = start();
    expect(engine.unseenUnlocks().enemies).toEqual(['oaps', 'pirates', 'ninjas']);
    for (const set of ['oaps', 'pirates', 'ninjas']) engine.markUnlockSeen('enemies', set);
    expect(start().unseenUnlocks().enemies).toEqual([]);
  });

  it('gives the bosses names of its own', () => {
    expect(bossName('leaper')).toBe('Titan King');
    setEnemySet('oaps');
    expect(bossName('leaper')).toBe('Gran Slam');
    // (drawn as your own fighter in every set)
    expect(bossName('shadow')).toBe('Shadow Fighter');
  });

  it('can draw with another set for a moment', () => {
    let drawn: string | undefined;
    withEnemySet('oaps', () => (drawn = enemyArtName('bass', 1)));
    expect(drawn).toBe('grandad');
    expect(() => withEnemySet('oaps', () => { throw new Error('x'); })).toThrow();
    expect(enemySetInUse()).toBe('machines');
  });
});
