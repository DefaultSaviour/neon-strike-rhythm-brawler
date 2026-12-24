import { afterEach, beforeEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.resetModules();
});
beforeEach(() => vi.useFakeTimers());

it('a colour is only made from a picture that has come completely, never from half of one', async () => {
  // (a browser knows a picture's size as soon as its first bytes have come)
  const pictures: { complete: boolean }[] = [];
  vi.stubGlobal('Image', class {
    complete = false;
    naturalWidth = 40;
    naturalHeight = 40;
    onload = () => {};
    src = '';
    constructor() {
      pictures.push(this);
    }
  });
  const drawn: boolean[] = [];
  const ctx = { drawImage: (im: { complete?: boolean }) => drawn.push(im.complete !== false), getImageData: () => ({ data: [] }), putImageData: () => {}, fillRect: () => {} };
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
  vi.stubGlobal('window', globalThis);
  const { prepareColours } = await import('./heroSprites');
  prepareColours([{ who: 'titan', color: '#ff1744' }]);
  vi.advanceTimersByTime(3000);
  expect(drawn).toEqual([]);
  for (const p of pictures) p.complete = true;
  vi.advanceTimersByTime(3000);
  expect(drawn.length).toBeGreaterThan(8);
  expect(drawn).not.toContain(false);
});
