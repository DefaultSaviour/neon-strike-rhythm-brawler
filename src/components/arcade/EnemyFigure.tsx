import React, { useEffect, useRef } from 'react';
import type { EnemyMotionStyle } from '../../game/enemyMotion';
import { getActiveAnimations } from '../../game/animationLibrary';
import { enemyPoseFor } from '../../game/customAnimation';
import { type EnemySet, getEnemyStyle, withEnemySet } from '../../game/enemyStyles';
import type { EnemyTier, FrequencyBand } from '../../types/game';
import { drawEnemyArt } from '../enemyArt';
import { FOOT_ROOM } from './ui';
import { glowsWhenFast, pixelRatio } from '../graphicsLevel';

/** Black, outlined faintly so it shows on the dark screen */
const LOCKED_LOOK: React.CSSProperties = { filter: `brightness(0) drop-shadow(0 0 1px rgba(160,170,210,0.9)) drop-shadow(0 0 calc(var(--u) * 1.2) rgba(160,170,210,0.35))` };

type BeatNow = () => { beat: number; since: number; period: number };

/** One enemy, its feet at y = 68 (the caller has put the origin over them), with the thump on the floor when it `stomps` */
function drawMenuEnemy(ctx: CanvasRenderingContext2D, stance: EnemyMotionStyle, band: FrequencyBand, tier: EnemyTier, beatPos: number, stomps: boolean) {
  const look = getEnemyStyle(band, tier);
  const pose = enemyPoseFor(stance, beatPos, band, tier, getActiveAnimations());
  ctx.save();
  // The thump on the floor as a foot lands
  if (stomps && pose.stomp > 0.02) {
    ctx.save();
    ctx.globalAlpha = pose.stomp * 0.8;
    ctx.strokeStyle = look.color;
    ctx.shadowColor = look.color;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 70, 34 + 22 * (1 - pose.stomp), 7 + 4 * (1 - pose.stomp), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  // Facing left (the art faces right), scaled from the feet
  ctx.translate(0, 68);
  ctx.scale(-look.scale, look.scale);
  ctx.translate(0, -68);
  if (band === 'high' && tier === 2) ctx.translate(0, -5); // wraiths hover
  ctx.strokeStyle = look.color;
  ctx.shadowColor = look.color;
  ctx.shadowBlur = band === 'high' && tier === 3 ? 24 : 16;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawEnemyArt(ctx, pose, band, tier, { main: look.color, accent: look.accent }, beatPos, false);
  ctx.restore();
}

/**
 * A canvas that draws enemies on the music's beat: `draw` gets the beat, with the origin over the middle of the floor, at the
 * same scale and place as a fighter (about 150 units tall, feet at y = 68, room under them for the stomp ring).
 */
function useMenuCanvas(ref: React.RefObject<HTMLCanvasElement | null>, beatNow: BeatNow, smooth: boolean, draw: (ctx: CanvasRenderingContext2D, beatPos: number) => void) {
  const beatRef = useRef(beatNow);
  beatRef.current = beatNow;
  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    glowsWhenFast(ctx);
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const paint = () => {
      const dpr = pixelRatio();
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      // Where the music is, in beats (a steady pose when the player has asked for less motion)
      const b = beatRef.current();
      const s = (h * 0.85) / 150;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2, h - (FOOT_ROOM + 68) * s);
      ctx.scale(s, s);
      drawRef.current(ctx, still ? 0.25 : b.beat + b.since / b.period);
      ctx.restore();
    };
    // About 30 frames a second is plenty for a menu (60 for the one in focus, so it lands on the beat)
    const frameMs = smooth ? 15 : 33;
    let raf = 0;
    let last = -Infinity;
    const loop = (t: number) => {
      if (t - last >= frameMs) {
        last = t;
        paint();
      }
      raf = requestAnimationFrame(loop);
    };
    if (still) paint();
    else raf = requestAnimationFrame(loop);
    // (with less motion nothing else would draw it once its pictures have loaded)
    const later = still ? window.setInterval(paint, 500) : 0;
    const resized = new ResizeObserver(() => paint());
    resized.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(later);
      resized.disconnect();
    };
  }, [ref, smooth]);
}

/**
 * An enemy moving in a stance, filling the element's height with its feet
 * at the bottom, at the same size as a fighter (see HeroFigure). It moves
 * on `beatNow` (the music's beat), facing left like the enemies coming at
 * you, with a ring on the floor thumping on each step when `stomps`.
 * Locked: a black silhouette with a faint outline.
 */
export const EnemyFigure: React.FC<{
  stance: EnemyMotionStyle;
  band: FrequencyBand;
  tier: EnemyTier;
  beatNow: BeatNow;
  locked?: boolean;
  stomps?: boolean;
  className?: string;
  style?: React.CSSProperties;
}> = ({ stance, band, tier, beatNow, locked = false, stomps = false, className = '', style }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useMenuCanvas(ref, beatNow, stomps, (ctx, beatPos) => drawMenuEnemy(ctx, stance, band, tier, beatPos, stomps && !locked));
  // Locked: black, outlined faintly so it shows on the dark screen (as HeroFigure)
  const shown = locked ? { ...style, ...LOCKED_LOOK } : style;
  return <canvas ref={ref} className={`block ${className}`} style={shown} aria-hidden="true" />;
};

/** Beats before the next three enemies of a set step up */
const LINEUP_BEATS = 8;
/** One enemy of each sound, side by side: where each stands, and its size (the middle one in front) */
const LINEUP: Array<{ band: FrequencyBand; x: number; y: number; size: number }> = [
  { band: 'bass', x: -74, y: -7, size: 0.82 },
  { band: 'high', x: 74, y: -7, size: 0.82 },
  { band: 'sub', x: 0, y: 0, size: 0.96 },
];

/** Three enemies of a set, one for each sound, dancing in your stance; every eight beats the next three take over. Locked: black, as EnemyFigure. */
export const EnemyLineup: React.FC<{ set: EnemySet; stance: EnemyMotionStyle; beatNow: BeatNow; inFocus: boolean; locked?: boolean; className?: string }> = ({ set, stance, beatNow, inFocus, locked = false, className = '' }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useMenuCanvas(ref, beatNow, inFocus, (ctx, beatPos) =>
    withEnemySet(set, () => {
      const tier = ((Math.floor(beatPos / LINEUP_BEATS) % 3) + 1) as EnemyTier;
      LINEUP.forEach(({ band, x, y, size }, i) => {
        ctx.save();
        // (smaller from the feet)
        ctx.translate(x, y + 68);
        ctx.scale(size, size);
        ctx.translate(0, -68);
        drawMenuEnemy(ctx, stance, band, tier, beatPos + (i % 2), inFocus && !locked);
        ctx.restore();
      });
    })
  );
  return <canvas ref={ref} className={`block ${className}`} style={locked ? LOCKED_LOOK : undefined} aria-hidden="true" />;
};
