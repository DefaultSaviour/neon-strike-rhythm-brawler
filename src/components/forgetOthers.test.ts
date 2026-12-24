import { describe, expect, it } from 'vitest';
import { forgetOthers } from './heroSprites';
import { recoloured } from './propSprites';

describe('forgetting pictures', () => {
  it('drops those of fighters and enemies not in play, and keeps the cast and the props', () => {
    const picture = {} as CanvasImageSource;
    for (const key of ['lion:torso:#ff0000', 'bride:head:#ff0000', 'titan:torso:#ff1744', 'granny:torso:#ff1744', 'katana:#ff0000']) recoloured.set(key, picture);
    forgetOthers(['bride', 'titan']);
    expect([...recoloured.keys()].sort()).toEqual(['bride:head:#ff0000', 'katana:#ff0000', 'titan:torso:#ff1744']);
  });
});
