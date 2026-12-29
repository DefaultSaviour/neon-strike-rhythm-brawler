import type { GameEngine } from '../game/gameEngine';
import { getOrientedPose } from '../game/animations';
import { BOSS_LOOKS } from '../game/boss';
import { comboDuration, comboFrame } from '../game/combo';
import { getActiveAnimations } from '../game/animationLibrary';
import { enemyPeriod, enemyPoseFor } from '../game/customAnimation';
import { type DebrisPiece, LIMP_TIME, looseColours, shatterEnemy } from '../game/debrisPhysics';
import { ENEMY_STYLES, enemyArtName, enemySetColours, enemySetInUse, FALLS_WHOLE } from '../game/enemyStyles';
import { FIGHTER_TIERS, fighterTier } from '../game/fighterTier';
import { SHIELD_COLOR } from '../game/toughEnemies';
import type { EnemyTier, FrequencyBand } from '../types/game';
import { enemyStepCount, forgetEnemySteps, prepareEnemyStep } from './enemyFrames';
import { drawFighter } from './fighterArt';
import { flatBossTasks } from './flatBoss';
import { flatFist, flatFloorShadow, flatParticles, flatShard, flatSlash, flatStrikeZone, flatTimingRing, RING_STEPS } from './flatScene';
import { colourTasks, heroPicturesAllIn, showPiecesOnce, SILHOUETTE } from './heroSprites';
import { setPictureDensity, tidyPictures } from './pictures';

/**
 * A slow device makes all the pictures of a song (see pictures.ts) before it starts: some in each frame behind the menus,
 * and what is left while the song waits (NeonCanvas shows how far it is). Never in the song: made there, each in the frame
 * that first shows it, they brought a cheap phone down to 8 frames a second.
 */

/** One small piece of work. False: not now, something it needs is still loading. */
export type Task = () => boolean | void;

export function sceneTasks(engine: GameEngine, pixels: number, drawWreckage: (ctx: CanvasRenderingContext2D, pieces: DebrisPiece[]) => void): Task[] {
  // (big enough for the graphics chip, which then has each picture too, before the song first shows it)
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return [];
  const tasks: Task[] = [];
  /** Something drawn as sharp as in the fight (it is never seen: only its pictures are kept) */
  const add = (draw: () => boolean | void) =>
    tasks.push(() => {
      ctx.setTransform(pixels, 0, 0, pixels, 128, 128);
      setPictureDensity(pixels);
      return draw();
    });
  const { hero, enemyMotion } = engine;
  const set = enemySetInUse();

  tasks.push(...colourTasks([...enemySetColours(set).flatMap((e) => [e, { ...e, color: SILHOUETTE }]), ...[...FIGHTER_TIERS.map((t) => t.color), BOSS_LOOKS.shadow.color].map((color) => ({ who: hero.id as string, color }))]));
  const colors = ['#ffffff', '#ff2a5f', '#00f3ff', SHIELD_COLOR];
  for (const band of ['sub', 'bass', 'high'] as FrequencyBand[]) for (const tier of [1, 2, 3] as EnemyTier[]) {
    const { color, accent } = ENEMY_STYLES[band][tier];
    colors.push(color, accent);
    for (let i = 0; i < enemyStepCount(enemyMotion, band, tier); i++) add(() => prepareEnemyStep(ctx, enemyMotion, i, band, tier, { main: color, accent }));
    add(() => flatFloorShadow(ctx, 0, color, 30));
    // (its pieces, as they fly off, and white, as it is hit)
    const art = enemyArtName(band, tier);
    if (art) for (const c of [color, SILHOUETTE]) add(() => {
      ctx.scale(ENEMY_STYLES[band][tier].scale, ENEMY_STYLES[band][tier].scale);
      showPiecesOnce(ctx, art, c);
    });
  }
  // What is left of a struck enemy, a few moments of it: a body that falls over whole bends in every joint on the way
  const library = getActiveAnimations();
  for (const band of ['sub', 'bass', 'high'] as FrequencyBand[]) for (const tier of [1, 2, 3] as EnemyTier[]) {
    const art = enemyArtName(band, tier);
    if (!art) continue;
    colors.push(...looseColours(art));
    const { color, accent, scale, limbScale } = ENEMY_STYLES[band][tier];
    const steps = enemyStepCount(enemyMotion, band, tier);
    const falls = FALLS_WHOLE.has(art);
    const moments = falls ? [0.07, 0.09, 0.12, 0.15, 0.18, 0.22, 0.26, 0.29, LIMP_TIME] : [0.1];
    for (let i = 0; i < steps; i += falls ? 4 : steps) for (const life of moments) add(() => {
      if (!heroPicturesAllIn(art)) return false;
      const pose = enemyPoseFor(enemyMotion, (i / steps) * enemyPeriod(enemyMotion, band, tier, library), band, tier, library);
      const pieces = shatterEnemy({ x: 0, pose, facing: 1, scale, color, accent, limbScale, art, hasBlade: band !== 'sub', power: 1.35, extraShards: 0 }, () => 0);
      // (not the shards and sparks: they have their own, below)
      drawWreckage(ctx, pieces.filter((p) => p.role !== 'shard' && (i + life === moments[0] || p.body)).map((p) => ({ ...p, life, heat: 0.04 })));
    });
  }
  for (const lane of ['left', 'right'] as const) {
    for (const hot of [false, true]) add(() => flatStrikeZone(ctx, lane, 0, hot));
    for (let i = 0; i <= RING_STEPS; i++) {
      add(() => flatTimingRing(ctx, lane, 0, 0, i / RING_STEPS, false));
      if (i < 6) add(() => flatTimingRing(ctx, lane, 0, 0, i / RING_STEPS, true));
    }
  }
  for (const { color, accent } of Object.values(BOSS_LOOKS)) colors.push(color, accent);
  for (const color of new Set(colors)) {
    for (const halfLength of [4, 6, 9]) add(() => flatShard(ctx, { color, halfLength }));
    for (const sparkType of ['line', 'dot', 'flash'] as const) add(() => flatParticles(ctx, [{ sparkType, color, x: 0, y: 0, vx: 9, vy: 9, size: 3, alpha: 1 }]));
    // (a wave has a picture for each of three sizes)
    for (const size of [20, 80, 150]) add(() => flatParticles(ctx, [{ sparkType: 'ring', color, x: 0, y: 0, vx: 0, vy: 0, size, alpha: 1 }]));
  }
  for (const look of Object.values(BOSS_LOOKS)) {
    for (const task of flatBossTasks(ctx, look, engine.hitLineOffset)) add(task);
    const { color, accent } = look;
    // (as it comes, and its last crackle)
    for (const u of [0, 1, 2, 3, 4, 5, 6, 7, 8, 8.5, 9, 9.3, 10, 11, 12]) add(() => flatFist(ctx, 0, 0, 12, u / 12, { outer: color, core: accent, glow: accent, tail: color }, 0, 0));
    add(() => flatFloorShadow(ctx, 0, color, 70));
  }
  add(() => flatFist(ctx, 0, 0, 12, 1, { outer: '#ffffff', core: '#ffffff', glow: '#ffffff', tail: '#ffffff' }, null, 0));
  // The ring under his feet, which grows with every hit
  for (let combo = 6; combo < 46; combo++) add(() => {
    if (!heroPicturesAllIn(hero.id)) return false;
    drawFighter(ctx, hero.idlePose, { tier: fighterTier(combo), combo, facing: 1, time: 0, corePulse: 1, hero: hero.id, inGame: true });
  });
  // The fighter, on the way through each of his moves
  for (const move of hero.moves) {
    if (!move.sequence) continue;
    const { sequence } = move;
    const least = FIGHTER_TIERS[move.tier - 1].minCombo;
    for (const lane of ['right', 'left'] as const) for (let t = 0; t < comboDuration(sequence); t += 0.1) add(() => {
      if (!heroPicturesAllIn(hero.id)) return false;
      const turn = (p: Parameters<typeof getOrientedPose>[0]) => getOrientedPose(p, lane);
      const rest = turn(move.restPose ?? hero.idlePose);
      const { pose } = comboFrame(t, rest, sequence, rest, 0, turn);
      drawFighter(ctx, pose, { tier: fighterTier(least), combo: least + Math.round(t * 20), facing: lane === 'left' ? -1 : 1, time: t, corePulse: 1, hero: hero.id, inGame: true });
      if (pose.bladeSlash) flatSlash(ctx, pose.bladeSlash);
    });
  }
  return tasks;
}

/** Works through the tasks, a few milliseconds at a time */
export function scenePreparer(drawWreckage: Parameters<typeof sceneTasks>[2]) {
  let key = '';
  let enemies = '';
  let tasks: Task[] = [];
  let done = 0;
  return {
    /** Call it in each frame that can spare `ms`. It goes on where it stopped. */
    work(engine: GameEngine, pixels: number, ms: number) {
      const now = [engine.hero.id, engine.enemyMotion, enemySetInUse(), pixels.toFixed(3)].join();
      if (now !== key) {
        key = now;
        const those = [engine.enemyMotion, enemySetInUse(), pixels.toFixed(3)].join();
        if (those !== enemies) forgetEnemySteps();
        enemies = those;
        tidyPictures();
        tasks = sceneTasks(engine, pixels, drawWreckage);
        done = 0;
      }
      const from = performance.now();
      while (done < tasks.length && performance.now() - from < ms) {
        if (tasks[done]() === false) return;
        done++;
      }
    },
    /** More to do, for this song only */
    add(more: Task[]) {
      tasks = [...tasks.slice(done), ...more];
      done = 0;
    },
    /** How much is done, 0 to 1 */
    share: () => (tasks.length ? done / tasks.length : 0),
  };
}
