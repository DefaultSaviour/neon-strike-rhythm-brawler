import React, { useEffect, useRef } from 'react';
import type { EnemyMotionStyle } from '../../game/enemyMotion';
import { getActiveAnimations } from '../../game/animationLibrary';
import { enemyPoseFor } from '../../game/customAnimation';
import { enemyArtName, type EnemySet, getEnemyStyle, withEnemySet } from '../../game/enemyStyles';
import type { EnemyTier, FrequencyBand } from '../../types/game';
import { drawEnemyArt } from '../enemyArt';
import { colourTasks, DRAWN_COLOR, heroStillLoading } from '../heroSprites';
import { FOOT_ROOM } from './ui';
import { drawLater, inPieces, LOCKED_LOOK, sidesStandStill, useFigure } from './menuFigure';

type BeatNow = () => { beat: number; since: number; period: number };

/** One enemy, its feet at y = 68 (the caller has put the origin over them), with the thump on the floor when it `stomps`. `plain`: in the colour its pictures come in (it will be black anyway) */
function drawMenuEnemy(ctx: CanvasRenderingContext2D, stance: EnemyMotionStyle, band: FrequencyBand, tier: EnemyTier, beatPos: number, stomps: boolean, plain = false) {
  const style = getEnemyStyle(band, tier);
  const look = plain ? { ...style, color: DRAWN_COLOR } : style;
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

/** An enemy's pieces and their colour, as drawMenuEnemy shows it */
const coloursOf = (band: FrequencyBand, tier: EnemyTier, plain: boolean) => ({ who: enemyArtName(band, tier) ?? '', color: plain ? DRAWN_COLOR : getEnemyStyle(band, tier).color });

/**
 * A canvas that draws enemies on the music's beat: `draw` gets the beat, with the origin over the middle of the floor, at the
 * same scale and place as a fighter (about 150 units tall, feet at y = 68, room under them for the stomp ring).
 */
function useMenuCanvas(
  ref: React.RefObject<HTMLCanvasElement | null>,
  beatNow: BeatNow,
  inFocus: boolean,
  locked: boolean,
  enemies: () => { who: string; color: string }[],
  draw: (ctx: CanvasRenderingContext2D, beatPos: number) => void,
  what: string
) {
  // A steady pose when the player has asked for less motion
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const moving = !still && (inFocus || !sidesStandStill());
  useFigure(
    ref,
    {
      moving,
      smooth: inFocus,
      locked,
      loading: () => enemies().some((e) => heroStillLoading(e.who)),
      pieces: () => colourTasks(enemies()),
      draw: (ctx, w, h) => {
        const b = beatNow();
        const s = (h * 0.85) / 150;
        ctx.save();
        ctx.translate(w / 2, h - (FOOT_ROOM + 68) * s);
        ctx.scale(s, s);
        // Where the music is, in beats
        draw(ctx, moving ? b.beat + b.since / b.period : 0.25);
        ctx.restore();
      },
    },
    [what, moving, inFocus, locked]
  );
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
  const plain = locked && sidesStandStill();
  useMenuCanvas(ref, beatNow, stomps, locked, () => [coloursOf(band, tier, plain)], (ctx, beatPos) => drawMenuEnemy(ctx, stance, band, tier, beatPos, stomps && !locked, plain), `${stance}:${band}:${tier}`);
  // Locked: black, outlined faintly so it shows on the dark screen (as HeroFigure)
  const shown = locked && !plain ? { ...style, ...LOCKED_LOOK } : style;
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
  const plain = locked && sidesStandStill();
  const three = (tier: EnemyTier) => {
    let those: { who: string; color: string }[] = [];
    withEnemySet(set, () => (those = LINEUP.map(({ band }) => coloursOf(band, tier, plain))));
    return those;
  };
  // A slow device: the next three only step up once their colours are made, slowly, while the first three dance
  const ready = useRef(1);
  useEffect(() => {
    if (!sidesStandStill() || !inFocus) return;
    const stops = ([2, 3] as EnemyTier[]).map((tier) => {
      const make = inPieces(colourTasks(three(tier)), () => (ready.current = Math.max(ready.current, tier)));
      return drawLater(() => (three(tier).some((e) => heroStillLoading(e.who)) ? 'waiting' : make()));
    });
    return () => stops.forEach((stop) => stop());
  }, [set, inFocus, plain]); // eslint-disable-line react-hooks/exhaustive-deps
  useMenuCanvas(
    ref,
    beatNow,
    inFocus,
    locked,
    () => three(1),
    (ctx, beatPos) =>
      withEnemySet(set, () => {
        const turn = ((Math.floor(beatPos / LINEUP_BEATS) % 3) + 1) as EnemyTier;
        const tier = sidesStandStill() && turn > ready.current ? 1 : turn;
        LINEUP.forEach(({ band, x, y, size }, i) => {
          ctx.save();
          // (smaller from the feet)
          ctx.translate(x, y + 68);
          ctx.scale(size, size);
          ctx.translate(0, -68);
          drawMenuEnemy(ctx, stance, band, tier, beatPos + (i % 2), inFocus && !locked, plain);
          ctx.restore();
        });
      }),
    `${set}:${stance}`
  );
  return <canvas ref={ref} className={`block ${className}`} style={locked && !plain ? LOCKED_LOOK : undefined} aria-hidden="true" />;
};
