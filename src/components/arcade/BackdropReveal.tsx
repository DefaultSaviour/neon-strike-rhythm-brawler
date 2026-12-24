import React, { useEffect, useRef, useState } from 'react';
import { BACKDROP_ITEMS, BACKDROP_LAYERS, BackdropLayer } from '../../game/backdrops';
import { drawBackdropFinish, drawBackdropLayer, drawBackdropLayers } from '../backdropArt';
import { REVEAL_TIMES, spinEase } from './unlockReveal';
import { glowsWhenFast, pixelRatio } from '../graphicsLevel';
import { drawSoon, inPieces, sidesStandStill } from './menuFigure';

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Backdrops are drawn dim (they sit behind the fight): alone, a piece is lit up, settling (`lit` 1 to 0) as the rest arrives */
function alone(frame: Parameters<typeof drawBackdropLayer>[0], layer: BackdropLayer, lit: number) {
  const { ctx } = frame;
  const boost = (layer === 'sky' ? 0.4 : 1) * lit;
  const glow = (pieceId: string) => {
    if (boost <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= boost;
    drawBackdropLayer(frame, layer, pieceId);
    ctx.restore();
  };
  const solo = (pieceId: string) => {
    drawBackdropLayer(frame, layer, pieceId);
    glow(pieceId);
    if (layer !== 'sky') drawBackdropFinish(frame);
  };
  return { solo, glow };
}

/**
 * The same reveal on a slow device: each piece and the finished backdrop drawn once, before it starts, and only those
 * pictures move. Drawn live it was 5 to 10 frames a second. Returns a way to stop.
 */
function revealFromPictures(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, layer: BackdropLayer, id: string, mix: Record<BackdropLayer, string>, pieces: string[], from: number, steps: number, clock: () => number): () => void {
  const { spin: SPIN, land: LAND, build: BUILD } = REVEAL_TIMES.backdrop;
  const dpr = pixelRatio();
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const picture = (built: number, draw: (frame: Parameters<typeof drawBackdropLayer>[0]) => void) => {
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const g = out.getContext('2d');
    if (!g) return out;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#05050a';
    g.fillRect(0, 0, w, h);
    const soloHy = layer === 'floor' ? 0.22 : 0.6;
    draw({ ctx: g, width: w, cx: w / 2, hy: h * (soloHy + (0.6 - soloHy) * built), s: h / 120, beltTop: h * 1.08, pulse: 0.4, bass: 0.3, time: 2 });
    return out;
  };
  const reel: HTMLCanvasElement[] = [];
  let whole: HTMLCanvasElement | null = null;
  let raf = 0;
  const put = (what: HTMLCanvasElement | null, x: number, alpha: number) => {
    if (!what) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(what, Math.round(x * canvas.width), 0);
    ctx.globalAlpha = 1;
  };
  const show = () => {
    const t = clock();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05050a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (t < SPIN) {
      const eased = spinEase(t / SPIN);
      const at = Math.floor(steps * eased);
      const frac = steps * eased - at;
      put(reel[(from + at) % pieces.length], -frac, 0.5 + 0.5 * eased);
      if (frac > 0) put(reel[(from + at + 1) % pieces.length], 1 - frac, 0.5 + 0.5 * eased);
    } else {
      const built = smooth((t - SPIN - LAND) / BUILD);
      if (built < 1) put(reel[pieces.indexOf(id)], 0, 1);
      if (built > 0) put(whole, 0, built);
      const flash = 1 - (t - SPIN) / 0.35;
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${0.55 * flash * flash})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      // (finished: it stays as it is)
      if (built >= 1) return;
    }
    raf = requestAnimationFrame(show);
  };
  const stop = drawSoon(
    inPieces(
      [
        ...pieces.map((piece) => () => !!reel.push(picture(0, (frame) => alone(frame, layer, 1).solo(piece)))),
        () => !!(whole = picture(1, (frame) => drawBackdropLayers(frame, { ...mix, [layer]: id }, {}))),
      ],
      show
    )
  );
  return () => {
    stop();
    cancelAnimationFrame(raf);
  };
}

/**
 * A new backdrop piece's reveal (fills the element): its layer alone on a
 * dark stage, that layer's five pieces flicking past like a reel from the
 * one you had, slowing and landing on the new one with a flash. It holds a
 * moment on its own (lit up, and a floor gets the horizon raised so it fills
 * the stage), then the rest of your backdrop fades in round it as the view
 * settles back. `elapsed` says how far in the reveal is (s), so a tap can
 * skip it to the end.
 */
export const BackdropReveal: React.FC<{ layer: BackdropLayer; id: string; mix: Record<BackdropLayer, string>; elapsed: () => number; className?: string }> = ({ layer, id, mix: mixNow, elapsed, className = '' }) => {
  // (as it was when this opened: equipping the piece must not start the reveal again)
  const [mix] = useState(mixNow);
  const ref = useRef<HTMLCanvasElement | null>(null);
  const clock = useRef(elapsed);
  clock.current = elapsed;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    glowsWhenFast(ctx);
    const { spin: SPIN, land: LAND, build: BUILD } = REVEAL_TIMES.backdrop;
    const pieces = BACKDROP_ITEMS.filter((b) => b.layer === layer).map((b) => b.id);
    const from = Math.max(0, pieces.indexOf(mix[layer]));
    const to = Math.max(0, pieces.indexOf(id));
    // Two whole turns of the reel, then on to the new piece
    const steps = 10 + ((to - from + pieces.length) % pieces.length);
    let raf = 0;
    if (sidesStandStill()) return revealFromPictures(canvas, ctx, layer, id, mix, pieces, from, steps, () => clock.current());
    const draw = (now: number) => {
      const t = clock.current();
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const dpr = pixelRatio();
      if (w > 0 && h > 0) {
        if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
          canvas.width = Math.round(w * dpr);
          canvas.height = Math.round(h * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#05050a';
        ctx.fillRect(0, 0, w, h);
        // A gentle pretend beat (about 120 BPM), as on the Backdrops tab
        const pulse = Math.max(0, 1 - ((now / 500) % 1) * 2.5);
        const built = t < SPIN + LAND ? 0 : smooth((t - SPIN - LAND) / BUILD);
        const soloHy = layer === 'floor' ? 0.22 : 0.6;
        const frame = { ctx, width: w, cx: w / 2, hy: h * (soloHy + (0.6 - soloHy) * built), s: h / 120, beltTop: h * 1.08, pulse, bass: pulse * 0.8, time: now / 1000 };
        const { solo, glow } = alone(frame, layer, 1 - built);

        if (t < SPIN) {
          // The reel: each piece alone, sliding in from the right, slowing to a stop
          const pos = steps * spinEase(t / SPIN);
          const at = Math.floor(pos);
          const frac = pos - at;
          for (const [k, x] of [
            [at, -frac * w],
            [at + 1, (1 - frac) * w],
          ] as const) {
            if (x <= -w || x >= w) continue;
            ctx.save();
            ctx.translate(x, 0);
            ctx.beginPath();
            ctx.rect(0, 0, w, h);
            ctx.clip();
            ctx.globalAlpha = 0.5 + 0.5 * spinEase(t / SPIN);
            solo(pieces[(from + k) % pieces.length]);
            ctx.restore();
          }
        } else {
          if (built <= 0) solo(id);
          else {
            const fade: Partial<Record<BackdropLayer, number>> = {};
            for (const { layer: l } of BACKDROP_LAYERS) fade[l] = l === layer ? 1 : built;
            drawBackdropLayers(frame, { ...mix, [layer]: id }, fade);
            glow(id);
          }
          // The flash as it lands
          const flash = 1 - (t - SPIN) / 0.35;
          if (flash > 0) {
            ctx.fillStyle = `rgba(255,255,255,${0.55 * flash * flash})`;
            ctx.fillRect(0, 0, w, h);
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [layer, id, mix]);
  return <canvas ref={ref} className={`block ${className}`} aria-hidden="true" />;
};
