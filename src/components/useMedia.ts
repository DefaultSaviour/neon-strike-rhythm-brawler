import { useCallback, useSyncExternalStore } from 'react';
import { SHORT_FIGHT } from '../game/layout';

/**
 * The game's box is never taller than 4:3 (see .game-frame): an upright window has a box as tall as 75% of its width,
 * so a narrow window counts as a short one too.
 */
/** The bars over the fight go on one line: a phone on its side, a small game window */
export const ONE_LINE_HUD = '(max-height: 520px), (max-width: 693px)';
/** The menus put buttons side by side: 44px buttons under each other no longer fit */
export const SHORT_MENU = '(max-height: 400px), (max-width: 533px)';
/** A phone on its side: the fight fills the screen to the bottom (see layout.ts), with nothing written under it */
export const SHORT_FIGHT_SCREEN = `(max-height: ${SHORT_FIGHT.height}px) and (min-aspect-ratio: ${SHORT_FIGHT.aspect})`;

/** The arcade unit (--u) in pixels. `roomy`: on a screen with a layout of its own for phones (.is-roomy in arcade.css) */
export function arcadeUnit(roomy = false): number {
  const { innerWidth: w, innerHeight: h } = window;
  return roomy && window.matchMedia?.(SHORT_MENU).matches ? Math.min(h / 80, w * 0.0063) : Math.min(h / 100, w * 0.005625);
}

/** Whether the screen is like this now. It follows a turned phone and an address bar that comes and goes. */
export function useMedia(query: string): boolean {
  const follow = useCallback(
    (changed: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', changed);
      return () => list.removeEventListener('change', changed);
    },
    [query]
  );
  return useSyncExternalStore(follow, () => window.matchMedia(query).matches);
}
