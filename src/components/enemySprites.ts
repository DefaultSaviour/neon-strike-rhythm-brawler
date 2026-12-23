import type { EnemyTier, FrequencyBand, SkeletonPose } from '../types/game';
import { FLOOR, type EnemyPose } from '../game/enemyMotion';
import { enemyArtName } from '../game/enemyStyles';
import { drawHeroPieceAt, drawHeroSpriteBody, heroPieceReady, heroDrawnArm, heroDrawnArmFrom, heroDrawnLeg, heroHeadMiddle, heroSpritesReady, heroStanding, heroTorsoPoint, SILHOUETTE } from './heroSprites';
import { HERO_PARTS } from '../game/heroParts';

/**
 * Enemies drawn from Gemini's art: cut into pieces and hung on the pose exactly like the fighters (heroSprites.ts;
 * their pieces are in heroParts.ts too). An enemy with no pictures, or whose pictures have not loaded, is drawn the
 * old way by enemyArt.ts.
 *
 * Their "top form" pieces are used for something else than the fighters': they are the head and chest seen from the
 * front, for the stances that face you.
 */

type Ctx = CanvasRenderingContext2D;

/** An enemy's pose under the fighters' joint names: its front side is the near one. */
export function enemySkeleton(p: EnemyPose): SkeletonPose {
  return {
    head: p.head,
    chest: p.chest,
    pelvis: p.pelvis,
    leftShoulder: p.frontShoulder,
    leftElbow: p.frontElbow,
    leftHand: p.frontHand,
    rightShoulder: p.backShoulder,
    rightElbow: p.backElbow,
    rightHand: p.backHand,
    leftHip: p.pelvis,
    leftKnee: p.frontKnee,
    leftFoot: p.frontFoot,
    rightHip: p.pelvis,
    rightKnee: p.backKnee,
    rightFoot: p.backFoot,
  };
}

/**
 * The pose with each arm moved over to the shoulder Gemini drew. The skeleton's own shoulders are close to its spine:
 * on a body this broad, arms that still aimed at the skeleton's elbows and hands turned inward, across the face.
 */
function fromShoulders(art: string, pose: SkeletonPose, front: boolean): SkeletonPose {
  const name = front && HERO_PARTS[art].topTorso ? 'topTorso' : 'torso';
  const torso = HERO_PARTS[art][name]!;
  const near = torso.nearShoulder ? heroTorsoPoint(art, pose, torso.nearShoulder, 1, name) : pose.leftShoulder;
  const far = torso.farShoulder ? heroTorsoPoint(art, pose, torso.farShoulder, 1, name) : pose.rightShoulder;
  const over = (p: { x: number; y: number }, from: { x: number; y: number }, to: { x: number; y: number }) => ({ x: p.x + to.x - from.x, y: p.y + to.y - from.y });
  return {
    ...pose,
    leftShoulder: near,
    leftElbow: over(pose.leftElbow, pose.leftShoulder, near),
    leftHand: over(pose.leftHand, pose.leftShoulder, near),
    rightShoulder: far,
    rightElbow: over(pose.rightElbow, pose.rightShoulder, far),
    rightHand: over(pose.rightHand, pose.rightShoulder, far),
  };
}

/** How far above the floor the middle of a fist it stands on is, in a handstand */
const FIST = 6;

/**
 * An upside-down enemy stands on its hands: its pose (here the right way up, so the floor is above it) moved until its
 * higher fist, as drawn, is on the floor.
 */
function onHands(art: string, pose: SkeletonPose): SkeletonPose {
  const tops = (['near', 'far'] as const).map((side) => {
    const a = heroDrawnArm(art, pose, 1, side)!;
    return a.elbow.y + ((a.hand.y - a.elbow.y) / (Math.hypot(a.hand.x - a.elbow.x, a.hand.y - a.elbow.y) || 1)) * a.fore;
  });
  const down = -FLOOR + FIST - Math.min(...tops);
  return Object.fromEntries(Object.entries(pose).map(([joint, p]) => [joint, { x: p.x, y: p.y + down }])) as unknown as SkeletonPose;
}

/** How far an enemy's pieces can reach from the middle of its pose, in its own units */
const REACH = 120;
let layer: HTMLCanvasElement | null = null;

/**
 * A dimmed enemy (the queue behind the next one) is drawn solid on a layer of its own, then laid over the scene
 * see-through. Drawn see-through piece by piece, its arm showed through its chest.
 */
function seeThrough(ctx: Ctx, draw: (g: Ctx) => void, glow?: { blur: number; color: string }) {
  const m = ctx.getTransform();
  const at = [
    [-REACH, -REACH],
    [REACH, -REACH],
    [-REACH, REACH],
    [REACH, REACH],
  ].map(([x, y]) => m.transformPoint({ x, y }));
  const x0 = Math.max(0, Math.floor(Math.min(...at.map((p) => p.x))));
  const y0 = Math.max(0, Math.floor(Math.min(...at.map((p) => p.y))));
  const w = Math.min(ctx.canvas.width, Math.ceil(Math.max(...at.map((p) => p.x)))) - x0;
  const h = Math.min(ctx.canvas.height, Math.ceil(Math.max(...at.map((p) => p.y)))) - y0;
  if (w <= 0 || h <= 0) return;
  layer ??= document.createElement('canvas');
  // (only ever grown: setting a canvas's size is slow)
  if (layer.width < w) layer.width = w;
  if (layer.height < h) layer.height = h;
  const g = layer.getContext('2d');
  if (!g) return draw(ctx);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, w, h);
  g.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0);
  draw(g);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (glow) {
    ctx.shadowBlur = glow.blur;
    ctx.shadowColor = glow.color;
  }
  ctx.drawImage(layer, 0, 0, w, h, x0, y0, w, h);
}

/** The pose as this enemy is drawn: arms from its own shoulders, feet (or hands) on the floor */
function drawnPose(art: string, pose: EnemyPose, inverted: boolean): SkeletonPose {
  const skeleton = fromShoulders(art, enemySkeleton(pose), pose.facingCamera);
  return inverted ? onHands(art, skeleton) : heroStanding(art, skeleton);
}

/**
 * Every joint you can drag in the Pose Studio, where it is on the drawn enemy. `pose` is the right way up; `inverted`: a
 * handstand, drawn the right way up and then turned over. Undefined without pictures, or until they load.
 */
export function enemyJoints(pose: EnemyPose, band: FrequencyBand, tier: EnemyTier, inverted: boolean) {
  const art = enemyArtName(band, tier);
  if (!art || !heroSpritesReady(art)) return undefined;
  const p = drawnPose(art, pose, inverted);
  const near = { ...heroDrawnArmFrom(art, p.leftShoulder, p.leftElbow, p.leftHand), ...heroDrawnLeg(art, p, 'near', false, pose.facingCamera) };
  const far = { ...heroDrawnArmFrom(art, p.rightShoulder, p.rightElbow, p.rightHand), ...heroDrawnLeg(art, p, 'far', false, pose.facingCamera) };
  return {
    head: heroHeadMiddle(art, p, 1),
    chest: p.chest,
    pelvis: p.pelvis,
    frontElbow: near.elbow,
    frontHand: near.hand,
    backElbow: far.elbow,
    backHand: far.hand,
    frontKnee: near.knee,
    frontFoot: near.foot,
    backKnee: far.knee,
    backFoot: far.foot,
  };
}

/**
 * Runs `draw` with the origin on top of this enemy's drawn head and "up" along it, for what it wears (the Titan King's
 * crown). False when the enemy is not drawn from pictures.
 */
export function onEnemyHead(ctx: Ctx, pose: EnemyPose, band: FrequencyBand, tier: EnemyTier, draw: () => void): boolean {
  const art = enemyArtName(band, tier);
  if (!art || !heroSpritesReady(art) || pose.upsideDown) return false;
  // (these two have their own: the pirates' captain a big hat, the ninjas' shogun a horned helmet)
  if (art === 'captain' || art === 'shogun') return true;
  const drawn = drawnPose(art, pose, false);
  const name = pose.facingCamera && HERO_PARTS[art].topTorso ? 'topTorso' : 'torso';
  const torso = HERO_PARTS[art][name]!;
  const neck = torso.neck ? heroTorsoPoint(art, drawn, torso.neck, 1, name) : drawn.chest;
  ctx.save();
  ctx.translate(neck.x, neck.y);
  ctx.rotate(Math.atan2(drawn.head.y - drawn.chest.y, drawn.head.x - drawn.chest.x) + Math.PI / 2);
  ctx.translate(0, -(HEAD_TOP[art] ?? 18));
  draw();
  ctx.restore();
  return true;
}

/** The middle of an enemy's drawn torso between its shoulders, where wings grow from */
function betweenShoulders(art: string, pose: SkeletonPose, front: boolean) {
  const name = front && HERO_PARTS[art].topTorso ? 'topTorso' : 'torso';
  const t = HERO_PARTS[art][name]!;
  const a = t.nearShoulder ?? t.b;
  const b = t.farShoulder ?? t.b;
  return heroTorsoPoint(art, pose, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 1, name);
}

/** The wings (the bat and the eagle) and the tail (the fox), behind the body. They beat and sway with the song. */
function drawBehind(g: Ctx, art: string, pose: SkeletonPose, front: boolean, beat: number, color: string, inverted: boolean) {
  // (turned with the body, when it leans)
  const lean = Math.atan2(pose.chest.y - pose.pelvis.y, pose.chest.x - pose.pelvis.x) + Math.PI / 2;
  if (heroPieceReady(art, 'wing')) {
    const flap = Math.sin(Math.PI * beat) * 0.16;
    const root = betweenShoulders(art, pose, front);
    // (each picture points right, its feathers hanging down: turned round to the left, it is mirrored)
    if (front) {
      drawHeroPieceAt(g, art, 'wing', root, lean - 0.55 + flap, color, 1);
      drawHeroPieceAt(g, art, 'wing', root, lean + Math.PI + 0.55 - flap, color, -1);
    } else {
      // (in a handstand they point away from the floor)
      const up = inverted ? -0.75 : 0.5;
      drawHeroPieceAt(g, art, 'wing', root, lean + Math.PI + up + 0.55 - flap, color, -1);
      drawHeroPieceAt(g, art, 'wing', root, lean + Math.PI + up - flap, color, -1);
    }
  }
  if (heroPieceReady(art, 'tail')) {
    const sway = Math.sin(Math.PI * beat) * 0.18;
    drawHeroPieceAt(g, art, 'tail', pose.pelvis, lean + Math.PI + (front ? 0.45 : 0.3) + sway, color, -1);
  }
}

/** From where the neck joins to the top of the head, in the enemy's own units */
const HEAD_TOP: Record<string, number> = { titan: 18, granny: 20, grandad: 20, jogger: 20 };

/** A knocked-over enemy, the right way up and facing right (the caller turns it). False until its pictures have loaded. */
export function drawWholeEnemy(ctx: Ctx, art: string, pose: EnemyPose, color: string): boolean {
  if (!heroSpritesReady(art)) return false;
  const drawn = drawnPose(art, pose, false);
  const draw = (g: Ctx) => drawHeroSpriteBody(g, art, drawn, color, 1, { front: pose.facingCamera }, pose.facingCamera);
  ctx.save();
  if (ctx.globalAlpha < 0.99) seeThrough(ctx, draw);
  else draw(ctx);
  ctx.restore();
  return true;
}

/** Limp enemies already drawn: one picture for each enemy, colour, view and size on the screen */
const limpPictures = new Map<string, HTMLCanvasElement>();
/** Half the size of such a picture, in the enemy's own units (a limp body is long and thin) */
const LIMP_BOX = { x: 64, y: 118 };

/**
 * An enemy that has gone limp, `middle` the middle of its body. It no longer moves, so it is drawn only once, and then
 * that picture is used again: many bodies can lie on the belts at once.
 */
export function drawLimpEnemy(ctx: Ctx, art: string, pose: EnemyPose, middle: { x: number; y: number }, color: string): boolean {
  if (!heroSpritesReady(art)) return false;
  const m = ctx.getTransform();
  // (its size on the screen, in steps: a little too big rather than blurred)
  const size = Math.max(0.25, Math.ceil(Math.hypot(m.a, m.b) * 4) / 4);
  const key = [art, color, !!pose.facingCamera, size].join();
  let picture = limpPictures.get(key);
  if (!picture) {
    picture = document.createElement('canvas');
    picture.width = Math.ceil(LIMP_BOX.x * 2 * size);
    picture.height = Math.ceil(LIMP_BOX.y * 2 * size);
    const g = picture.getContext('2d');
    if (!g) return drawWholeEnemy(ctx, art, pose, color);
    g.scale(size, size);
    g.translate(LIMP_BOX.x - middle.x, LIMP_BOX.y - middle.y);
    drawWholeEnemy(g, art, pose, color);
    // (a window that keeps changing size would fill the memory)
    if (limpPictures.size > 60) limpPictures.clear();
    limpPictures.set(key, picture);
  }
  ctx.drawImage(picture, middle.x - LIMP_BOX.x, middle.y - LIMP_BOX.y, LIMP_BOX.x * 2, LIMP_BOX.y * 2);
  return true;
}

/** Draws this enemy (facing right) from its pictures. False when it has none, or they have not loaded yet. */
export function drawEnemySprite(ctx: Ctx, pose: EnemyPose, band: FrequencyBand, tier: EnemyTier, color: string, flash: boolean, inverted: boolean, beat: number): boolean {
  const art = enemyArtName(band, tier);
  if (!art || !heroSpritesReady(art)) return false;
  const drawn = drawnPose(art, pose, inverted);
  // (an angry boss asks for a much stronger glow than any enemy: it goes round the whole figure at once)
  const fury = ctx.shadowBlur >= 30 ? { blur: ctx.shadowBlur, color: ctx.shadowColor } : undefined;
  ctx.save();
  // (the glow is in the pictures: a canvas shadow on every piece of every enemy would be slow)
  ctx.shadowBlur = 0;
  const paint = flash ? SILHOUETTE : color;
  const draw = (g: Ctx) => {
    drawBehind(g, art, drawn, pose.facingCamera, beat, paint, inverted);
    drawHeroSpriteBody(g, art, drawn, paint, 1, { front: pose.facingCamera }, pose.facingCamera);
  };
  if (fury || ctx.globalAlpha < 0.99) seeThrough(ctx, draw, fury);
  else draw(ctx);
  ctx.restore();
  return true;
}
