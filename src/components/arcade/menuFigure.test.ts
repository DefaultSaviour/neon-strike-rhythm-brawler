import { describe, expect, it, vi } from 'vitest';
import { drawLater, drawSoon, figuresWaiting, inPieces, workOnFigures } from './menuFigure';

/** A clock where every piece of work takes `ms` */
const clock = (ms: number) => {
  let t = 0;
  return { now: () => t, piece: (log: string[], name: string) => () => ((t += ms), log.push(name), true) };
};

describe('menu figures on a slow device', () => {
  it('makes only a few pieces in a frame, and says when all are done', () => {
    const c = clock(5);
    const log: string[] = [];
    const then = vi.fn();
    drawSoon(inPieces(['a', 'b', 'c', 'd', 'e'].map((n) => c.piece(log, n)), then));
    workOnFigures(c.now);
    expect(log).toEqual(['a', 'b', 'c']);
    expect(figuresWaiting()).toBe(true);
    expect(then).not.toHaveBeenCalled();
    workOnFigures(c.now);
    expect(log).toHaveLength(5);
    expect(then).toHaveBeenCalledOnce();
    expect(figuresWaiting()).toBe(false);
  });

  it('goes on with the others while one is still loading', () => {
    const c = clock(1);
    const log: string[] = [];
    let here = false;
    drawSoon(inPieces([() => here, c.piece(log, 'late')]));
    drawSoon(inPieces([c.piece(log, 'other')]));
    workOnFigures(c.now);
    expect(log).toEqual(['other']);
    here = true;
    workOnFigures(c.now);
    expect(log).toEqual(['other', 'late']);
  });

  it('does what nobody waits for last, one piece at a time, and can be stopped', () => {
    const c = clock(1);
    const log: string[] = [];
    const stop = drawLater(inPieces([1, 2, 3, 4].map((n) => c.piece(log, `later${n}`))));
    drawSoon(inPieces([c.piece(log, 'soon')]));
    workOnFigures(c.now);
    expect(log[0]).toBe('soon');
    const before = log.length;
    for (let i = 0; i < 6; i++) workOnFigures(c.now);
    expect(log).toHaveLength(before + 2);
    stop();
    for (let i = 0; i < 9; i++) workOnFigures(c.now);
    expect(log).toHaveLength(before + 2);
  });
});
