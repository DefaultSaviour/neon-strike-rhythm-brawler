import { useEffect, useState } from 'react';
import { initCrazyGames, onCrazyGames } from './crazyGames';

/**
 * Full screen, for the game on a page of its own. CrazyGames shows its games in full screen itself and forbids a
 * button for it inside a game ("Custom in-game fullscreen buttons are prohibited",
 * https://docs.crazygames.com/requirements/gameplay/), so there, and in any other site's frame, there is none and the
 * game never asks for it. iPhones have no full screen for a page: no button there either.
 */

const STORAGE_KEY = 'neon_strike_full_screen_v1';

let onTheirs = false;

/**
 * Whether the game may use full screen here. CrazyGames runs its games in a frame, from an address of its own: that
 * shows straight away. (Its SDK knows too, but takes seconds to say so on any other site: see noFullScreenOnCrazyGames.)
 */
export function fullScreenAllowed(): boolean {
  return (
    !onTheirs &&
    typeof document !== 'undefined' &&
    !!document.fullscreenEnabled &&
    window.self === window.top &&
    !/crazygames/i.test(window.location.hostname)
  );
}

/** Once the SDK has answered: if it says this is CrazyGames after all, no full screen from here on */
export async function noFullScreenOnCrazyGames(): Promise<void> {
  await initCrazyGames();
  onTheirs = onCrazyGames();
}

function enter() {
  document.documentElement
    .requestFullscreen({ navigationUI: 'hide' })
    // (a phone turns the game on its side by itself; a computer refuses, which is fine)
    .then(() => (window.screen.orientation as unknown as { lock?: (to: string) => Promise<void> }).lock?.('landscape'))
    .catch(() => {});
}

/** Call it from a tap on Play: a phone goes to full screen, unless the player turned that off with the button */
export function fullScreenOnPhone() {
  if (!fullScreenAllowed() || document.fullscreenElement) return;
  if (!window.matchMedia('(pointer: coarse)').matches || Math.min(window.screen.width, window.screen.height) >= 600) return;
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'off') return;
  } catch {
    // No storage: then nothing was turned off
  }
  enter();
}

function toggle() {
  const on = !document.fullscreenElement;
  try {
    localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
  } catch {
    // Remembered for next time only where the browser allows it
  }
  if (on) enter();
  else document.exitFullscreen().catch(() => {});
}

/** For the full screen button: whether to show one, whether it is on, and what a press does */
export function useFullScreen() {
  const [available, setAvailable] = useState(fullScreenAllowed);
  const [on, setOn] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    let here = true;
    void noFullScreenOnCrazyGames().then(() => here && setAvailable(fullScreenAllowed()));
    const changed = () => setOn(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', changed);
    return () => {
      here = false;
      document.removeEventListener('fullscreenchange', changed);
    };
  }, []);
  return { available, on, toggle };
}
