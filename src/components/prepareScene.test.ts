import { describe, expect, it } from 'vitest';
import { looseColours } from '../game/debrisPhysics';
import { enemySetArt } from '../game/enemyStyles';

describe('what comes off an enemy', () => {
  it('has known colours for every enemy that loses something, so its sparks are ready before the song', () => {
    for (const set of ['oaps', 'pirates', 'ninjas'] as const) for (const who of enemySetArt(set)) expect(looseColours(who).length, who).toBeGreaterThan(0);
    for (const who of enemySetArt('machines')) expect(looseColours(who), who).toEqual([]);
  });
});
