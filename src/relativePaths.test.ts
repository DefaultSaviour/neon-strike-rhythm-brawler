import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(['./**/*.{ts,tsx,css}', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });

describe('addresses of our own files', () => {
  // CrazyGames serves the game from a folder: "/fighters/x.png" works on our own server and is missing there
  it('never start with a slash', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    const wrong = Object.entries(sources).flatMap(([file, text]) => [...text.matchAll(/['"`(]\/(?:fighters|audio|assets)\/[^'"`)]*/g)].map((m) => `${file}: ${m[0].slice(1)}`));
    expect(wrong).toEqual([]);
  });
});
