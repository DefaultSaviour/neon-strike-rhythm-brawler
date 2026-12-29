import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['./**/*.{ts,tsx,css}', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const page = Object.values(import.meta.glob<string>('../index.html', { query: '?raw', import: 'default', eager: true }))[0];

describe('addresses of our own files', () => {
  // CrazyGames serves the game from a folder: "/fighters/x.png" works on our own server and is missing there
  it('never start with a slash', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    const wrong = Object.entries(sources).flatMap(([file, text]) => [...text.matchAll(/['"`(]\/(?:fighters|audio|assets)\/[^'"`)]*/g)].map((m) => `${file}: ${m[0].slice(1)}`));
    expect(wrong).toEqual([]);
  });

  // The title waits for every server that the page or a style file names, so a slow one holds up the whole game.
  // Only the CrazyGames SDK must come from outside.
  it('the start of the game waits for no outside server except the CrazyGames SDK', () => {
    const outside = [...page.matchAll(/(?:src|href)="(https?:[^"]*)"/g)].map((m) => m[1]);
    expect(outside).toEqual(['https://sdk.crazygames.com/crazygames-sdk-v3.js']);
    const styles = Object.entries(sources).filter(([file]) => file.endsWith('.css'));
    expect(styles.length).toBeGreaterThan(1);
    expect(styles.filter(([, text]) => /(?:url\(|@import)\s*['"]?https?:/.test(text)).map(([file]) => file)).toEqual([]);
  });
});
