/**
 * When to show a midgame ad. Only ever at the end of a song (after a death
 * or a clear), and only once the player has spent at least
 * SECONDS_BETWEEN_ADS actually playing songs since the last ad (menus don't
 * count). So a new player sees none in their first 5 minutes, and with songs
 * about 3 minutes long it works out to about one ad every two songs.
 * CrazyGames' own limit (one every 3 minutes) still applies on top.
 *
 * If an ad was due but none played (none available, an ad blocker), the
 * clock isn't reset: the next song end tries again.
 */
export const SECONDS_BETWEEN_ADS = 5 * 60;

/** `playSeconds` is the lifetime total of time spent in songs; `atLastAd` its value after the last ad. */
export function midgameAdDue(playSeconds: number, atLastAd: number, every = SECONDS_BETWEEN_ADS): boolean {
  return playSeconds - atLastAd >= every;
}

/**
 * When a finished song may be followed by "watch an ad to unlock this": the last card of the unlock popup, or the button on
 * the results screen. Every unlock used to bring one, and that nagged. Now only one of the two, once in SECONDS_BETWEEN_OFFERS
 * of play and SONGS_BETWEEN_OFFERS lives (every end of a song is one, or someone who never dies would never see it), whichever
 * takes longer, and never close behind a midgame ad. The offers on the menus stay: a player goes there to look for them.
 */
export const SECONDS_BETWEEN_OFFERS = 6 * 60;
export const SONGS_BETWEEN_OFFERS = 5;
/** ...and so much play after a midgame ad (at least: the end of the song it followed is always out) */
export const SECONDS_AFTER_AD = 2 * 60;

/** Seconds of play, and songs ended, at one moment of this visit */
export interface PlayedSoFar {
  seconds: number;
  songs: number;
}

/** `last`: when the last offer was made (null: none in this visit). `adAt`: the seconds of play at the last midgame ad. */
export function adOfferDue(now: PlayedSoFar, last: PlayedSoFar | null, adAt: number | null): boolean {
  if (adAt !== null && now.seconds - adAt < SECONDS_AFTER_AD) return false;
  return !last || (now.seconds - last.seconds >= SECONDS_BETWEEN_OFFERS && now.songs - last.songs >= SONGS_BETWEEN_OFFERS);
}
