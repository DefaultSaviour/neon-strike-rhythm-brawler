import { describe, expect, it } from 'vitest';
import { scoreId, songBeaten } from './hardMode';
import { songRecords } from './records';
import { recordRunProgress } from './runProgress';
import type { HighScoreRecord, Track } from '../types/game';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe('Hard mode', () => {
  it('opens for a song once it is played to the end, and stays open', () => {
    const store = memory();
    expect(songBeaten('a', store)).toBe(false);
    recordRunProgress('a', 59, 60, false, store);
    expect(songBeaten('a', store)).toBe(false);
    recordRunProgress('a', 60, 60, true, store);
    recordRunProgress('a', 5, 60, false, store);
    expect(songBeaten('a', store)).toBe(true);
    expect(songBeaten('b', store)).toBe(false);
  });

  it('has a best of its own', () => {
    const store = memory();
    recordRunProgress(scoreId('a', false), 60, 60, true, store);
    expect(recordRunProgress(scoreId('a', true), 12, 60, false, store)).toMatchObject({ previousBest: null, isNewBest: true });
    expect(songBeaten('a', store)).toBe(true);
  });

  it('stands on its own line in the records', () => {
    const score = (highScore: number) => ({ highScore, maxCombo: 9, accuracy: 90, grade: 'S', cleared: true, timestamp: 0 }) as unknown as HighScoreRecord;
    const songs = [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }] as Track[];
    const rows = songRecords({ a: score(100), [scoreId('a', true)]: score(300), [scoreId('b', false)]: score(50) }, songs);
    expect(rows.map((r) => [r.title, r.score, !!r.hard])).toEqual([['A', 100, false], ['A', 300, true], ['B', 50, false]]);
  });
});
