import type { KeyValueStore } from './runProgress';
import { loadBestProgress } from './runProgress';

/**
 * Hard mode: the same song with shield enemies in it, which need two hits (see toughEnemies.ts).
 * A song opens its own Hard mode the first time it is played to the end (not in practice), and
 * keeps a best score and a best attempt of its own there.
 */

const HARD = '#hard';

/** What a song's scores are saved under: its Hard mode has its own */
export const scoreId = (trackId: string, hard: boolean) => (hard ? trackId + HARD : trackId);

/** Has this song been played to the end? (Only a cleared run is saved as the whole song.) */
export const songBeaten = (trackId: string, store: KeyValueStore | undefined) => (loadBestProgress(trackId, store) ?? 0) >= 1;
