import { describe, expect, it } from 'vitest';
import { adOfferDue, midgameAdDue, SECONDS_BETWEEN_ADS } from './adPacing';

describe('midgame ad pacing', () => {
  it('waits for 5 minutes of actual play since the last ad', () => {
    expect(SECONDS_BETWEEN_ADS).toBe(300);
    expect(midgameAdDue(299, 0)).toBe(false);
    expect(midgameAdDue(300, 0)).toBe(true);
    expect(midgameAdDue(1000, 800)).toBe(false);
    expect(midgameAdDue(1100, 800)).toBe(true);
    expect(midgameAdDue(5, 5, 0)).toBe(true);
  });
});

describe('ad offers after a song', () => {
  const at = (seconds: number, songs: number) => ({ seconds, songs });

  it('comes once in 6 minutes of play and 5 lives, whichever takes longer', () => {
    expect(adOfferDue(at(20, 1), null, null)).toBe(true);
    // Five quick deaths, or one long song: not yet
    expect(adOfferDue(at(120, 6), at(20, 1), null)).toBe(false);
    expect(adOfferDue(at(500, 3), at(20, 1), null)).toBe(false);
    expect(adOfferDue(at(379, 6), at(20, 1), null)).toBe(false);
    expect(adOfferDue(at(380, 6), at(20, 1), null)).toBe(true);
  });

  it('never comes close behind a midgame ad', () => {
    expect(adOfferDue(at(300, 9), null, 300)).toBe(false);
    expect(adOfferDue(at(419, 12), null, 300)).toBe(false);
    expect(adOfferDue(at(420, 13), null, 300)).toBe(true);
  });
});
