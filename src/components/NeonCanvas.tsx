import React, { useRef, useEffect } from 'react';
import { GameEngine } from '../game/gameEngine';
import { Point2D } from '../types/game';
import { enemyArtName, enemySetArt, enemySetInUse, getEnemyStyle, resolveBandTier } from '../game/enemyStyles';
import { audioEngine } from '../audio/audioEngine';
import { beatPosition, beatPulse } from '../audio/beatGrid';
import { BOSS_LOOKS, BOSS_SCALE, bossFigures, bossName, BossLook, fistPath, LOB_START_LIFT, shadowFistShown, WINDUP_BEATS } from '../game/boss';
import { ArenaLayout, computeArenaLayout, FIGHTER_HEIGHT, FLOOR_Y, isShortFight } from '../game/layout';
import { HIT_WINDOWS } from '../game/timing';
import { HIT_LOG_FADE_SECONDS, HIT_LOG_SECONDS, hitLogArea, HitLogEntry, HudBox, JUDGEMENT_COLORS } from '../game/hitLog';
import { Enemy } from '../types/game';
import { knockedOverPose, LIMP_TIME, type DebrisPiece, type LooseItem } from '../game/debrisPhysics';
import { enemyPoseFor } from '../game/customAnimation';
import { getActiveAnimations } from '../game/animationLibrary';
import { drawEnemyArt } from './enemyArt';
import { SHIELD_COLOR } from '../game/toughEnemies';
import { drawLimpEnemy, drawWholeEnemy, onEnemyHead } from './enemySprites';
import { drawHeroLoosePart, forgetOthers, heroPicturesAllIn, heroStillLoading, SILHOUETTE } from './heroSprites';
import { drawBackdropLayers } from './backdropArt';
import { drawConveyors, drawPit } from './stageArt';
import { applyHeroBuild, drawFighter, drawFlyingArmOverHit, drawMeatHooks, drawStrawBurst, drawImpactRipple, drawShotFlash, drawSlashCrescent } from './fighterArt';
import { FIGHTER_TIERS, fighterTier, FighterTier } from '../game/fighterTier';
import { bodyFill, drawNeonBody, neonHead, neonLimb, neonShape } from './neonBody';
import { drawEnemyStep, newEnemyFrame } from './enemyFrames';
import { flatFist, flatFloorShadow, paintFloorShadow, shadowStops, flatSlash, flatParticles, flatShard, flatSmoke, flatStage, flatStrikeZones, flatTimingRing, latestPicture } from './flatScene';
import { flatBoltTrail, flatLobTarget, flatPortal, flatReturning, flatRoar, flatWindup, flatWisp } from './flatBoss';
import { drawPicture, setPictureDensity, setPictureZoom } from './pictures';
import { scenePreparer, type Task } from './prepareScene';
import { frameDue, glowsWhenFast, graphicsLevel, MOST_SPARKS, MOST_WRECKAGE, noteFrame, pixelRatio, settleLevel } from './graphicsLevel';

interface NeonCanvasProps {
  engine: GameEngine;
  scanlines: boolean;
  /** A menu lies over all of it: nothing needs to be drawn */
  covered?: boolean;
  /** Make no pictures for the next song just now: the unlock popup needs all of a slow phone */
  rest?: boolean;
}

/** How long a struck enemy flashes white before it is gone (ms) */
const HIT_FLASH_MS = 110;
/** Depth of the conveyor floor behind the fighters' feet (world units) */
const FLOOR_BACK = 34;

export const NeonCanvas: React.FC<NeonCanvasProps> = ({ engine, scanlines, covered = false, rest = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coveredNow = useRef(covered);
  coveredNow.current = covered;
  const restNow = useRef(rest);
  restNow.current = rest;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // (nothing shows through it: the page behind need not be blended in)
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;
    glowsWhenFast(ctx);
    const stagePictures = flatStage();
    const prepare = scenePreparer(drawDebrisList);
    let waiting: { go: () => void; since: number; asked: boolean } | null = null;
    engine.beforeStart = () =>
      new Promise((go) => {
        settleLevel();
        // (those looked at in the menus)
        forgetOthers([engine.hero.id, ...enemySetArt(enemySetInUse())]);
        if (graphicsLevel() === 0) {
          // (only for the drawings of the fighter and the enemies themselves, on a slow line)
          const who = [engine.hero.id as string, ...enemySetArt(enemySetInUse())];
          const from = performance.now();
          const look = () => (who.every(heroPicturesAllIn) || performance.now() - from > 8000 ? go() : void setTimeout(look, 50));
          return look();
        }
        waiting?.go();
        waiting = { go, since: performance.now(), asked: false };
      });
    const bossBar = latestPicture();
    const overlay = layerCanvas();
    let dpr = pixelRatio();

    let animationFrameId: number;
    let lastTimestamp = performance.now();
    let conveyorOffset = 0;

    // The canvas fills its box (the game's 4:3-limited frame), not the whole window
    let width = 1;
    let height = 1;
    const resize = () => {
      dpr = pixelRatio();
      const box = canvas.parentElement;
      width = Math.max(1, box ? box.clientWidth : window.innerWidth);
      height = Math.max(1, box ? box.clientHeight : window.innerHeight);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    window.addEventListener('resize', resize);
    const watch = typeof ResizeObserver !== 'undefined' && canvas.parentElement ? new ResizeObserver(resize) : null;
    if (watch && canvas.parentElement) watch.observe(canvas.parentElement);
    resize();

    // Where the HUD's score row is, so the hit lists keep clear of it (re-read now and then)
    let hud: HudBox | null = null;
    let hudReadAt = -Infinity;
    const readHud = (now: number) => {
      if (now - hudReadAt < 500) return hud;
      hudReadAt = now;
      const el = document.querySelector('[data-hud-scores]');
      const r = el?.getBoundingClientRect();
      // Its three blocks: combo, rank, score
      const [combo, rank, score] = el ? [...el.children].map((c) => c.getBoundingClientRect()) : [];
      // In the canvas's own coordinates (the frame can sit lower down, below a bar)
      const at = canvas.getBoundingClientRect();
      const x = (v: number) => v - at.left;
      const y = (v: number) => v - at.top;
      hud =
        r && r.width > 0 && combo && rank && score
          ? { left: x(r.left), right: x(r.right), top: y(r.top), bottom: y(r.bottom), comboRight: x(combo.right), rankLeft: x(rank.left), rankRight: x(rank.right), scoreLeft: x(score.left) }
          : null;
      return hud;
    };

    const readout = speedReadout();

    const render = (timestamp: number) => {
      if (!frameDue(timestamp - lastTimestamp)) {
        animationFrameId = requestAnimationFrame(frame);
        return;
      }
      const began = performance.now();
      // (for the speed test on a phone: when each frame was drawn)
      if (import.meta.env.DEV) (window as unknown as { __drawn?: number[] }).__drawn?.push(timestamp);
      const dt = Math.min(0.1, (timestamp - lastTimestamp) / 1000);
      // (only the fight counts: behind a menu, and while a song loads, the pictures are made and frames are slow)
      if (engine.isRunning && engine.songTime > 2) noteFrame(timestamp - lastTimestamp);
      lastTimestamp = timestamp;
      // (a slow device goes down a level: fewer pixels from this frame on)
      if (pixelRatio() !== dpr) resize();
      if (!engine.isRunning) settleLevel();
      const level = graphicsLevel();
      engine.limits.debris = MOST_WRECKAGE[level];
      engine.limits.particles = MOST_SPARKS[level];
      engine.limits.simple = level >= 2;
      newEnemyFrame();
      // A slow device: everything from ready-made pictures
      const flat = level > 0;

      const layout = computeArenaLayout(width, height);
      setPictureDensity(layout.scale * dpr);

      // A song waits until a slow device has made its pictures: nothing but that, and how far it is
      if (waiting) {
        prepare.work(engine, layout.scale * dpr, 0);
        if (!waiting.asked) {
          waiting.asked = true;
          hudReadAt = -Infinity;
          prepare.add(hitWordTasks(engine, width, height, layout, readHud(timestamp)));
        }
        prepare.work(engine, layout.scale * dpr, 60);
        // (a picture that never comes must not keep the song waiting)
        if (prepare.share() < 1 && performance.now() - waiting.since < 20000) {
          drawGettingReady(ctx, dpr, width, height, prepare.share());
          animationFrameId = requestAnimationFrame(frame);
          return;
        }
        waiting.go();
        waiting = null;
      }

      // Behind a menu nobody sees the fight: only the pictures of the next song are made
      if (coveredNow.current && (!engine.isRunning || engine.paused)) {
        setPictureZoom(1);
        if (flat && !restNow.current) prepare.work(engine, layout.scale * dpr, 10);
        animationFrameId = requestAnimationFrame(frame);
        return;
      }

      // Update engine physics (enemies, debris, conveyor belt forces)
      engine.update(dt, layout.worldHalfWidth);

      // Inward conveyor scrolling (world units)
      const conveyorSpeed = engine.beltSpeed();
      conveyorOffset = (conveyorOffset + dt * conveyorSpeed) % 40;

      // 1 on each beat, fading before the next: drives everything that pulses with the music.
      const pulse = engine.track ? beatPulse(engine.songTime, engine.beatGrid, 5) : 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep void background
      ctx.fillStyle = '#060713';
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      if (engine.screenShake > 0) {
        const shakeX = (Math.random() - 0.5) * engine.screenShake * 2;
        const shakeY = (Math.random() - 0.5) * engine.screenShake * 2;
        ctx.translate(shakeX, shakeY);
      }

      // Screen-space backdrop (kept dim and distant so the fight stays readable)
      const key = `${engine.backdrop.sky},${engine.backdrop.centre},${engine.backdrop.skyline},${engine.backdrop.floor},${scanlines}`;
      const ready = flat && stagePictures.backdrop(ctx, key, width, height, dpr, pulse, (g, beat) => {
        g.fillStyle = '#060713';
        g.fillRect(0, 0, width, height);
        drawBackdrop(g, layout, width, beat, engine, 0.3);
        // (one see-through sheet over the whole screen less in every frame)
        if (scanlines) drawScanlines(g, width, height);
      });
      if (!ready) drawBackdrop(ctx, layout, width, pulse, engine);

      // World space: everything in the fight is drawn in world units, scaled to fit the screen.
      ctx.save();
      const zoom = 1 + engine.cameraKick.zoom;
      setPictureZoom(zoom);
      ctx.translate(layout.originX, layout.originY);
      // Zoom punch is centred on the fighter's chest so it feels like the camera leans in.
      ctx.translate(0, -20 * layout.scale);
      ctx.scale(zoom, zoom);
      ctx.translate(engine.cameraKick.x * layout.scale, 20 * layout.scale);
      ctx.scale(layout.scale, layout.scale);

      const halfW = layout.worldHalfWidth / zoom + 20;
      const worldBottom = (height - layout.originY) / layout.scale + 20;

      // The belts and the pit, styled to match the chosen floor (see stageArt)
      const stage = { ctx, halfW, top: FLOOR_Y - FLOOR_BACK, front: FLOOR_Y + 22, worldBottom, pitRadius: engine.pitRadius, conveyorOffset, pulse };
      if (flat) {
        // (made for the widest view, which is the one without a zoom punch)
        stagePictures.floor(ctx, { ...stage, halfW: layout.worldHalfWidth + 20 }, engine.backdrop.floor, layout.scale * dpr);
      } else {
        drawConveyors(stage, engine.backdrop.floor);
        drawPit(stage, engine.backdrop.floor, FLOOR_Y);
      }
      // Saw Face's top-level form: enemies on meat hooks, a static part of the stage behind the fight
      if (engine.hero.id === 'sawFace' && fighterTier(engine.scoreState.combo).ascended) drawMeatHooks(ctx, performance.now() / 1000);
      if (flat) flatStrikeZones(ctx, engine);
      else drawTacticalStrikeZones(ctx, engine);
      drawFloorShadowsAndReflections(ctx, engine, halfW);
      drawDebrisPieces(ctx, engine);
      drawBoss(ctx, engine);
      drawFullSizedEnemies(ctx, engine, halfW, false);
      drawPlayer(ctx, engine);
      if (flat) flatParticles(ctx, engine.particles);
      else drawParticles(ctx, engine);
      // Boss fists go above the fighter and the effects: a big move must never hide one
      drawFullSizedEnemies(ctx, engine, halfW, true);
      drawReturningFists(ctx, engine);
      drawBossKo(ctx, engine);
      // Last, so no effect can ever cover the timing cue.
      drawTimingRings(ctx, engine);
      ctx.restore();

      ctx.restore();

      if (engine.crowdPop > 0) {
        drawCrowdPop(ctx, width, height, engine.crowdPop);
      }
      if (!flat) drawBossBar(ctx, engine, width, height);
      else if (engine.boss && !engine.boss.ko) {
        const high = Math.max(60, height * 0.2);
        const top = isShortFight(width, height) ? BOSS_BAR_TOP - 6 : height - high;
        const { plan, ragedAt, shownHp, shownSideHp } = engine.boss;
        const visible = bossFigures(plan, engine.songTime, engine.fistFlight)[0].visible;
        const state = [plan.kind, !!ragedAt, Math.round(shownHp), Math.round(shownSideHp.left), Math.round(shownSideHp.right), visible, width, height, dpr].join();
        bossBar(ctx, state, { x: width * 0.2, y: top, w: width * 0.6, h: high }, dpr, (g) => drawBossBar(g, engine, width, height));
      }
      if (engine.hitLog.length > 0) {
        // Up from the horizon, and never down among the fighters' and enemies' heads
        const heads = layout.floorScreenY - FIGHTER_HEIGHT * layout.scale;
        drawHitLists(ctx, engine.hitLog, width, height, layout.horizonY - 10, heads - 24, layout.scale, readHud(timestamp));
      }

      if (scanlines && level < 2) {
        // (always the same picture: drawn once for each size)
        if (overlay.fit(canvas.width, canvas.height) && overlay.ctx) {
          overlay.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawScanlines(overlay.ctx, width, height);
        }
        ctx.drawImage(overlay.canvas, 0, 0, width, height);
      }

      setPictureZoom(1);
      // The pictures of a song are made behind the menus, never in a song (paused, the screen may have changed its size)
      if (flat && (!engine.isRunning || engine.paused)) prepare.work(engine, layout.scale * dpr, 18);

      if (readout) readout(ctx, height, timestamp, performance.now() - began, `level ${level}, ${canvas.width}x${canvas.height}, ${engine.debris.length} pieces`, engine.songTime);

      if (import.meta.env.DEV) (window as unknown as { __codes?: number[][] }).__codes?.push([began, performance.now() - began]);
      animationFrameId = requestAnimationFrame(frame);
    };

    // A frame that fails must not stop the song for good (with the music still playing): start the next one clean
    let failed = 0;
    const frame = (timestamp: number) => {
      try {
        render(timestamp);
      } catch (error) {
        if (failed++ < 3) console.error(error);
        resize();
        animationFrameId = requestAnimationFrame(frame);
      }
    };
    animationFrameId = requestAnimationFrame(frame);

    return () => {
      window.removeEventListener('resize', resize);
      watch?.disconnect();
      cancelAnimationFrame(animationFrameId);
      engine.beforeStart = null;
      waiting?.go();
    };
  }, [engine, scanlines]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full block cursor-crosshair touch-none select-none"
    />
  );
};

// --- RENDER HELPERS ---

/**
 * Test builds only, with `?speed`, in the corner: frames a second, the game's own milliseconds in each, and how long the
 * slowest 1% and 0.1% of the frames since the song began took (99% and 99.9% of them were quicker).
 */
function speedReadout() {
  if (!import.meta.env.DEV || !new URLSearchParams(window.location.search).has('speed')) return null;
  let from = 0;
  let frames = 0;
  let code = 0;
  let worst = 0;
  let last = 0;
  let text = '';
  let gaps: number[] = [];
  return (ctx: CanvasRenderingContext2D, height: number, now: number, ms: number, about: string, songTime: number) => {
    frames++;
    if (songTime < 1) gaps = [];
    else if (now - last < 2000) gaps.push(now - last);
    code += ms;
    worst = Math.max(worst, now - last);
    last = now;
    if (now - from > 2000) {
      const sorted = [...gaps].sort((a, b) => a - b);
      const at = (share: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))].toFixed(0) : '-');
      text = `${((frames * 1000) / (now - from)).toFixed(0)} fps | 99%: ${at(0.99)} ms | 99.9%: ${at(0.999)} ms | worst now ${worst.toFixed(0)} ms | code ${(code / frames).toFixed(1)} ms | ${about}`;
      from = now;
      frames = code = worst = 0;
    }
    ctx.save();
    ctx.font = '700 13px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 8, height - 8);
    ctx.restore();
  };
}

/** While a slow device makes the pictures of a song: how far it is */
function drawGettingReady(ctx: CanvasRenderingContext2D, dpr: number, width: number, height: number, share: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#060713';
  ctx.fillRect(0, 0, width, height);
  const w = Math.min(360, width * 0.5);
  const x = (width - w) / 2;
  const y = height * 0.6;
  ctx.fillStyle = '#ffe600';
  ctx.font = `italic ${Math.max(18, Math.round(height * 0.07))}px ${ARCADE_FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('GETTING READY', width / 2, y - 14);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1b1b29';
  ctx.fillRect(x, y, w, 10);
  ctx.fillStyle = '#ffe600';
  ctx.fillRect(x, y, w * share, 10);
}

/** The words of every hit there can be ("PERFECT FLYING KNEE"), written once each where nobody sees them */
function hitWordTasks(engine: GameEngine, width: number, height: number, layout: ArenaLayout, hud: HudBox | null): Task[] {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (!g) return [];
  const heads = layout.floorScreenY - FIGHTER_HEIGHT * layout.scale;
  const say = (line: Pick<HitLogEntry, 'text' | 'detail' | 'move'>) => () => {
    // (small enough that they are all on this canvas: what falls outside never reaches the graphics chip)
    const fit = 256 / Math.max(width, height);
    g.setTransform(fit, 0, 0, fit, 0, 0);
    drawHitLists(g, [{ ...line, id: 0, lane: 'left', at: performance.now() }], width, height, layout.horizonY - 10, heads - 24, layout.scale, hud);
  };
  return [
    () => drawCrowdPop(g, 256, 256, 1),
    // What only comes at the end: the K.O. stamp, and the shadow of your own fighter
    () => {
      setPictureDensity(layout.scale * pixelRatio());
      g.setTransform(1, 0, 0, 1, 128, 128);
      drawKoStamp(g, BOSS_LOOKS.leaper.accent);
    },
    () => {
      const size = layout.scale * pixelRatio() * BOSS_SCALE;
      g.setTransform(size, 0, 0, size, 128, 128);
      drawFighter(g, engine.hero.idlePose, { tier: SHADOW_TIER, facing: 1, time: 0, hero: engine.hero.id });
    },
    say({ text: 'MISS' }),
    ...engine.hero.moves.flatMap(({ name: move }) => [say({ text: 'PERFECT', move }), ...(['EARLY', 'LATE'] as const).flatMap((detail) => [say({ text: 'GOOD', detail, move }), say({ text: 'OK', detail, move })])]),
  ];
}

/** A canvas nobody sees, as big as the game's. `fit` is true when it had to be made that size, so it is empty. */
function layerCanvas() {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (ctx) glowsWhenFast(ctx);
  let made = false;
  return {
    canvas,
    ctx,
    fit(w: number, h: number) {
      if (made && canvas.width === w && canvas.height === h) return false;
      made = true;
      canvas.width = w;
      canvas.height = h;
      return true;
    },
  };
}

function colorWithAlpha(hex: string, alpha: number): string {
  if (hex.startsWith('#') && hex.length === 7) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return hex;
}

/** Blend a #rrggbb colour toward white. amount 0 = original, 1 = white. */
function heatColor(hex: string, amount: number): string {
  if (!(hex.startsWith('#') && hex.length === 7) || amount <= 0) return hex;
  const mix = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(c + (255 - c) * Math.min(1, amount));
  };
  return `rgb(${mix(1)}, ${mix(3)}, ${mix(5)})`;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** The distant backdrop: the player's chosen sky, centrepiece, skyline and floor (see backdropArt). */
function drawBackdrop(ctx: CanvasRenderingContext2D, layout: ArenaLayout, width: number, pulse: number, engine: GameEngine, bass = audioEngine.bassMeter) {
  drawBackdropLayers(
    {
      ctx,
      width,
      cx: layout.originX,
      hy: layout.horizonY,
      s: layout.scale,
      beltTop: layout.originY + (FLOOR_Y - FLOOR_BACK) * layout.scale,
      pulse,
      bass,
      time: performance.now() / 1000,
    },
    engine.backdrop
  );
}

function drawTacticalStrikeZones(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  const hitDist = engine.hitLineOffset;
  const now = engine.songTime;

  const inRange = (lane: 'left' | 'right') =>
    engine.enemies.some((e) => !e.defeated && e.lane === lane && Math.abs(e.targetTime - now) < HIT_WINDOWS.GOOD);

  ctx.save();
  for (const lane of ['left', 'right'] as const) {
    const side = lane === 'left' ? -1 : 1;
    const x = side * hitDist;
    const color = lane === 'left' ? '#00f3ff' : '#ff007f';
    const hot = inRange(lane);

    ctx.strokeStyle = colorWithAlpha(color, hot ? 0.95 : 0.4);
    ctx.shadowColor = color;
    ctx.shadowBlur = hot ? 18 : 6;
    ctx.lineWidth = hot ? 2.2 : 1.4;

    // Bracket opening toward the incoming enemies
    ctx.beginPath();
    ctx.moveTo(x + side * 12, -62);
    ctx.lineTo(x, -62);
    ctx.lineTo(x, FLOOR_Y + 4);
    ctx.lineTo(x + side * 12, FLOOR_Y + 4);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(x, FLOOR_Y + 2, 18, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Timing rings: for each lane's next enemy, a ring closes in on the strike
 * zone and meets it EXACTLY on the beat. The enemy body is wide, so "when is it
 * touching the line?" is fuzzy; the ring gives a precise moment to hit on.
 */
function drawTimingRings(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  const now = engine.songTime;
  // Players read "a circle appeared" as "hit now", so it only shows while a press can
  // land (the OK window), shrinking onto the target ring at the PERFECT moment.
  const lead = HIT_WINDOWS.OK;

  ctx.save();
  for (const lane of ['left', 'right'] as const) {
    const next = nextEnemyInLane(engine, lane);
    if (!next) continue;

    const remaining = next.targetTime - now;
    if (remaining > lead) continue;

    const side = lane === 'left' ? -1 : 1;
    const cx = side * engine.hitLineOffset;
    const cy = -2;
    const baseR = 22;
    const progress = Math.max(0, remaining / lead);
    const r = baseR + progress * 36;
    const color = lane === 'left' ? '#00f3ff' : '#ff007f';
    if (graphicsLevel() > 0) {
      flatTimingRing(ctx, lane, cx, cy, progress, Math.abs(remaining) < HIT_WINDOWS.PERFECT);
      continue;
    }

    ctx.strokeStyle = colorWithAlpha(color, 0.75 + (1 - progress) * 0.25);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.5 + (1 - progress) * 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Fixed target ring the moving ring closes onto
    ctx.strokeStyle = colorWithAlpha('#ffffff', Math.abs(remaining) < HIT_WINDOWS.PERFECT ? 0.9 : 0.22);
    ctx.lineWidth = 1;
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFloorShadowsAndReflections(ctx: CanvasRenderingContext2D, engine: GameEngine, halfW: number) {
  ctx.save();

  const shadow = (x: number, color: string, w: number, strength = 1) => {
    if (graphicsLevel() > 0) return flatFloorShadow(ctx, x, color, w, strength);
    ctx.save();
    ctx.globalAlpha *= strength;
    ctx.translate(x, FLOOR_Y + 2);
    paintFloorShadow(ctx, w, 0.22, shadowStops(color));
    ctx.restore();
  };

  shadow(engine.playerOffsetX, '#00f3ff', 34);

  const next = [nextEnemyInLane(engine, 'left'), nextEnemyInLane(engine, 'right')];
  for (const enemy of engine.enemies) {
    if (enemy.defeated || Math.abs(enemy.x) > halfW + 60) continue;
    if (Math.abs(enemy.x) < engine.pitRadius) continue; // no shadow over the empty pit
    const seen = enemyStrength(engine, enemy, next.includes(enemy));
    if (seen > 0) shadow(enemy.x, enemy.color, 30, seen);
  }

  ctx.restore();
}

// SHATTERED ENEMY PIECES: rigid sticks, heads and armour shards (see debrisPhysics.ts)
function drawDebrisPieces(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  drawDebrisList(ctx, engine.debris);
}

/**
 * The pieces struck enemies break into (also used by the title screen's
 * fight). In the game fresh pieces glow white-hot; `whiteHot: false` keeps
 * them in their own colour (the title, where the white was distracting).
 */
export function drawDebrisList(ctx: CanvasRenderingContext2D, pieces: DebrisPiece[], { whiteHot = true }: { whiteHot?: boolean } = {}) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const smoke: DebrisPiece[] = [];
  for (const p of pieces) {
    // (its pictures are still on the way: no sticks in their place)
    if (heroStillLoading(p.art?.who ?? p.body?.who)) continue;
    if (p.role === 'smoke') {
      smoke.push(p);
      continue;
    }
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    // Bright on impact, then fades back so it never competes with incoming enemies.
    // (a whole body, and what came off it: seen in the air, dim once it lies there)
    const quiet = p.body || p.role in LOOSE_ITEMS ? Math.max(0.4, Math.min(0.9, 0.9 - (p.life - 0.3) * 0.6)) : 0.45;
    const presence = quiet + (1 - quiet) * p.heat;
    ctx.globalAlpha = Math.max(0, p.alpha) * presence;

    // Same solid-neon look as the bodies they came from. Fresh pieces glow
    // white-hot and cool down to the enemy's colour.
    const flat = graphicsLevel() > 0;
    const outline = whiteHot && !flat ? heatColor(p.color, p.heat * 0.85) : p.color;
    // Only fresh (hot) pieces glow; cooled pieces stay quiet in the background.
    const glow = p.heat > 0.15 ? 6 + p.heat * 14 : 0;
    const fill = bodyFill(p.color);

    if (p.art && drawDebrisArt(ctx, p.art, p.color, whiteHot ? p.heat : 0)) {
      // (the struck enemy's own arm, leg, chest or head)
    } else if (p.body && drawKnockedOver(ctx, p, whiteHot ? p.heat : 0)) {
      // (the whole enemy)
    } else if (p.role in LOOSE_ITEMS) {
      const item = p.role as keyof typeof LOOSE_ITEMS;
      const reach = (p.halfLength + p.radius) * 2.4 + 2;
      if (flat) drawPicture(ctx, `loose,${item},${p.color},${p.accent},${p.radius.toFixed(1)},${p.halfLength.toFixed(1)}`, { x: -reach, y: -reach, w: reach * 2, h: reach * 2 }, (g) => drawLooseBit(g, p, item));
      else drawLooseBit(ctx, p, item);
    } else if (p.shape === 'circle') {
      neonHead(ctx, { x: 0, y: 0 }, p.radius, { color: outline, glow });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.radius * 0.1, -1.5, p.radius * 0.7, 3); // visor
    } else if (p.shape === 'segment') {
      neonLimb(ctx, { x: -p.halfLength, y: 0 }, { x: p.halfLength, y: 0 }, p.radius * 2, outline, fill, glow);
      if (whiteHot && p.heat > 0.05) {
        // Freshly cut ends glow
        ctx.fillStyle = colorWithAlpha('#fff6c0', p.heat);
        ctx.shadowColor = '#fff6c0';
        ctx.shadowBlur = 10 * p.heat;
        ctx.beginPath();
        ctx.arc(-p.halfLength, 0, p.radius * 1.05, 0, Math.PI * 2);
        ctx.arc(p.halfLength, 0, p.radius * 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (flat) {
      flatShard(ctx, p);
    } else {
      const sz = p.halfLength;
      neonShape(ctx, [{ x: -sz, y: -sz * 0.5 }, { x: sz, y: 0 }, { x: -sz * 0.5, y: sz }], outline, glow);
    }

    ctx.restore();
  }
  if (graphicsLevel() > 0) flatSmoke(ctx, smoke);
  else drawSmoke(ctx, smoke);

  ctx.restore();
}

/**
 * The puffs of smoke ninjas leave: about 70% see-through, so the next enemy is seen in them. All the puffs of a colour are
 * one shape: drawn one by one they would add up to solid white where they overlap.
 */
function drawSmoke(ctx: CanvasRenderingContext2D, puffs: DebrisPiece[]) {
  ctx.shadowBlur = 0;
  for (const accent of new Set(puffs.map((p) => p.accent))) {
    const cloud = puffs.filter((p) => p.accent === accent && p.alpha > 0);
    // (shaded in the enemy's colour below, light above)
    for (const [color, alpha, size, up] of [[accent, 0.2, 1, 0], [cloud[0]?.color ?? accent, 0.14, 0.8, 0.16]] as const) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const { x, y, radius } of cloud) {
        ctx.moveTo(x - radius * up + radius * size, y - radius * up);
        ctx.arc(x - radius * up, y - radius * up, radius * size, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }
}

/** An enemy knocked over in one piece, white-hot at first. False until its pictures have loaded. */
function drawKnockedOver(ctx: CanvasRenderingContext2D, p: DebrisPiece, heat: number): boolean {
  const b = p.body!;
  const pose = knockedOverPose(b, p.life);
  ctx.save();
  ctx.shadowBlur = 0;
  // (its bone runs up its body)
  ctx.rotate(Math.PI / 2);
  ctx.scale(b.scale * b.flip, b.scale);
  ctx.translate(-b.middle.x, -b.middle.y);
  let drawn: boolean;
  if (p.life < LIMP_TIME) {
    // (solid while it still moves: a see-through body of many pieces is slow to draw)
    ctx.globalAlpha = 1;
    drawn = drawWholeEnemy(ctx, b.who, pose, heat > 0 && p.life < 0.07 ? SILHOUETTE : p.color);
  } else {
    drawn = drawLimpEnemy(ctx, b.who, b.limp, b.middle, p.color);
  }
  ctx.restore();
  return drawn;
}

/** What each loose item looks like, `r` its radius and `l` half its length. The outline is dark ink, drawn by `ink()`. */
const LOOSE_ITEMS: Record<Exclude<LooseItem, 'smoke'>, (ctx: CanvasRenderingContext2D, r: number, l: number, color: string, ink: () => void, accent: string) => void> = {
  pearl(ctx, r, _l, _color, ink) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ink();
  },
  curler(ctx, r, l, _color, ink) {
    ctx.rect(-l, -r, l * 2, r * 2);
    ink();
    // (the foil round its middle)
    ctx.fillStyle = '#c2cfd8';
    ctx.fillRect(-l * 0.6, -r + 0.6, l * 1.2, r * 2 - 1.2);
  },
  sweet(ctx, r, l, _color, ink) {
    // (its wrapper is twisted at both ends)
    for (const s of [-1, 1]) {
      ctx.moveTo(s * r * 0.6, 0);
      ctx.lineTo(s * (l + r * 0.6), -r * 0.9);
      ctx.lineTo(s * (l + r * 0.6), r * 0.9);
      ctx.closePath();
    }
    ink();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ink();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(-r * 0.5, -r * 0.6, r * 0.6, r * 0.45);
  },
  teeth(ctx, r, l, color, ink) {
    // (two pink gums, a row of teeth on each, a little open at one end)
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.rotate(s * 0.16);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-l, s > 0 ? 0 : -r * 1.3, l * 2, r * 1.3, r * 0.5);
      ink();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.rect(-l * 0.85, s > 0 ? 0 : -r * 0.65, l * 1.7, r * 0.65);
      for (let i = 1; i < 4; i++) {
        ctx.moveTo(-l * 0.85 + (i * l * 1.7) / 4, 0);
        ctx.lineTo(-l * 0.85 + (i * l * 1.7) / 4, s * r * 0.65);
      }
      ctx.lineWidth = 0.7;
      ink();
      ctx.restore();
    }
  },
  wool(ctx, r, _l, _color, ink) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ink();
    // (the threads round it, and its loose end)
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (const k of [0.3, 0.75]) {
      ctx.moveTo(-r * 0.9, r * 0.3);
      ctx.quadraticCurveTo(0, -r * k * 1.6, r * 0.9, r * 0.3);
      ctx.moveTo(-r * 0.3, -r * 0.9);
      ctx.quadraticCurveTo(r * k * 1.6, 0, -r * 0.3, r * 0.9);
    }
    ctx.stroke();
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(r * 0.7, r * 0.7);
    ctx.quadraticCurveTo(r * 1.8, r * 0.8, r * 1.9, r * 2);
    ctx.stroke();
  },
  biscuit(ctx, r, _l, _color, ink) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ink();
    ctx.fillStyle = '#6b3a1c';
    for (const [x, y] of [[-0.4, -0.35], [0.4, -0.2], [-0.1, 0.4], [0.5, 0.5], [-0.6, 0.25]]) ctx.fillRect(x * r - r * 0.13, y * r - r * 0.13, r * 0.3, r * 0.3);
  },
  fish(ctx, r, l, _color, ink) {
    ctx.moveTo(-l * 0.7, 0);
    ctx.lineTo(-l - r * 0.6, -r);
    ctx.lineTo(-l - r * 0.6, r);
    ctx.closePath();
    ink();
    ctx.beginPath();
    ctx.ellipse(r * 0.2, 0, l, r, 0, 0, Math.PI * 2);
    ink();
    ctx.fillStyle = '#05090f';
    ctx.beginPath();
    ctx.arc(l * 0.6, -r * 0.25, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  },
  flower(ctx, r, _l, color, ink) {
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.46, 0, Math.PI * 2);
      ink();
    }
    ctx.fillStyle = color === '#ffd84a' ? '#ff8a2e' : '#ffd84a';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  },
  duck(ctx, r, l, color, ink) {
    // (its body, with the tail up)
    ctx.moveTo(-l - r, -r * 0.7);
    ctx.quadraticCurveTo(-l * 0.6, r * 0.1, l * 0.3, -r * 0.35);
    ctx.quadraticCurveTo(l + r * 0.7, -r * 0.3, l + r * 0.3, r * 0.6);
    ctx.quadraticCurveTo(l, r * 1.15, 0, r * 1.1);
    ctx.quadraticCurveTo(-l - r * 0.7, r * 1.1, -l - r, -r * 0.7);
    ink();
    ctx.fillStyle = '#ff7a1e';
    ctx.beginPath();
    ctx.ellipse(l * 0.7 + r * 0.95, -r * 0.8, r * 0.5, r * 0.28, 0, 0, Math.PI * 2);
    ink();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(l * 0.7, -r * 0.9, r * 0.78, 0, Math.PI * 2);
    ink();
    ctx.fillStyle = '#05090f';
    ctx.beginPath();
    ctx.arc(l * 0.7 + r * 0.25, -r * 1.05, r * 0.17, 0, Math.PI * 2);
    ctx.fill();
  },
  coin(ctx, r, _l, _color, ink) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ink();
    ctx.strokeStyle = '#a86a08';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff6c4';
    ctx.fillRect(-r * 0.45, -r * 0.55, r * 0.3, r * 0.9);
  },
  ball(ctx, r, _l, _color, ink) {
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ink();
    // (a tennis ball's two seams)
    ctx.beginPath();
    ctx.arc(0, 0, r - 0.6, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 0.7;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(s * r * 1.3, 0, r * 0.9, 0, Math.PI * 2);
      ctx.stroke();
    }
  },
  star(ctx, r, _l, _color, ink) {
    // (a throwing star: four points and a hole)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const d = i % 2 ? r * 0.42 : r * 1.25;
      ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
    ink();
    ctx.fillStyle = '#05090f';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  },
  log(ctx, r, l, _color, ink, accent) {
    ctx.roundRect(-l, -r, l * 2, r * 2, r * 0.5);
    ink();
    // (the bark: a dark side and a few cracks)
    ctx.fillStyle = '#74432a';
    ctx.beginPath();
    ctx.roundRect(-l + 0.6, r * 0.3, l * 2 - 1.2, r * 0.7 - 0.6, r * 0.3);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [x, y, w] of [[-0.7, -0.45, 0.4], [-0.55, 0.1, 0.3], [0.4, -0.5, 0.25], [0.35, 0.05, 0.35]]) {
      ctx.moveTo(x * l, y * r);
      ctx.lineTo((x + w) * l, y * r);
    }
    ctx.stroke();
    // (the cloth round its middle)
    ctx.lineWidth = 1.2;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.rect(-l * 0.2, -r - 0.8, l * 0.42, r * 2 + 1.6);
    ink();
    // (the cut end, with its rings)
    ctx.fillStyle = '#efca92';
    ctx.beginPath();
    ctx.ellipse(l, 0, r * 0.45, r, 0, 0, Math.PI * 2);
    ink();
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(l, 0, r * 0.22, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  },
};

/** Something that came off a person who was knocked over */
function drawLooseBit(ctx: CanvasRenderingContext2D, p: DebrisPiece, item: keyof typeof LOOSE_ITEMS) {
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#05090f';
  ctx.lineWidth = 1.2;
  ctx.fillStyle = p.color;
  ctx.beginPath();
  LOOSE_ITEMS[item](ctx, p.radius, p.halfLength + p.radius * 0.4, p.color, () => {
    ctx.fill();
    ctx.stroke();
  }, p.accent);
}

/** A struck enemy's own drawn piece, white-hot at first. False until its pictures have loaded. */
function drawDebrisArt(ctx: CanvasRenderingContext2D, art: NonNullable<DebrisPiece['art']>, color: string, heat: number): boolean {
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.scale(art.scale, art.scale);
  const drawn = drawHeroLoosePart(ctx, art.who, art.part, color, art.flip);
  if (drawn && heat > 0.05 && graphicsLevel() < 2) {
    ctx.globalAlpha *= heat * 0.85;
    drawHeroLoosePart(ctx, art.who, art.part, SILHOUETTE, art.flip);
  }
  ctx.restore();
  return drawn;
}

interface EnemyDrawOptions {
  /** Draw as a solid white silhouette (the instant it is struck) */
  flash?: boolean;
  /** Extra scale multiplier (the flash swells as it fades) */
  grow?: number;
}

/**
 * How clearly an enemy (and his shadow) shows, 0 to 1. The next one due in his lane shows in full, the queue behind him is
 * dimmed. A boss's fists wait on the track from the start of the song, unseen until they are thrown: their shadows used to
 * lie there all song, under nobody. And nobody's shadow comes before his pictures have.
 */
function enemyStrength(engine: GameEngine, enemy: Enemy, isNext: boolean): number {
  if (enemy.bossAttack) return enemy.spawnTime > engine.songTime ? 0 : isNext ? 1 : 0.6;
  const { band, tier } = resolveBandTier(enemy);
  if (heroStillLoading(enemyArtName(band, tier))) return 0;
  // Enemies walk in from beyond the screen's edge; only on very wide screens can one already be
  // in view as the song starts, and those fade in over its first half second
  return (isNext ? 1 : 0.42) * Math.min(1, Math.max(0, engine.songTime / 0.5));
}

// FULL-SIZED CYBER ENEMIES: 3 Frequency Bands (Sub, Bass, High) x 3 Tiers (Low, Mid, High Hz)
/** `fists`: draw only the boss's fists (a later layer), or only everything else. */
function drawFullSizedEnemies(ctx: CanvasRenderingContext2D, engine: GameEngine, halfW: number, fists: boolean) {
  const now = performance.now();
  // The next enemy due in each lane is drawn at full strength; the queue behind
  // it is dimmed, so the player always knows which one to hit next.
  const nextLeft = nextEnemyInLane(engine, 'left');
  const nextRight = nextEnemyInLane(engine, 'right');

  // Draw back-to-front: queued enemies first, the next one on top.
  const ordered = [...engine.enemies].sort((a, b) => b.targetTime - a.targetTime);
  for (const enemy of ordered) {
    if (!!enemy.bossAttack !== fists) continue;
    if (enemy.defeated) {
      const age = enemy.deathTime !== undefined ? now - enemy.deathTime : Infinity;
      if (age < HIT_FLASH_MS) {
        const t = age / HIT_FLASH_MS;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        if (enemy.bossAttack) drawBossFist(ctx, enemy, engine, true, 1 + t * 0.8);
        else drawEnemyFigure(ctx, enemy, engine, { flash: true, grow: (enemy.tough ? TOUGH_GROW : 1) + t * 0.18 });
        ctx.restore();
      }
      continue;
    }
    if (Math.abs(enemy.x) > halfW + 120) continue;
    let strength = enemyStrength(engine, enemy, enemy === nextLeft || enemy === nextRight);
    if (strength <= 0) continue;
    // (seen early: the player must know that this one needs two hits)
    if (enemy.tough) strength = Math.max(strength, 0.75 * Math.min(1, engine.songTime / 0.5));
    ctx.save();
    ctx.globalAlpha = strength;
    if (enemy.bossAttack) drawBossFist(ctx, enemy, engine, false);
    else drawEnemyFigure(ctx, enemy, engine, enemy.tough ? { grow: TOUGH_GROW } : {});
    if (enemy.tough) {
      const age = enemy.thrownAt !== undefined ? now - (enemy.deathTime ?? 0) : Infinity;
      if (age < HIT_FLASH_MS) {
        ctx.save();
        ctx.globalAlpha = 1 - age / HIT_FLASH_MS;
        drawEnemyFigure(ctx, enemy, engine, { flash: true, grow: TOUGH_GROW });
        ctx.restore();
      }
      drawToughMarks(ctx, enemy);
    }
    ctx.restore();
  }
}

const TOUGH_GROW = 1.18;

/**
 * A tough enemy (see toughEnemies.ts): a gold shield toward the player while it is up, and over its
 * head one mark for each hit it still needs. Plain lines without glow, so it costs a phone nothing.
 */
function drawToughMarks(ctx: CanvasRenderingContext2D, enemy: Enemy) {
  const toPlayer = enemy.lane === 'left' ? 1 : -1;
  const shielded = enemy.thenAt !== undefined;
  ctx.save();
  ctx.translate(enemy.x, 0);
  ctx.lineJoin = 'round';

  if (shielded) {
    ctx.save();
    ctx.translate(toPlayer * 30, 4);
    ctx.scale(toPlayer, 1);
    ctx.beginPath();
    ctx.moveTo(-7, -50);
    ctx.quadraticCurveTo(15, -30, 15, 0);
    ctx.quadraticCurveTo(15, 30, -7, 50);
    ctx.quadraticCurveTo(3, 28, 3, 0);
    ctx.quadraticCurveTo(3, -28, -7, -50);
    ctx.closePath();
    ctx.fillStyle = colorWithAlpha(SHIELD_COLOR, 0.35);
    ctx.fill();
    ctx.strokeStyle = colorWithAlpha(SHIELD_COLOR, 0.3);
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = SHIELD_COLOR;
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  const marks = shielded ? 2 : 1;
  for (let i = 0; i < marks; i++) {
    const x = (i - (marks - 1) / 2) * 18;
    ctx.beginPath();
    ctx.moveTo(x, -101);
    ctx.lineTo(x + 7, -93);
    ctx.lineTo(x, -85);
    ctx.lineTo(x - 7, -93);
    ctx.closePath();
    ctx.fillStyle = SHIELD_COLOR;
    ctx.fill();
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

// THE END-OF-SONG BOSSES (see boss.ts): giant enemies throwing energy fists on the beat
function drawBoss(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  const boss = engine.boss;
  if (!boss || boss.ko || !engine.track) return;
  const look = BOSS_LOOKS[boss.plan.kind];
  const twins = boss.plan.kind === 'twins';
  const beat = beatPosition(engine.songTime, engine.beatGrid);

  for (const fig of bossFigures(boss.plan, engine.songTime, engine.fistFlight)) {
    if (!fig.visible || (twins && boss.downAt[fig.side])) continue;

    // Punches as each fist leaves its hand, and winds the next one up for a beat before
    let lastThrow = -Infinity;
    let nextThrow: Enemy | null = null;
    for (const e of engine.enemies) {
      if (!e.bossAttack || e.defeated || (twins && e.lane !== fig.side)) continue;
      if (e.spawnTime <= engine.songTime && e.spawnTime > lastThrow) lastThrow = e.spawnTime;
      if (e.spawnTime > engine.songTime && (!nextThrow || e.spawnTime < nextThrow.spawnTime)) nextThrow = e;
    }
    const punch = fig.running ? 0 : Math.max(0, 1 - (engine.songTime - lastThrow) / 0.22);
    const windupSec = (WINDUP_BEATS * 60) / engine.beatGrid.bpm;
    const charge = nextThrow ? 1 - (nextThrow.spawnTime - engine.songTime) / windupSec : 0;
    const hurt = performance.now() - boss.hurtAt < 90 && (!twins || boss.hurtSide === fig.side);

    // The Volt Runner sprints with the run cycle; otherwise the chosen enemy motion
    const base = fig.running
      ? enemyPoseFor('run', beat * 3, look.band, look.tier, getActiveAnimations())
      : enemyPoseFor(engine.enemyMotion, beat, look.band, look.tier, getActiveAnimations());
    const pose = {
      ...base,
      frontElbow: { x: base.frontElbow.x + 10 * punch, y: base.frontElbow.y - 4 * punch },
      frontHand: { x: base.frontHand.x + 26 * punch, y: base.frontHand.y - 10 * punch },
    };

    if (graphicsLevel() > 0) flatFloorShadow(ctx, fig.x, look.color, 70, fig.fade * (1 - Math.min(1, fig.lift / 200)));
    else {
    ctx.save();
    // A glow on the floor under it (fades as it lifts off)
    ctx.translate(fig.x, FLOOR_Y + 2);
    paintFloorShadow(ctx, 70, 0.2, [[0, colorWithAlpha(look.color, (twins ? 0.7 : 0.45) * fig.fade * (1 - Math.min(1, fig.lift / 200)))], [1, 'rgba(0,0,0,0)']]);
    ctx.restore();
    }

    // Speed trail: fading copies behind the Volt Runner while it sprints
    if (fig.running) {
      for (const k of [3, 2, 1]) {
        ctx.save();
        ctx.globalAlpha = 0.1 * (4 - k);
        drawBossBody(ctx, fig.x - fig.facing * 26 * k, fig.lift, fig.facing, 0, pose, look, false, beat, false);
        ctx.restore();
      }
    }
    // The Shadow Fighter's portal, opening where it's about to step out
    if (fig.portal > 0) drawPortal(ctx, fig.x, fig.portal, look, engine.songTime);
    ctx.save();
    if (boss.plan.kind === 'shadow') drawShadowFighter(ctx, engine, fig.x, fig.lift, fig.facing, punch, hurt, fig.angry, fig.fade, beat);
    else drawBossBody(ctx, fig.x, fig.lift, fig.facing, punch, pose, look, hurt, beat, fig.angry);
    ctx.restore();

    // The roar when it gets angry: rings bursting off it
    const roar = boss.ragedAt ? (performance.now() - boss.ragedAt) / 700 : 1;
    if (roar < 1) drawRoar(ctx, fig.x, -fig.lift - 70, roar, look);
    // The next fist, gathering in its hand (overhead for a lob). The Shadow Fighter's next
    // shot is always from the other side: it gathers in the portal it's about to step out of.
    const gathersHere = boss.plan.kind !== 'shadow' || (nextThrow && (nextThrow.lane === 'left') === fig.x < 0);
    if (nextThrow && charge > 0 && charge <= 1 && gathersHere && (fig.fade > 0 || fig.portal > 0)) {
      const handY = -6 - fig.lift - (nextThrow.bossMove === 'lob' ? LOB_START_LIFT : 0);
      drawWindup(ctx, fig.x, handY, charge, look, engine.songTime);
    }
  }
}

/** The Shadow Fighter is your own fighter, outlined in its colour (then darkened, see drawShadowFighter). */
const SHADOW_TIER: FighterTier = {
  ...FIGHTER_TIERS[0],
  name: 'SHADOW',
  color: BOSS_LOOKS.shadow.color,
  glow: 12,
  scarfColor: '#3a0034',
  visorColor: '#ff1744',
};
let shadowLayer: HTMLCanvasElement | null = null;

/**
 * The Shadow Fighter: a giant, dark copy of your own fighter, copying your pose (turned to
 * face you), with a glowing outline and red eyes. It's drawn on a small layer of its own,
 * darkened there, then laid on the screen with its glow; `alpha` fades it out and back in.
 */
function drawShadowFighter(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  x: number,
  lift: number,
  facing: 1 | -1,
  punch: number,
  hurt: boolean,
  angry: boolean,
  alpha: number,
  beat: number
) {
  if (alpha <= 0.01) return;
  const look = BOSS_LOOKS.shadow;
  // The patch of screen it can cover (device pixels)
  const m = ctx.getTransform();
  const at = (wx: number, wy: number) => ({ x: m.a * wx + m.c * wy + m.e, y: m.b * wx + m.d * wy + m.f });
  const a = at(x - 200, FLOOR_Y - lift - 310);
  const b = at(x + 200, FLOOR_Y - lift + 30);
  const left = Math.floor(Math.min(a.x, b.x));
  const top = Math.floor(Math.min(a.y, b.y));
  const w = Math.ceil(Math.abs(b.x - a.x));
  const h = Math.ceil(Math.abs(b.y - a.y));
  if (w <= 0 || h <= 0) return;
  if (!shadowLayer) shadowLayer = document.createElement('canvas');
  if (shadowLayer.width < w || shadowLayer.height < h) {
    shadowLayer.width = Math.max(w, shadowLayer.width);
    shadowLayer.height = Math.max(h, shadowLayer.height);
  }
  const l = shadowLayer.getContext('2d');
  if (!l) return;
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = 'source-over';
  l.clearRect(0, 0, shadowLayer.width, shadowLayer.height);

  // Your pose, turned to face the middle from its side
  const pose = engine.currentPose;
  const poseFacing: 1 | -1 = engine.bodyFacing === 'left' ? -1 : 1;
  l.setTransform(m.a, m.b, m.c, m.d, m.e - left, m.f - top);
  l.translate(x, -lift);
  l.translate(0, FLOOR_Y);
  l.rotate(facing * 0.16 * punch);
  l.scale(BOSS_SCALE * facing * poseFacing, BOSS_SCALE);
  l.translate(0, -FLOOR_Y);
  const body = l.getTransform();
  drawFighter(l, pose, { tier: SHADOW_TIER, facing: poseFacing, time: performance.now() / 1000, hero: engine.hero.id });

  // Darken all of it (white when it's hit)
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = 'source-atop';
  l.fillStyle = hurt ? 'rgba(255, 255, 255, 0.9)' : 'rgba(10, 0, 20, 0.8)';
  l.fillRect(0, 0, w, h);
  l.globalCompositeOperation = 'source-over';

  // Red eyes
  if (!hurt) {
    l.setTransform(body);
    // Bigger fighters (Saw Face) are drawn scaled up: put the eyes where their head is drawn
    applyHeroBuild(l, engine.hero.id, poseFacing);
    l.fillStyle = '#ff1744';
    l.shadowColor = '#ff1744';
    l.shadowBlur = 8;
    for (const dx of [2, 7]) {
      l.beginPath();
      l.arc(pose.head.x + poseFacing * dx, pose.head.y - 1, 1.6, 0, Math.PI * 2);
      l.fill();
    }
    l.shadowBlur = 0;
  }

  // Onto the screen, with its glow (throbbing on the beat once it's angry)
  const throb = angry ? Math.pow(1 - (((beat % 1) + 1) % 1), 2) : 0;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha *= alpha;
  ctx.shadowColor = hurt ? '#ffffff' : angry ? heatColor(look.color, 0.2 + 0.4 * throb) : look.color;
  ctx.shadowBlur = (angry ? 22 + 18 * throb : 16) * Math.max(1, m.a / 2);
  ctx.drawImage(shadowLayer, 0, 0, w, h, left, top, w, h);
  ctx.restore();
}

/** A rift opening on the floor where the Shadow Fighter is about to step out: a dark oval, ringed in its colour. */
function drawPortal(ctx: CanvasRenderingContext2D, x: number, u: number, look: BossLook, time: number) {
  if (graphicsLevel() > 0) return flatPortal(ctx, x, u, look, time);
  const open = 1 - Math.pow(1 - u, 2);
  const cy = FLOOR_Y - 125;
  const ry = 135 * open;
  const rx = 22 + 34 * open;
  ctx.save();
  // A ring on the floor
  ctx.strokeStyle = colorWithAlpha(look.color, 0.8);
  ctx.shadowColor = look.color;
  ctx.shadowBlur = 16;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, FLOOR_Y + 2, 30 + 50 * open, 9 + 6 * open, 0, 0, Math.PI * 2);
  ctx.stroke();
  // The rift
  const fill = ctx.createRadialGradient(x, cy, 0, x, cy, Math.max(rx, ry));
  fill.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
  fill.addColorStop(0.7, 'rgba(20, 0, 30, 0.85)');
  fill.addColorStop(1, colorWithAlpha(look.color, 0.25));
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3 + 2 * Math.sin(time * 18);
  ctx.strokeStyle = look.color;
  ctx.shadowBlur = 24;
  ctx.stroke();
  // Swirling streaks pulled into it
  ctx.strokeStyle = look.accent;
  ctx.lineWidth = 1.6;
  ctx.shadowBlur = 8;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = time * 5 + (i * Math.PI) / 3;
    const r = 1.25 - 0.25 * ((time * 2 + i / 6) % 1);
    ctx.moveTo(x + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r);
    ctx.lineTo(x + Math.cos(a + 0.35) * rx * (r - 0.2), cy + Math.sin(a + 0.35) * ry * (r - 0.2));
  }
  ctx.stroke();
  ctx.restore();
}

/** A fist gathering in the boss's hand for the beat before it's thrown: sparks pull in and it swells. */
function drawWindup(ctx: CanvasRenderingContext2D, x: number, y: number, charge: number, look: BossLook, time: number) {
  if (graphicsLevel() > 0) return flatWindup(ctx, x, y, charge, look, time, FIST_START_RADIUS);
  const r = FIST_START_RADIUS * Math.pow(charge, 0.7);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = look.accent;
  ctx.shadowColor = look.accent;
  ctx.shadowBlur = 12;
  ctx.lineWidth = 2.4;
  ctx.globalAlpha = 0.35 + 0.65 * charge;
  ctx.beginPath();
  const reach = r + 30 * (1 - charge);
  for (let i = 0; i < 5; i++) {
    const a = time * 4 + (i * Math.PI * 2) / 5;
    ctx.moveTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    ctx.lineTo(x + Math.cos(a) * (reach + 13), y + Math.sin(a) * (reach + 13));
  }
  ctx.stroke();
  // A soft halo, so it reads from across the screen
  const halo = ctx.createRadialGradient(x, y, 0, x, y, 30);
  halo.addColorStop(0, colorWithAlpha(look.accent, 0.55 * charge));
  halo.addColorStop(1, colorWithAlpha(look.color, 0));
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = heatColor(look.color, charge * 0.4);
  ctx.shadowBlur = 8 + 14 * charge;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Rings bursting off a boss as it gets angry. */
function drawRoar(ctx: CanvasRenderingContext2D, x: number, y: number, u: number, look: BossLook) {
  if (graphicsLevel() > 0) return flatRoar(ctx, x, y, u, look);
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = look.color;
  ctx.shadowBlur = 20;
  for (const lag of [0, 0.25]) {
    const k = u - lag;
    if (k <= 0) continue;
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.lineWidth = 6 * (1 - k) + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, 40 + 150 * k, 30 + 110 * k, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBossBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  lift: number,
  facing: 1 | -1,
  punch: number,
  pose: ReturnType<typeof enemyPoseFor>,
  look: BossLook,
  hurt: boolean,
  beat: number,
  angry: boolean
) {
  const main = hurt ? '#ffffff' : look.color;
  const accent = hurt ? '#ffffff' : look.accent;
  // Angry: a hotter glow that throbs on every beat
  const throb = angry ? Math.pow(1 - (((beat % 1) + 1) % 1), 2) : 0;
  ctx.save();
  ctx.translate(x, -lift);
  ctx.translate(0, 68);
  ctx.rotate(facing * 0.16 * punch);
  ctx.scale(BOSS_SCALE * facing, BOSS_SCALE);
  ctx.translate(0, -68);
  ctx.strokeStyle = main;
  ctx.shadowColor = angry && !hurt ? heatColor(look.color, 0.35 + 0.4 * throb) : main;
  ctx.shadowBlur = angry ? 30 + 22 * throb : 22;
  ctx.lineWidth = angry ? 4.2 : 3.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawEnemyArt(ctx, pose, look.band, look.tier, { main, accent }, beat, hurt);

  if (look.crown) {
    ctx.fillStyle = accent;
    ctx.shadowColor = look.accent;
    ctx.shadowBlur = 14;
    // (on the drawn Titan's own head, between its horns, else over the stick figure's round one)
    if (!onEnemyHead(ctx, pose, look.band, look.tier, () => crown({ x: 0, y: 9 }))) crown(pose.head);
  }
  ctx.restore();

  function crown(h: { x: number; y: number }) {
    ctx.beginPath();
    ctx.moveTo(h.x - 9, h.y - 10);
    ctx.lineTo(h.x - 10, h.y - 21);
    ctx.lineTo(h.x - 5, h.y - 15);
    ctx.lineTo(h.x, h.y - 24);
    ctx.lineTo(h.x + 5, h.y - 15);
    ctx.lineTo(h.x + 10, h.y - 21);
    ctx.lineTo(h.x + 9, h.y - 10);
    ctx.closePath();
    ctx.fill();
  }
}

/** How big a boss fist is as it leaves the boss's hand (world units). */
const FIST_START_RADIUS = 7;

/**
 * A fist thrown by the boss: a ball of energy that swells as it flies, from the
 * boss's colour to white-hot, crackling at the end, and is fullest exactly on
 * its beat, like it's about to burst. That swell is the timing cue.
 */
function drawBossFist(ctx: CanvasRenderingContext2D, enemy: Enemy, engine: GameEngine, flash: boolean, grow = 1) {
  const kind = engine.boss?.plan.kind ?? 'leaper';
  const look = BOSS_LOOKS[kind];
  const move = enemy.bossMove ?? 'fist';
  const flight = enemy.flight ?? engine.fistFlight;
  const y = -6 - (enemy.lift ?? 0);
  // 0 when thrown, 1 on the beat
  const u = Math.min(1, Math.max(0, 1 - (enemy.targetTime - engine.songTime) / flight));
  const r = (FIST_START_RADIUS + 10 * Math.pow(u, 1.6)) * grow;
  const outer = flash ? '#ffffff' : heatColor(look.color, Math.max(0, u - 0.35) * 1.2);
  const core = flash ? '#ffffff' : heatColor(look.accent, u * u);
  ctx.save();
  ctx.lineCap = 'round';
  // The Shadow Fighter's fists travel hidden: a faint dark wisp, lighting up for the last beat
  if (kind === 'shadow' && !flash) {
    const shown = shadowFistShown(enemy.targetTime - engine.songTime, engine.beatGrid.bpm);
    if (shown < 1) drawShadowWisp(ctx, enemy, y, r, look, engine.songTime, 1 - shown);
    ctx.globalAlpha *= shown;
    if (shown <= 0) {
      ctx.restore();
      return;
    }
  }
  // A lob shows where it will come down: a target on the far side's strike line
  if (move === 'lob' && !flash) drawLobTarget(ctx, enemy, engine, u, look);
  if (move === 'bolt' && !flash) drawBoltTrail(ctx, enemy, engine, y, look);
  if (graphicsLevel() > 0) {
    const from = fistPath(kind, move, enemy.lane, engine.hitLineOffset, 1 - u + 0.08);
    const back = move === 'bolt' || flash ? null : Math.atan2(-6 - from.lift - y, from.x - enemy.x);
    flatFist(ctx, enemy.x, y, r, u, { outer, core, glow: flash ? '#ffffff' : look.accent, tail: look.color }, back, engine.songTime * 9 + enemy.targetTime * 3);
    ctx.restore();
    return;
  }
  if (move !== 'bolt' && !flash) {
    // The tail streams back along the way it came
    const back = fistPath(kind, move, enemy.lane, engine.hitLineOffset, 1 - u + 0.08);
    let dx = back.x - enemy.x;
    let dy = -6 - back.lift - y;
    const len = Math.hypot(dx, dy) || 1;
    dx = (dx / len) * 34;
    dy = (dy / len) * 34;
    const tail = ctx.createLinearGradient(enemy.x, y, enemy.x + dx, y + dy);
    tail.addColorStop(0, colorWithAlpha(look.accent, 0.7));
    tail.addColorStop(1, colorWithAlpha(look.color, 0));
    ctx.strokeStyle = tail;
    ctx.lineWidth = r * 1.1;
    ctx.beginPath();
    ctx.moveTo(enemy.x, y);
    ctx.lineTo(enemy.x + dx, y + dy);
    ctx.stroke();
  }
  ctx.fillStyle = outer;
  ctx.shadowColor = flash ? '#ffffff' : look.accent;
  ctx.shadowBlur = 10 + 26 * u;
  ctx.beginPath();
  ctx.arc(enemy.x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(enemy.x, y, r * 0.5, 0, Math.PI * 2);
  ctx.fill();
  // Crackling sparks over the last stretch: it's about to go
  if (!flash && u > 0.7) {
    const k = (u - 0.7) / 0.3;
    const spin = engine.songTime * 9 + enemy.targetTime * 3;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * Math.PI) / 3;
      ctx.moveTo(enemy.x + Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.lineTo(enemy.x + Math.cos(a) * r * (1 + 0.7 * k), y + Math.sin(a) * r * (1 + 0.7 * k));
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** A Shadow Fighter fist while it's hidden: a faint, flickering wisp of dark smoke with a thin rim. */
function drawShadowWisp(ctx: CanvasRenderingContext2D, enemy: Enemy, y: number, r: number, look: BossLook, time: number, amount: number) {
  if (graphicsLevel() > 0) return flatWisp(ctx, enemy, y, r, look, time, amount);
  const away = enemy.lane === 'left' ? -1 : 1;
  const flicker = 0.75 + 0.25 * Math.sin(time * 23 + enemy.targetTime * 5);
  ctx.save();
  ctx.globalAlpha *= 0.22 * amount * flicker;
  ctx.fillStyle = 'rgba(12, 0, 22, 0.9)';
  ctx.strokeStyle = look.color;
  ctx.lineWidth = 1.2;
  ctx.shadowColor = look.color;
  ctx.shadowBlur = 6;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(enemy.x + away * k * r * 0.9, y + Math.sin(time * 9 + k) * 2, r * (1 - k * 0.25), 0, Math.PI * 2);
    ctx.fill();
    if (k === 0) ctx.stroke();
  }
  ctx.restore();
}

/** A Volt Runner bolt: a jagged streak of lightning trailing back toward where it came from, flickering. */
function drawBoltTrail(ctx: CanvasRenderingContext2D, enemy: Enemy, engine: GameEngine, y: number, look: BossLook) {
  if (graphicsLevel() > 0) return flatBoltTrail(ctx, enemy, engine.songTime, y, look);
  const away = enemy.lane === 'left' ? -1 : 1;
  const seed = Math.floor(engine.songTime * 30) + enemy.targetTime * 7;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [width, color, blur] of [
    [6, look.color, 18],
    [2, '#ffffff', 6],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.shadowColor = look.color;
    ctx.shadowBlur = blur;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(enemy.x, y);
    for (let k = 1; k <= 5; k++) {
      const jitter = Math.sin(seed * 1.7 + k * 2.3) * 9;
      ctx.lineTo(enemy.x + away * k * 13, y + (k % 2 ? jitter : -jitter * 0.6));
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Where a lobbed fist will land: a spinning target on that side's strike line, tightening as it falls. */
function drawLobTarget(ctx: CanvasRenderingContext2D, enemy: Enemy, engine: GameEngine, u: number, look: BossLook) {
  if (graphicsLevel() > 0) return flatLobTarget(ctx, enemy.lane, engine.hitLineOffset, engine.songTime, u, look);
  const x = (enemy.lane === 'left' ? -1 : 1) * engine.hitLineOffset;
  const y = -6;
  const r = 30 - 12 * u;
  ctx.save();
  ctx.strokeStyle = look.accent;
  ctx.shadowColor = look.color;
  ctx.shadowBlur = 10 + 10 * u;
  ctx.globalAlpha = 0.45 + 0.55 * u;
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -engine.songTime * 40;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // An arrow pointing down at it
  const top = y - r - 10 - 6 * Math.sin(engine.songTime * 10);
  ctx.fillStyle = look.accent;
  ctx.beginPath();
  ctx.moveTo(x - 8, top - 10);
  ctx.lineTo(x + 8, top - 10);
  ctx.lineTo(x, top);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Fists the player hit back: white-hot, a tail streaming behind, curving into the boss. */
function drawReturningFists(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  if (!engine.boss || engine.returningFists.length === 0) return;
  const look = BOSS_LOOKS[engine.boss.plan.kind];
  const now = performance.now();
  ctx.save();
  ctx.lineCap = 'round';
  for (const f of engine.returningFists) {
    const p = engine.returnedFistPosition(f, now);
    const back = engine.returnedFistPosition(f, now - 45);
    const r = 9 + 4 * Math.sin(p.u * Math.PI);
    if (graphicsLevel() > 0) {
      flatReturning(ctx, p.x, p.y, back.x, back.y, r, heatColor(look.accent, 0.6), look);
      continue;
    }
    const tail = ctx.createLinearGradient(p.x, p.y, back.x, back.y);
    tail.addColorStop(0, colorWithAlpha('#ffffff', 0.9));
    tail.addColorStop(1, colorWithAlpha(look.accent, 0));
    ctx.strokeStyle = tail;
    ctx.lineWidth = r * 1.3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(back.x + (back.x - p.x) * 1.5, back.y + (back.y - p.y) * 1.5);
    ctx.stroke();
    ctx.fillStyle = heatColor(look.accent, 0.6);
    ctx.shadowColor = look.accent;
    ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

/** The arcade font for big canvas text (as on the menus), with fallbacks while it loads */
const ARCADE_FONT = 'Anton, Impact, "Arial Narrow", sans-serif';

function drawKoStamp(ctx: CanvasRenderingContext2D, gold: string) {
  drawPicture(ctx, `ko,${document.fonts?.check(`italic 64px ${ARCADE_FONT}`) ?? true}`, { x: -110, y: -84, w: 220, h: 116 }, (g) => writeKo(g, gold));
}

function writeKo(g: CanvasRenderingContext2D, gold: string) {
  g.font = `italic 64px ${ARCADE_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  // The split-colour shadow of the menus' titles, then a hard black drop
  g.fillStyle = '#000000';
  g.fillText('K.O.!', 0, 6);
  g.fillStyle = '#ff1f6d';
  g.fillText('K.O.!', 3, 0);
  g.fillStyle = '#00e5ff';
  g.fillText('K.O.!', -3, 0);
  g.fillStyle = gold;
  g.shadowColor = gold;
  g.shadowBlur = 24;
  g.fillText('K.O.!', 0, 0);
}

/** The K.O. stamp over the fight when the boss falls: slams in big and tilted, like the menus' stamps. */
function drawBossKo(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  const boss = engine.boss;
  if (!boss || !boss.ko) return;
  const age = (performance.now() - boss.koAt) / 1000;
  if (age > 2.4) return;
  const gold = BOSS_LOOKS.leaper.accent;
  // From 2.2x down past 1 and back (as .arc-stamp), then a slow drift bigger
  const t = Math.min(1, age / 0.3);
  const slam = t < 0.6 ? 2.2 - (2.2 - 0.92) * (t / 0.6) : 0.92 + 0.08 * ((t - 0.6) / 0.4);
  ctx.save();
  ctx.translate(0, -120);
  ctx.rotate((-6 * Math.PI) / 180);
  ctx.scale(slam + age * 0.03, slam + age * 0.03);
  ctx.globalAlpha = Math.min(1, age / 0.1, (2.4 - age) / 0.4);
  if (graphicsLevel() > 0) drawKoStamp(ctx, gold);
  else writeKo(ctx, gold);
  ctx.restore();
}

/**
 * How much health each boss bar showed a moment ago: the bar keeps a pale
 * chunk where the last hit landed, which drains away after a beat (as in
 * fighting games). Keyed by boss and bar.
 */
const bossTrails = new Map<string, { value: number; holdUntil: number; at: number }>();

function trailFor(key: string, share: number, now: number): number {
  const st = bossTrails.get(key);
  if (!st || share > st.value + 1e-6) {
    bossTrails.set(key, { value: share, holdUntil: now, at: now });
    return share;
  }
  if (share < st.value - 1e-6 && st.holdUntil <= st.at) st.holdUntil = now + 380;
  const dt = (now - st.at) / 1000;
  st.at = now;
  if (now >= st.holdUntil) {
    st.value = Math.max(share, st.value - dt * 0.9);
    if (st.value <= share + 1e-6) st.holdUntil = 0;
  }
  return st.value;
}

/** A slanted (parallelogram) path, like the menus' buttons */
function slantPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
}

/** Where the boss's name starts on a phone on its side (px): just under the HUD's one line of buttons */
const BOSS_BAR_TOP = 56;

/**
 * The boss's name and health along the bottom of the screen (clear of the HUD
 * at the top), fighting-game style: a slanted bar in the boss's colour with a
 * notch for every fist it has (each fist does the same damage), a pale chunk
 * that drains after each hit, and a BOSS tag by its name. The twins get a bar
 * each. Sized in the arcade unit, like the HUD.
 */
function drawBossBar(ctx: CanvasRenderingContext2D, engine: GameEngine, width: number, height: number) {
  const boss = engine.boss;
  if (!boss || boss.ko || !engine.track) return;
  if (!bossFigures(boss.plan, engine.songTime, engine.fistFlight)[0].visible) return;
  const look = BOSS_LOOKS[boss.plan.kind];

  const u = Math.min(height / 100, width * 0.005625);
  const now = performance.now();
  // On a phone on its side it goes at the top, in the free middle under the line of buttons: at the bottom the
  // fighters' feet are in the way there. Everywhere else it sits along the bottom.
  const short = isShortFight(width, height);
  const w = Math.min(84 * u, width * (short ? 0.28 : 0.46));
  const left = (width - w) / 2;
  const barH = Math.max(10, 3.2 * u);
  const y = short ? BOSS_BAR_TOP + Math.max(14, 4.2 * u) + Math.max(5, 1.6 * u) : height - Math.max(12, 3.6 * u) - barH;
  const cut = barH * 0.8;
  // (on a slow device each look of the bar is a picture of its own: no white blink for every blow)
  const recentlyHurt = now - boss.hurtAt < 90 && graphicsLevel() === 0;

  const bar = (x: number, barW: number, share: number, hurt: boolean, hp: number, key: string) => {
    const shown = Math.max(0, Math.min(1, share));
    // (a slow device has a picture of the bar for each blow: nothing drains in between)
    const trail = graphicsLevel() > 0 ? shown : trailFor(`${boss.plan.kind}:${key}`, shown, now);
    // The frame: a black slab a little bigger than the bar, with the boss's accent edge
    const pad = Math.max(2, 0.5 * u);
    ctx.fillStyle = 'rgba(5, 5, 12, 0.9)';
    slantPath(ctx, x - pad, y - pad, barW + pad * 2, barH + pad * 2, cut + pad);
    ctx.fill();
    ctx.save();
    slantPath(ctx, x, y, barW, barH, cut);
    ctx.clip();
    ctx.fillStyle = '#1b1b29';
    ctx.fillRect(x, y, barW, barH);
    // The pale chunk the last hit took, draining
    // (each share is a slanted slab, so its end runs parallel to the bar's ends and notches)
    const slab = (f: number) => slantPath(ctx, x, y, cut + (barW - cut) * f, barH, cut);
    if (trail > shown) {
      ctx.fillStyle = 'rgba(255, 241, 168, 0.85)';
      slab(trail);
      ctx.fill();
    }
    // What's left: the boss's colour, lighter along the top
    const g = ctx.createLinearGradient(0, y, 0, y + barH);
    g.addColorStop(0, hurt ? '#ffffff' : colorWithAlpha(look.accent, 1));
    g.addColorStop(0.45, hurt ? '#ffffff' : look.color);
    g.addColorStop(1, hurt ? '#ffffff' : colorWithAlpha(look.color, 0.75));
    ctx.fillStyle = g;
    ctx.shadowColor = look.color;
    ctx.shadowBlur = 12;
    if (shown > 0) {
      slab(shown);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // A notch for each fist (only when there are few enough to read)
    if (hp > 1 && hp <= 40) {
      ctx.fillStyle = 'rgba(5, 5, 12, 0.55)';
      const notch = Math.max(1, 0.25 * u);
      for (let i = 1; i < hp; i++) {
        const nx = x + ((barW - cut) * i) / hp;
        ctx.save();
        ctx.translate(nx, y);
        ctx.transform(1, 0, -cut / barH, 1, 0, 0);
        ctx.fillRect(-notch / 2 + cut, 0, notch, barH);
        ctx.restore();
      }
    }
    ctx.restore();
    ctx.strokeStyle = colorWithAlpha(look.accent, 0.9);
    ctx.lineWidth = Math.max(1, 0.25 * u);
    slantPath(ctx, x - pad, y - pad, barW + pad * 2, barH + pad * 2, cut + pad);
    ctx.stroke();
  };

  ctx.save();
  // The name: a yellow BOSS tag, then the name in the arcade font
  const nameSize = Math.max(14, 4.2 * u);
  const baseY = y - Math.max(5, 1.6 * u);
  const tagSize = Math.max(11, 1.9 * u);
  ctx.font = `900 ${tagSize}px "Outfit", sans-serif`;
  const angry = !!boss.ragedAt;
  const tagText = angry ? 'RAGE' : 'BOSS';
  const spacing = tagSize * 0.18;
  let tagW = 0;
  for (const ch of tagText) tagW += ctx.measureText(ch).width + spacing;
  const tagPadX = tagSize * 0.7;
  const tagH = tagSize * 1.6;
  const tagX = left + cut;
  const tagY = baseY - nameSize * 0.42 - tagH / 2;
  // Angry: the tag turns red and throbs on the beat
  const throb = angry ? Math.pow(1 - (((beatPosition(engine.songTime, engine.beatGrid) % 1) + 1) % 1), 2) : 0;
  ctx.fillStyle = angry ? heatColor('#ff1744', 0.25 * throb) : '#ffe600';
  slantPath(ctx, tagX, tagY, tagW + tagPadX * 2, tagH, tagH * 0.35);
  ctx.fill();
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'middle';
  let cx = tagX + tagPadX;
  for (const ch of tagText) {
    ctx.fillText(ch, cx, tagY + tagH / 2 + tagSize * 0.05);
    cx += ctx.measureText(ch).width + spacing;
  }
  ctx.textBaseline = 'alphabetic';
  ctx.font = `italic ${nameSize}px ${ARCADE_FONT}`;
  ctx.textAlign = 'left';
  const nameX = tagX + tagW + tagPadX * 2 + Math.max(6, 1.4 * u);
  ctx.fillStyle = '#000000';
  ctx.fillText(bossName(boss.plan.kind).toUpperCase(), nameX, baseY + Math.max(2, 0.5 * u));
  ctx.fillStyle = look.accent;
  ctx.shadowColor = look.accent;
  ctx.shadowBlur = 10;
  ctx.fillText(bossName(boss.plan.kind).toUpperCase(), nameX, baseY);
  ctx.shadowBlur = 0;

  if (boss.plan.kind === 'twins') {
    const gap = Math.max(10, 2.4 * u);
    const half = (w - gap) / 2;
    for (const side of ['left', 'right'] as const) {
      const full = boss.plan.sideHp[side];
      bar(side === 'left' ? left : left + half + gap, half, full > 0 ? boss.shownSideHp[side] / full : 0, recentlyHurt && boss.hurtSide === side, full, side);
    }
  } else {
    bar(left, w, boss.shownHp / boss.plan.maxHp, recentlyHurt, boss.plan.maxHp, 'all');
  }
  ctx.restore();
}

/** The undefeated enemy in `lane` whose beat comes first (still hittable or upcoming). */
function nextEnemyInLane(engine: GameEngine, lane: 'left' | 'right'): Enemy | null {
  let next: Enemy | null = null;
  for (const e of engine.enemies) {
    if (e.defeated || e.lane !== lane) continue;
    if (e.targetTime - engine.songTime < -HIT_WINDOWS.OK) continue;
    if (!next || e.targetTime < next.targetTime) next = e;
  }
  return next;
}

function drawEnemyFigure(ctx: CanvasRenderingContext2D, enemy: Enemy, engine: GameEngine, opts: EnemyDrawOptions) {
  {
    const posX = enemy.x;
    const dir = enemy.lane === 'left' ? 1 : -1;
    const phase = enemy.animPhase;

    const { band, tier } = resolveBandTier(enemy);
    const style = getEnemyStyle(band, tier);
    const mainColor = opts.flash ? '#ffffff' : enemy.color || style.color;
    const accent = opts.flash ? '#ffffff' : style.accent;
    const scale = style.scale * (opts.grow ?? 1);

    // Wind-up: enemies lean in over the last moments before their beat.
    const timeLeft = enemy.targetTime - engine.songTime;
    const lean = opts.flash ? 0 : dir * 0.14 * smoothstep(0.32, 0, timeLeft);

    ctx.save();
    ctx.translate(posX, 0);

    // Anchor scaling (and the wind-up lean) at the feet so they stay on the floor (y = 68).
    // The art is drawn facing right; scaling x by `dir` mirrors it for left-facing enemies.
    ctx.translate(0, 68);
    ctx.rotate(lean);
    ctx.scale(scale * dir, scale);
    ctx.translate(0, -68);
    if (band === 'high' && tier === 2) ctx.translate(0, -5); // wraiths hover

    ctx.strokeStyle = mainColor;
    ctx.shadowColor = mainColor;
    ctx.shadowBlur = band === 'high' && tier === 3 ? 24 : 16;
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (graphicsLevel() > 0 && !opts.flash && drawEnemyStep(ctx, engine.enemyMotion, phase, band, tier, { main: mainColor, accent })) {
      ctx.restore();
      return;
    }
    const pose = enemyPoseFor(engine.enemyMotion, phase, band, tier, getActiveAnimations());
    drawEnemyArt(ctx, pose, band, tier, { main: mainColor, accent }, phase, !!opts.flash);

    ctx.restore();
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  const pose = engine.currentPose;
  const combo = engine.scoreState.combo;
  // Glow, colour, lightning and the top-level form all come from the combo tier (see fighterTier.ts).
  const tier = fighterTier(combo);

  const facing = engine.bodyFacing === 'left' ? -1 : 1;
  ctx.save();
  ctx.translate(engine.playerOffsetX, 0);

  // Cyber ghost afterimage while attacking (Cyber Ninja tier and up)
  // (not on a slow device: 13 lines that change in every move)
  if (tier.ghost && engine.isAttacking && graphicsLevel() === 0) {
    ctx.save();
    applyHeroBuild(ctx, engine.hero.id, facing, true, tier.ascended);
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = tier.color;
    ctx.shadowColor = tier.color;
    ctx.shadowBlur = 18;
    ctx.lineWidth = 2.2;
    const ghostPose = engine.lastAttackPose;
    const ghostDir = engine.attackDirection === 'left' ? 12 : -12;

    const drawGhostBone = (p1: Point2D, p2: Point2D) => {
      ctx.beginPath();
      ctx.moveTo(p1.x + ghostDir, p1.y);
      ctx.lineTo(p2.x + ghostDir, p2.y);
      ctx.stroke();
    };

    drawGhostBone(ghostPose.chest, ghostPose.pelvis);
    drawGhostBone(ghostPose.chest, ghostPose.leftShoulder);
    drawGhostBone(ghostPose.leftShoulder, ghostPose.leftElbow);
    drawGhostBone(ghostPose.leftElbow, ghostPose.leftHand);
    drawGhostBone(ghostPose.chest, ghostPose.rightShoulder);
    drawGhostBone(ghostPose.rightShoulder, ghostPose.rightElbow);
    drawGhostBone(ghostPose.rightElbow, ghostPose.rightHand);
    drawGhostBone(ghostPose.pelvis, ghostPose.leftHip);
    drawGhostBone(ghostPose.leftHip, ghostPose.leftKnee);
    drawGhostBone(ghostPose.leftKnee, ghostPose.leftFoot);
    drawGhostBone(ghostPose.pelvis, ghostPose.rightHip);
    drawGhostBone(ghostPose.rightHip, ghostPose.rightKnee);
    drawGhostBone(ghostPose.rightKnee, ghostPose.rightFoot);
    ctx.restore();
  }

  // The fighter himself (shared with the results-screen progress bar)
  drawFighter(ctx, pose, {
    tier,
    combo,
    facing,
    time: performance.now() / 1000,
    corePulse: audioEngine.bassMeter,
    hero: engine.hero.id,
    inGame: true,
  });

  // Blade slash, in front of the body: a glowing crescent with a white-hot edge
  if (pose.bladeSlash && engine.strikeActive) {
    ctx.save();
    applyHeroBuild(ctx, engine.hero.id, facing, true, tier.ascended);
    if (graphicsLevel() > 0) flatSlash(ctx, pose.bladeSlash);
    else drawSlashCrescent(ctx, pose.bladeSlash);
    drawShotFlash(ctx, pose, facing, engine.hero.id);
    if (engine.hero.id === 'theOne') drawImpactRipple(ctx, pose);
    if (engine.hero.id === 'scarecrow') {
      drawFlyingArmOverHit(ctx, pose, tier, facing);
      drawStrawBurst(ctx, pose);
    }
    ctx.restore();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  ctx.save();

  for (const p of engine.particles) {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.strokeStyle = p.color;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;

    if (p.sparkType === 'ring') {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size, p.size * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.sparkType === 'flash') {
      // Impact flash: bright core fading out into a soft halo
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 255, 255, 0.45)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.sparkType === 'ember') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.sparkType === 'line') {
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  ctx.restore();
}

const widthsKnown = new Map<string, number>();

/** How wide a text is. The same few words come again and again, and measuring them is slow on a cheap phone. */
function textWidth(ctx: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}|${text}|${document.fonts?.check(font) ?? true}`;
  let w = widthsKnown.get(key);
  if (w === undefined) {
    if (widthsKnown.size > 500) widthsKnown.clear();
    ctx.font = font;
    w = ctx.measureText(text).width;
    widthsKnown.set(key, w);
  }
  return w;
}

/**
 * The hit lists up the sides (see hitLog): left-lane hits on the left,
 * right-lane hits on the right. The newest line comes in at the bottom with
 * a little pop, pushing the older ones up; older lines dim, and each fades
 * out after a few seconds so the sky clears when the fight goes quiet.
 */
function drawHitLists(ctx: CanvasRenderingContext2D, log: HitLogEntry[], width: number, height: number, horizon: number, lowest: number, scale: number, hud: HudBox | null) {
  const area = hitLogArea(width, height, horizon, lowest, scale, hud);
  const now = performance.now();
  // (its pictures are in CSS pixels, not in the fight's units)
  const flat = graphicsLevel() > 0;
  if (flat) setPictureDensity(pixelRatio());
  // Never smaller than this, even on a phone
  const big = Math.max(11, Math.round(area.lineH * 0.74));
  const small = Math.max(11, Math.round(area.lineH * 0.52));
  const gap = Math.round(area.lineH * 0.3);
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  for (const lane of ['left', 'right'] as const) {
    const lines = log.filter((e) => e.lane === lane).slice(-area.rows);
    if (lines.length === 0) continue;
    // Slide the older lines up by one as the newest comes in
    const newestAge = (now - lines[lines.length - 1].at) / 1000;
    const slide = 1 - smoothstep(0, 0.12, newestAge);
    for (let i = lines.length - 1; i >= 0; i--) {
      const e = lines[i];
      const slot = lines.length - 1 - i;
      const age = (now - e.at) / 1000;
      // The newest fades in at the bottom; the rest slide up from the line below
      const y = area.bottom - (slot === 0 ? 0 : slot - slide) * area.lineH;
      const fade = Math.min(1, (HIT_LOG_SECONDS - age) / HIT_LOG_FADE_SECONDS);
      const alpha = Math.max(0, fade) * (slot === 0 ? 1 - slide * 0.8 : 1 - (slot / area.rows) * 0.65);
      if (alpha <= 0.01) continue;
      const color = JUDGEMENT_COLORS[e.text];
      // The pieces of the line: judgement, early/late, move
      const parts: { text: string; font: string; fill: string; glow: boolean }[] = [
        { text: e.text, font: `900 ${big}px "Outfit", sans-serif`, fill: color, glow: true },
      ];
      if (e.detail) parts.push({ text: e.detail, font: `800 ${small}px "JetBrains Mono", monospace`, fill: e.detail === 'EARLY' ? '#7dd3fc' : '#fda4af', glow: false });
      if (e.move) parts.push({ text: e.move.toUpperCase(), font: `800 ${small + 1}px "Outfit", sans-serif`, fill: '#e2e8f0', glow: false });
      const widths = parts.map((p) => textWidth(ctx, p.font, p.text));
      const total = widths.reduce((a, w) => a + w, 0) + gap * (parts.length - 1);
      const squeeze = Math.min(1, area.maxWidth / total);
      const writeLine = (g: CanvasRenderingContext2D, strength: number) => {
        let x = 0;
        parts.forEach((p, k) => {
          g.font = p.font;
          g.fillStyle = p.fill;
          g.shadowColor = p.fill;
          g.shadowBlur = p.glow ? 14 : 0;
          g.globalAlpha = strength;
          g.fillText(p.text, x, 0);
          if (p.glow) {
            // A white-hot core on the judgement word, like the old pop-up
            g.shadowBlur = 0;
            g.globalAlpha = strength * 0.55;
            g.fillStyle = '#ffffff';
            g.fillText(p.text, x, 0);
          }
          x += widths[k] + gap;
        });
      };
      const pop = slot === 0 ? 1 + 0.18 * (1 - smoothstep(0, 0.15, age)) : 1;
      const left = lane === 'left' ? area.leftX : area.rightX - total * squeeze * pop;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(left, y);
      ctx.scale(squeeze * pop, pop);
      if (flat) {
        // (made again once its letters have loaded)
        const box = { x: -16, y: -big - 8, w: total + 32, h: big + 24 };
        const letters = parts.every((p) => document.fonts?.check(p.font) ?? true);
        drawPicture(ctx, `line,${big},${letters},${parts.map((p) => p.text + p.fill).join()}`, box, (g) => writeLine(g, 1));
      } else writeLine(ctx, alpha);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** The crowd pops after a slam: a brief white glow round the edges of the screen. */
function drawCrowdPop(ctx: CanvasRenderingContext2D, width: number, height: number, amount: number) {
  if (graphicsLevel() > 0) {
    ctx.save();
    ctx.globalAlpha = amount;
    ctx.scale(width / 200, height / 100);
    drawPicture(ctx, 'crowd', { x: 0, y: 0, w: 200, h: 100 }, (g) => {
      const fade = g.createRadialGradient(100, 50, 40, 100, 50, 150);
      fade.addColorStop(0, 'rgba(255, 255, 255, 0)');
      fade.addColorStop(1, 'rgba(255, 255, 255, 0.4)');
      g.fillStyle = fade;
      g.fillRect(0, 0, 200, 100);
    });
    ctx.restore();
    return;
  }
  const g = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.4,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.75
  );
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(1, `rgba(255, 255, 255, ${(0.4 * amount).toFixed(3)})`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawScanlines(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  for (let y = 0; y < height; y += 4) {
    ctx.fillRect(0, y, width, 1.5);
  }

  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.45,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.82
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(6, 7, 19, 0.7)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}
