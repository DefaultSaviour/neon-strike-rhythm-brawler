import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioEngine } from '../audio/audioEngine';
import type { BeatNote, Track } from '../types/game';
import { GameEngine } from './gameEngine';

const notes: BeatNote[] = [{ time: 10, lane: 'left', enemyType: 'brawler', band: 'sub', tier: 2 }];
const track: Track = { id: 't', title: 't', artist: 'a', bpm: 150, difficulty: 'Hard', duration: 60, description: '', notes };
const settle = () => new Promise((done) => setTimeout(done, 0));

describe('leaving a song while it still loads', () => {
  let loaded: () => void;
  let engine: GameEngine;
  let play: { mock: { calls: unknown[] } };

  beforeEach(() => {
    vi.spyOn(audioEngine, 'prepareTrack').mockResolvedValue();
    vi.spyOn(audioEngine, 'stop').mockImplementation(() => {});
    vi.spyOn(audioEngine, 'pause').mockResolvedValue();
    vi.spyOn(audioEngine, 'resume').mockResolvedValue();
    play = vi.spyOn(audioEngine, 'startTrack').mockResolvedValue();
    engine = new GameEngine({ onScoreUpdate: () => {}, onGameOver: () => {}, onJudgement: () => {} });
    engine.beforeStart = () => new Promise((go) => (loaded = go));
  });

  afterEach(() => vi.restoreAllMocks());

  it('starts by itself when nobody left', async () => {
    void engine.startSong(track);
    await settle();
    loaded();
    await settle();
    expect(engine.isRunning).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('waits behind the pause screen, and starts on Resume', async () => {
    void engine.startSong(track);
    await settle();
    engine.pause();
    loaded();
    await settle();
    expect(engine.isRunning).toBe(false);
    expect(play).not.toHaveBeenCalled();
    engine.resume();
    await settle();
    expect(engine.isRunning).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('starts as always when the player came back before it had loaded', async () => {
    void engine.startSong(track);
    await settle();
    engine.pause();
    engine.resume();
    loaded();
    await settle();
    expect(engine.isRunning).toBe(true);
  });

  it('never starts after Quit, and Restart starts one song only', async () => {
    void engine.startSong(track);
    await settle();
    engine.pause();
    loaded();
    await settle();
    engine.stop();
    engine.resume();
    await settle();
    expect(play).not.toHaveBeenCalled();

    void engine.startSong(track);
    await settle();
    engine.pause();
    loaded();
    await settle();
    void engine.startSong(track);
    await settle();
    loaded();
    await settle();
    expect(engine.isRunning).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
