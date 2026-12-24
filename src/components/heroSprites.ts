import { SkeletonPose } from '../types/game';
import { HAND_PART_NAMES, HandPartName, HERO_PARTS, HERO_PART_NAMES, HeroPart, HeroPartName, TOP_PART_NAMES, TopPartName } from '../game/heroParts';
import { ENEMY_SETS, EnemySet, enemySetArt } from '../game/enemyStyles';
import { Pt } from './neonBody';
import { graphicsLevel } from './graphicsLevel';
import { type Box, count, drawPictureHere } from './pictures';
import { letGoOf, makePicture, recolourCyan, recoloured } from './propSprites';

/**
 * Fighters drawn from Gemini's art (every fighter listed in heroParts.ts; the
 * Neon Striker's headband and glowing gem are in strikerSprites.ts). A fighter's parts
 * are cut from Gemini's arms-out drawing and each is hung between the two
 * joints of its bone, so every move still works. A part is stretched along its
 * bone to the bone's length and kept the same thickness across it.
 *
 * The outline colour changes with the combo tier, so each part is recoloured
 * from Gemini's cyan into the tier's colour (whites and other colours stay as
 * drawn). Until a fighter's pictures have loaded (and in tests, where there
 * are none) fighterArt draws that fighter the old way.
 *
 * Some fighters have a part or two Gemini redrew for their top combo tier (the Bride's helmet for her
 * head, say): those are swapped in, once loaded, when the body is drawn `top`.
 */

type Ctx = CanvasRenderingContext2D;

/** The colour Gemini drew them in (the first combo tier's), which needs no recolouring */
export const DRAWN_COLOR = '#00f3ff';
/** A fighter's spine in world units: parts are scaled so the drawn torso is this long */
const SPINE = 31;

type PartName = HeroPartName | TopPartName | HandPartName;

interface Loaded {
  images: Map<PartName, HTMLImageElement>;
  count: number;
  /** When its pictures were asked for (ms) */
  since: number;
}
const loaded = new Map<string, Loaded>();

/** True if this fighter has Gemini art. */
export function hasHeroSprites(hero: string | undefined): hero is string {
  return !!hero && hero in HERO_PARTS;
}

function load(hero: string): Loaded | null {
  const had = loaded.get(hero);
  if (had) return had;
  if (typeof Image === 'undefined') return null;
  const entry: Loaded = { images: new Map(), count: 0, since: performance.now() };
  loaded.set(hero, entry);
  for (const name of HERO_PART_NAMES) {
    const img = new Image();
    img.onload = () => entry.count++;
    img.src = `fighters/${hero}/${name}.png`;
    entry.images.set(name, img);
  }
  // (top-tier and hand parts don't count toward ready: until one loads, the normal part stands in)
  for (const name of [...TOP_PART_NAMES, ...HAND_PART_NAMES]) {
    if (!HERO_PARTS[hero][name]) continue;
    const img = new Image();
    img.src = `fighters/${hero}/${name}.png`;
    entry.images.set(name, img);
  }
  return entry;
}

// (their pictures wait until it is known which set is played: nobody needs those of a set they never pick)
const ENEMIES = new Set((Object.keys(ENEMY_SETS) as EnemySet[]).flatMap(enemySetArt));

/**
 * The pictures of the fighters nobody plays with yet, one fighter after another once those of `first` have come. All at
 * once at the start, the picked fighter's own came nearly last: five seconds on a middling line. (Whoever is drawn
 * before that is loaded then.) Returns a way to stop.
 */
export function loadTheRest(first: string[]): () => void {
  const queue = Object.keys(HERO_PARTS).filter((hero) => !ENEMIES.has(hero) && !first.includes(hero));
  let waitFor = first;
  let since = performance.now();
  const timer = window.setInterval(() => {
    // (one that never comes must not hold up the others)
    if (performance.now() - since < 8000 && !waitFor.every((who) => !hasHeroSprites(who) || heroPicturesAllIn(who))) return;
    const next = queue.shift();
    if (!next) return window.clearInterval(timer);
    load(next);
    waitFor = [next];
    since = performance.now();
  }, 60);
  return () => window.clearInterval(timer);
}

/** Start loading the pictures of this set of enemies, but the fighter's own first: he is on the first screen. Returns a way to stop. */
export function preloadEnemySet(set: EnemySet, fighter: string): () => void {
  if (hasHeroSprites(fighter)) load(fighter);
  const from = performance.now();
  let timer = 0;
  const look = () => {
    if (hasHeroSprites(fighter) && !heroPicturesAllIn(fighter) && performance.now() - from < 8000) timer = window.setTimeout(look, 30);
    else for (const who of enemySetArt(set)) load(who);
  };
  look();
  return () => window.clearTimeout(timer);
}

/** True once the whole picture has come */
const pictureIn = (img?: HTMLImageElement) => !!img && img.complete && img.naturalWidth > 0;

/** These parts in these colours, one task for each: false while its picture is loading */
export function colourTasks(jobs: { who: string; color: string }[]): (() => boolean)[] {
  return jobs
    .filter((j) => hasHeroSprites(j.who))
    .flatMap(({ who, color }) =>
      [...(load(who)?.images ?? [])].map(([name, img]) => () => {
        // (all of the picture: its size is known long before the rest of it has come, and a colour made from half a picture
        // stays half a picture)
        if (!img.complete) return false;
        // (a picture that failed to load has no colours to make)
        if (!pictureIn(img)) return true;
        partIn(who, name, color);
        if (wantsHalves()) for (const times of [1, 2]) halved(who, name, color, times);
        return true;
      })
    );
}

/**
 * Give these parts their colours now, one at a time in the quiet moments, not in the frame that first shows them: a whole
 * enemy or a new combo tier at once is a jerk in the middle of a song. (A slow device does it before the song: see
 * prepareScene.ts.) Returns a way to stop.
 */
export function prepareColours(jobs: { who: string; color: string }[]): () => void {
  const left = colourTasks(jobs);
  let timer = 0;
  let waited = 0;
  const next = () => {
    if (graphicsLevel() > 0) return;
    if (left[0]?.()) left.shift();
    else if (++waited > 300) return; // (a picture that never comes)
    if (left.length > 0) timer = window.setTimeout(next, 25);
  };
  timer = window.setTimeout(next, 500);
  return () => window.clearTimeout(timer);
}

/**
 * Only the fighter and the enemies being played with keep their coloured pictures. Someone who tried every fighter and
 * every set of enemies had 700 MB of them, and a phone closes a page for that. Never call it in a song.
 */
export function forgetOthers(cast: string[]) {
  const staying = new Set(cast);
  for (const pictures of [recoloured, silhouettes, halves, straightened] as Map<string, unknown>[])
    for (const key of [...pictures.keys()]) {
      const who = key.slice(0, key.indexOf(':'));
      // (the props are in there too: they are few, and belong to nobody)
      if (!hasHeroSprites(who) || staying.has(who)) continue;
      letGoOf(pictures.get(key));
      pictures.delete(key);
    }
}

/** True once every part of this fighter has loaded. */
export function heroSpritesReady(hero: string | undefined): hero is string {
  if (!hasHeroSprites(hero)) return false;
  return load(hero)?.count === HERO_PART_NAMES.length;
}

/** After this long (ms) without its pictures, the simple neon figure is better than nobody */
const PATIENCE = 10000;

/** Its pictures are still on the way: draw nothing yet. (The simple figure used to flash up at the start.) */
export function heroStillLoading(hero: string | undefined): boolean {
  if (!hasHeroSprites(hero)) return false;
  const entry = load(hero);
  return !!entry && entry.count < HERO_PART_NAMES.length && performance.now() - entry.since < PATIENCE;
}

/** True once every picture there is of this one has come, its wings and front view too (or has failed) */
export function heroPicturesAllIn(hero: string): boolean {
  return heroSpritesReady(hero) && [...loaded.get(hero)!.images.values()].every((img) => img.complete);
}

/** World units per picture pixel across a part. */
function across(hero: string): number {
  const t = HERO_PARTS[hero].torso;
  return (SPINE / Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1])) * (t.scale ?? 1);
}

/** Where the middle of the head is drawn: up the neck from the chest, toward the head joint, as far as Gemini drew it. */
export function heroHeadCentre(hero: string, pose: Pick<SkeletonPose, 'chest' | 'head'>): Pt {
  const p = HERO_PARTS[hero].head;
  const up = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * across(hero);
  const dx = pose.head.x - pose.chest.x;
  const dy = pose.head.y - pose.chest.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: pose.chest.x + (dx / len) * up, y: pose.chest.y + (dy / len) * up };
}

/**
 * Draws `draw` in the head picture's own frame (its pixels, as the head is drawn for this pose), at the named point
 * of the head (HEAD_POINTS in its joints.py): the Bride's ponytail hangs from her hair tie this way, so it follows her
 * head. Nothing is drawn when the fighter's head has no such point.
 */
export function drawAtHeadPoint(ctx: Ctx, hero: string, pose: SkeletonPose, facing: 1 | -1, point: string, draw: () => void) {
  if (!heroSpritesReady(hero)) return;
  const p = HERO_PARTS[hero].head;
  const at = p.points?.[point];
  if (!at) return;
  const flip = facing > 0 ? 1 : -1;
  const wide = across(hero) * (p.size ?? 1);
  ctx.save();
  // (the same transform drawPart gives the head: hung from the chest, turned toward the head joint)
  ctx.translate(pose.chest.x, pose.chest.y);
  ctx.rotate(Math.atan2(pose.head.y - pose.chest.y, pose.head.x - pose.chest.x));
  ctx.scale(wide, wide * flip * (p.mirror ? -1 : 1));
  ctx.rotate(-Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));
  ctx.translate(at[0] - p.a[0], at[1] - p.a[1]);
  draw();
  ctx.restore();
}

/** In place of a colour: the whole part solid white (an enemy the instant it is struck) */
export const SILHOUETTE = 'silhouette';
const silhouettes = new Map<string, CanvasImageSource>();

function silhouette(img: HTMLImageElement, key: string): CanvasImageSource {
  const had = silhouettes.get(key);
  if (had) return had;
  const { naturalWidth: w, naturalHeight: h } = img;
  if (!w || !h || !img.complete) return img;
  const out = makePicture(w, h, (cx) => {
    cx.drawImage(img, 0, 0);
    cx.globalCompositeOperation = 'source-in';
    cx.fillStyle = '#ffffff';
    cx.fillRect(0, 0, w, h);
  });
  if (!out) return img;
  silhouettes.set(key, out);
  return out;
}

/** The part in this outline colour: Gemini's cyan becomes `color`, at the same brightness. */
function partIn(hero: string, name: PartName, color: string): CanvasImageSource {
  const img = loaded.get(hero)!.images.get(name)!;
  if (color.toLowerCase() === DRAWN_COLOR) return img;
  if (color === SILHOUETTE) return silhouette(img, `${hero}:${name}`);
  return recolourCyan(img, color, `${hero}:${name}:${color}`, HERO_PARTS[hero].torso.keepCloth);
}

const halves = new Map<string, CanvasImageSource>();

/**
 * Firefox shrinks a big picture by leaving out most of its pixels: a fighter came out as loose, flickering lines. And a
 * slow device has less to read from a small one. (Other browsers shrink well by themselves.)
 */
const wantsHalves = () => FIREFOX || graphicsLevel() > 0;
const FIREFOX = typeof navigator !== 'undefined' && /Firefox/.test(navigator.userAgent ?? '');

/** The part at half its size, `times` over */
function halved(hero: string, name: PartName, color: string, times: number): CanvasImageSource {
  const key = `${hero}:${name}:${color}:${times}`;
  const had = halves.get(key);
  if (had) return had;
  if (!pictureIn(loaded.get(hero)!.images.get(name))) return partIn(hero, name, color);
  const from = times > 1 ? halved(hero, name, color, times - 1) : partIn(hero, name, color);
  const began = performance.now();
  const { naturalWidth, naturalHeight } = loaded.get(hero)!.images.get(name)!;
  const w = Math.max(1, Math.ceil(naturalWidth / 2 ** times));
  const h = Math.max(1, Math.ceil(naturalHeight / 2 ** times));
  const out = makePicture(w, h, (g) => g.drawImage(from, 0, 0, w, h));
  if (!out) return from;
  halves.set(key, out);
  count('half', began);
  return out;
}

/** Draws a part's picture with its corner at (x, y), from a copy about as big as it is on the screen */
function drawPiece(ctx: Ctx, hero: string, name: PartName, color: string, x: number, y: number) {
  if (wantsHalves()) {
    const m = ctx.getTransform();
    const size = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    const times = size > 0.55 ? 0 : size > 0.275 ? 1 : 2;
    const img = loaded.get(hero)!.images.get(name)!;
    if (times > 0) return ctx.drawImage(halved(hero, name, color, times), x, y, img.naturalWidth, img.naturalHeight);
  }
  ctx.drawImage(partIn(hero, name, color), x, y);
}

/** How much of a limb's drawn length, at each end, is its round joint end (kept round, never stretched) */
const CAP = 0.3;

const straightened = new Map<string, { canvas: HTMLCanvasElement; pad: number; len: number }>();

/** The part turned so its bone runs left to right: joint `a` at (pad, pad) and joint `b` at (pad + len, pad). */
function straightPart(hero: string, name: PartName, color: string) {
  const key = `${hero}:${name}:${color}`;
  const had = straightened.get(key);
  if (had) return had;
  if (typeof document === 'undefined') return null;
  const p = HERO_PARTS[hero][name]!;
  const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
  const pad = Math.ceil(Math.hypot(p.w, p.h));
  const c = document.createElement('canvas');
  c.width = Math.ceil(len + pad * 2);
  c.height = pad * 2;
  const cx = c.getContext('2d');
  if (!cx) return null;
  cx.translate(pad, pad);
  cx.rotate(-Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));
  cx.translate(-p.a[0], -p.a[1]);
  cx.drawImage(partIn(hero, name, color), 0, 0);
  const out = { canvas: c, pad, len };
  straightened.set(key, out);
  return out;
}

/**
 * A limb between world points A and B. The game's bones are longer than Gemini drew them, so a
 * limb has to stretch; stretching all of it turned the round shoulder, elbow and knee ends into
 * ovals and teardrops. Here the two ends are drawn at their true shape, centred on their joints,
 * and only the middle of the limb stretches (or shrinks) to make up the length.
 */
function drawLimb(ctx: Ctx, hero: string, name: PartName, A: Pt, B: Pt, color: string, flip: number) {
  const p = HERO_PARTS[hero][name]!;
  const wide = across(hero);
  if (p.rigid) {
    // A rigid limb (the White Swan's arms): drawn exactly as Gemini drew it, at its own size, only turned to point at B
    // (straight from its picture: the straightened copy has a wide empty border, and a screen full of broken-up
    // enemies drew so much of it that the game dropped to 26 frames a second)
    ctx.save();
    ctx.translate(A.x, A.y);
    ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
    ctx.scale(wide, wide * flip * (p.mirror ? -1 : 1));
    ctx.rotate(-Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));
    drawPiece(ctx, hero, name, color, -p.a[0], -p.a[1]);
    ctx.restore();
    return;
  }
  const s = straightPart(hero, name, color);
  if (!s) return;
  // (squash: never longer than drawn, and no shorter than this share of it: the Pro Wrestler's arms)
  const world = p.squash ? squashed(hero, name, Math.hypot(B.x - A.x, B.y - A.y)) : Math.hypot(B.x - A.x, B.y - A.y);
  if (p.squash) {
    // A squashing limb is drawn whole, just shorter along its bone (foreshortened): splitting it into ends and a middle
    // made it fold in and pop back out as it shortened
    ctx.save();
    ctx.translate(A.x, A.y);
    ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
    ctx.scale(world / s.len, wide * flip * (p.mirror ? -1 : 1));
    ctx.drawImage(s.canvas, -s.pad, -s.pad);
    ctx.restore();
    return;
  }
  const cap = s.len * (p.cap ?? CAP);
  const middle = world - cap * 2 * wide;
  ctx.save();
  ctx.translate(A.x, A.y);
  ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
  ctx.scale(1, flip * (p.mirror ? -1 : 1));
  const { canvas, pad } = s;
  const h = canvas.height;
  if (middle <= 0) {
    // Too short for both round ends (the arm pointing toward or away from us): keep both at their drawn size and let
    // them overlap, the end at A on top. Squeezing the whole limb flattened the round shoulder into an oval.
    const split = pad + s.len / 2;
    ctx.drawImage(canvas, split, 0, canvas.width - split, h, world - (s.len / 2) * wide, -pad * wide, (canvas.width - split) * wide, h * wide);
    ctx.drawImage(canvas, 0, 0, split + 1, h, -pad * wide, -pad * wide, (split + 1) * wide, h * wide);
  } else {
    const split1 = pad + cap;
    const split2 = pad + s.len - cap;
    // The joint end at A, at its drawn size
    ctx.drawImage(canvas, 0, 0, split1 + 1, h, -pad * wide, -pad * wide, (split1 + 1) * wide, h * wide);
    // The middle, stretched to fill
    ctx.drawImage(canvas, split1, 0, split2 - split1, h, cap * wide, -pad * wide, middle + 0.5, h * wide);
    // The joint end at B, at its drawn size
    ctx.drawImage(canvas, split2, 0, canvas.width - split2, h, world - cap * wide, -pad * wide, (canvas.width - split2) * wide, h * wide);
  }
  ctx.restore();
}

/**
 * Where a limb goes on into the next one in the same cloth (`join`: a sleeve at the elbow, trousers at the knee), the round
 * end of the upper piece draws its outline across the lower one. This draws the lower piece again over just that arc, but
 * not over the part of the arc that is the outside of the joint: a bent knee keeps its outline.
 */
function drawJoin(ctx: Ctx, hero: string, upper: PartName, A: Pt, joint: Pt, lower: PartName, B: Pt, color: string, flip: number) {
  const radius = HERO_PARTS[hero][upper]?.join;
  // (white on white: nothing of it would show)
  if (!radius || color === SILHOUETTE) return;
  const wide = across(hero);
  const along = Math.atan2(joint.y - A.y, joint.x - A.x);
  const turn = Math.atan2(B.y - joint.y, B.x - joint.x) - along;
  const bend = Math.atan2(Math.sin(turn), Math.cos(turn));
  // (as wide as the lower piece is inside its own outline; the round end is only the half beyond the joint)
  const half = Math.asin((radius - JOIN_LINE - 3) / radius);
  const from = Math.max(bend - half, -Math.PI / 2);
  const to = Math.min(bend + half, Math.PI / 2);
  if (from >= to) return;
  // (along the lower piece, so the cut only changes as the joint bends)
  const down = Math.atan2(B.y - joint.y, B.x - joint.x);
  const r = (radius + 2) * wide;
  const step = Math.round(bend / BEND_STEP);
  cutOut(ctx, joint, down, `join,${hero},${upper},${lower},${color},${flip},${step}`, { x: -r, y: -r, w: r * 2, h: r * 2 }, (g) => {
    g.beginPath();
    g.arc(0, 0, r, from - bend, to - bend);
    g.arc(0, 0, (radius - JOIN_LINE - 2) * wide, to - bend, from - bend, true);
    g.closePath();
    g.clip();
    drawPart(g, hero, lower, { x: 0, y: 0 }, { x: Math.hypot(B.x - joint.x, B.y - joint.y), y: 0 }, color, flip);
  });
}
/** How much a joint bends before its cut picture is made again (radians) */
const BEND_STEP = Math.PI / 12;

/**
 * Part of a picture, cut out along a line. Cutting is slow on a phone, so there the cut piece is kept as a picture of
 * its own (`key` names all that changes it). `draw` works from the point `at`, turned by `turn`.
 */
function cutOut(ctx: Ctx, at: Pt, turn: number, key: string, box: Box, draw: (g: Ctx) => void) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(turn);
  if (graphicsLevel() > 0) drawPictureHere(ctx, key, box, draw);
  else draw(ctx);
  ctx.restore();
}

/** Where a point is for someone at `at` who looks along `turn` */
function inFrame(p: Pt, at: Pt, turn: number): Pt {
  const x = p.x - at.x;
  const y = p.y - at.y;
  return { x: x * Math.cos(turn) + y * Math.sin(turn), y: y * Math.cos(turn) - x * Math.sin(turn) };
}
/** How thick the outline is in the pictures (pixels) */
const JOIN_LINE = 5;

/** A squashing limb's length for a bone this long: its drawn length at most, `squash` of it at least. */
function squashed(hero: string, name: PartName, bone: number): number {
  const p = HERO_PARTS[hero][name]!;
  const full = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * across(hero);
  return Math.max(full * (p.squash ?? 1), Math.min(full, bone));
}

/**
 * Where a rigid limb's far joint is drawn: its own length (as drawn) from A, toward B. A non-rigid limb reaches B.
 */
function limbEnd(hero: string, name: PartName, A: Pt, B: Pt): Pt {
  const p = HERO_PARTS[hero][name];
  if (!p?.rigid && !p?.squash) return B;
  const d = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  const len = p.squash ? squashed(hero, name, d) : Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * across(hero);
  return { x: A.x + ((B.x - A.x) / d) * len, y: A.y + ((B.y - A.y) / d) * len };
}

/**
 * The pose lowered until the fighter's lower drawn foot is where the pose's lower foot is. For a fighter whose rigid
 * legs are shorter than the pose's (`stand` on the torso: Saw Face is drawn with a big body and short legs): his legs
 * keep their drawn shape and size, and he still stands on the floor. Others are left as they are.
 */
/** A limb piece, or its top-tier version when he is in his top form and has one (the Stallion) */
function limbIn(hero: string, name: HeroPartName, top: boolean): PartName {
  const t = `top${name[0].toUpperCase()}${name.slice(1)}` as TopPartName;
  return top && topReady(hero, t) ? t : name;
}

export function heroStanding(hero: string, pose: SkeletonPose, top = false): SkeletonPose {
  if (!HERO_PARTS[hero]?.torso.stand) return pose;
  const foot = (side: 'near' | 'far', hip: Pt, k: Pt, f: Pt) => {
    const knee = limbEnd(hero, limbIn(hero, side === 'near' ? 'nearThigh' : 'farThigh', top), hip, k);
    return limbEnd(hero, limbIn(hero, side === 'near' ? 'nearShin' : 'farShin', top), knee, { x: f.x + knee.x - k.x, y: f.y + knee.y - k.y }).y;
  };
  const drawn = Math.max(foot('near', pose.leftHip, pose.leftKnee, pose.leftFoot), foot('far', pose.rightHip, pose.rightKnee, pose.rightFoot));
  const down = Math.max(pose.leftFoot.y, pose.rightFoot.y) - drawn;
  const out = { ...pose } as Record<string, unknown>;
  for (const j of ['head', 'chest', 'pelvis', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHand', 'rightHand', 'leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftFoot', 'rightFoot'] as const) {
    out[j] = { ...pose[j], y: pose[j].y + down };
  }
  return out as unknown as SkeletonPose;
}

/**
 * The pose as this fighter is really drawn: stood on the floor, with his elbows and hands where his own rigid arms put
 * them (they keep their drawn length, so a fist ends short of, or past, the pose's hand). Whatever he holds is drawn
 * from this pose, so it stays in his fist. Fighters without rigid arms are left as they are.
 */
export function heroDrawnPose(hero: string, pose: SkeletonPose, facing: 1 | -1, top = false): SkeletonPose {
  const stood = heroStanding(hero, pose, top);
  if (!HERO_PARTS[hero]?.nearForearm.rigid) return stood;
  const fist = (side: 'near' | 'far') => {
    const a = heroDrawnArm(hero, stood, facing, side, top);
    if (!a) return undefined;
    const d = Math.hypot(a.hand.x - a.elbow.x, a.hand.y - a.elbow.y) || 1;
    return { elbow: a.elbow, hand: { x: a.elbow.x + ((a.hand.x - a.elbow.x) / d) * a.fore, y: a.elbow.y + ((a.hand.y - a.elbow.y) / d) * a.fore } };
  };
  const near = fist('near');
  const far = fist('far');
  if (!near || !far) return stood;
  return { ...stood, leftElbow: near.elbow, leftHand: near.hand, rightElbow: far.elbow, rightHand: far.hand };
}

/**
 * Where this fighter's legs are really drawn for a pose from heroDrawnPose: his own thighs and shins keep their length,
 * so a knee and a foot can be short of the pose's, or past them.
 */
export function heroDrawnLeg(hero: string, pose: SkeletonPose, side: 'near' | 'far', top = false, front = false): { knee: Pt; foot: Pt } {
  let [hip, k, f] = side === 'near' ? [pose.leftHip, pose.leftKnee, pose.leftFoot] : [pose.rightHip, pose.rightKnee, pose.rightFoot];
  // (some enemies: each leg has its own hip on the body)
  const body = front && HERO_PARTS[hero].topTorso ? 'topTorso' : 'torso';
  const own = HERO_PARTS[hero][body]?.[side === 'near' ? 'nearHip' : 'farHip'];
  if (own) {
    const at = onTorso(hero, pose, own, 1, body);
    const [dx, dy] = [at.x - hip.x, at.y - hip.y];
    [hip, k, f] = [at, { x: k.x + dx, y: k.y + dy }, { x: f.x + dx, y: f.y + dy }];
  }
  const knee = limbEnd(hero, limbIn(hero, side === 'near' ? 'nearThigh' : 'farThigh', top), hip, k);
  return { knee, foot: limbEnd(hero, limbIn(hero, side === 'near' ? 'nearShin' : 'farShin', top), knee, { x: f.x + knee.x - k.x, y: f.y + knee.y - k.y }) };
}

/** The same for an arm whose shoulder is already where it is drawn (an enemy's: see fromShoulders in enemySprites.ts) */
export function heroDrawnArmFrom(hero: string, shoulder: Pt, elbow: Pt, hand: Pt): { elbow: Pt; hand: Pt } {
  const e = limbEnd(hero, 'nearUpperArm', shoulder, elbow);
  return { elbow: e, hand: limbEnd(hero, 'nearForearm', e, { x: hand.x + e.x - elbow.x, y: hand.y + e.y - elbow.y }) };
}

/**
 * Draw a part between world points A and B (its joints `a` and `b` in the picture land on them).
 * `flip` mirrors it across the bone; `uniform` keeps its proportions instead of stretching it.
 */
function drawPart(ctx: Ctx, hero: string, name: PartName, A: Pt, B: Pt, color: string, flip: number, uniform = false) {
  if (name !== 'head' && name !== 'torso' && name !== 'topHead' && name !== 'topTorso' && name !== 'plate' && name !== 'topPlate') {
    drawLimb(ctx, hero, name, A, B, color, flip);
    return;
  }
  const p = HERO_PARTS[hero][name]!;
  const [ax, ay] = p.a;
  const [bx, by] = p.b;
  // (a head can be drawn bigger or smaller than its picture says, round where it sits on the neck)
  const wide = across(hero) * (p.size ?? 1);
  const along = uniform ? wide : Math.hypot(B.x - A.x, B.y - A.y) / (Math.hypot(bx - ax, by - ay) || 1);
  ctx.save();
  ctx.translate(A.x, A.y);
  ctx.rotate(Math.atan2(B.y - A.y, B.x - A.x));
  ctx.scale(along, wide * flip * (p.mirror ? -1 : 1));
  ctx.rotate(-Math.atan2(by - ay, bx - ax));
  ctx.translate(-ax, -ay);
  drawPiece(ctx, hero, name, color, 0, 0);
  ctx.restore();
}

/**
 * Where a point of the torso picture lands in the world, for a pose. The arms hang from the
 * shoulders Gemini drew on the torso: the game's own shoulder joints sit nearer the middle of
 * the body, which left an arm sprouting from the chest.
 */
function onTorso(hero: string, pose: Pick<SkeletonPose, 'chest' | 'pelvis'>, pt: readonly [number, number], flip: number, torsoName: 'torso' | 'topTorso' = 'torso'): Pt {
  const p = HERO_PARTS[hero][torsoName]!;
  const A = pose.pelvis;
  const B = pose.chest;
  const along = Math.hypot(B.x - A.x, B.y - A.y) / (Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1);
  const r0 = -Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
  const vx = pt[0] - p.a[0];
  const vy = pt[1] - p.a[1];
  const x = (vx * Math.cos(r0) - vy * Math.sin(r0)) * along;
  const y = (vx * Math.sin(r0) + vy * Math.cos(r0)) * across(hero) * flip;
  const r1 = Math.atan2(B.y - A.y, B.x - A.x);
  return { x: A.x + x * Math.cos(r1) - y * Math.sin(r1), y: A.y + x * Math.sin(r1) + y * Math.cos(r1) };
}

/** Where a point of a fighter's torso picture is drawn, for a pose */
export function heroTorsoPoint(hero: string, pose: Pick<SkeletonPose, 'chest' | 'pelvis'>, pt: readonly [number, number], facing: 1 | -1, torsoName: 'torso' | 'topTorso' = 'torso'): Pt {
  return onTorso(hero, pose, pt, facing, torsoName);
}

/** Where the middle of the head is really drawn: up from where the neck joins the torso, toward the head joint */
export function heroHeadMiddle(hero: string, pose: Pick<SkeletonPose, 'chest' | 'head' | 'pelvis'>, facing: 1 | -1): Pt {
  const { torso, head } = HERO_PARTS[hero];
  const neck = torso.neck ? onTorso(hero, pose, torso.neck, facing) : pose.chest;
  const c = heroHeadCentre(hero, pose);
  const size = head.size ?? 1;
  return { x: neck.x + (c.x - pose.chest.x) * size, y: neck.y + (c.y - pose.chest.y) * size };
}

/**
 * The round shoulder end of an upper arm, fixed to the torso as if the arm hung straight down
 * (the round end on top, like a cap on the shoulder), so it never turns: the rest of the arm
 * swings round underneath it. It moves and leans with the torso, and is cut out of the arm's
 * picture as a circle around the shoulder joint.
 */
function drawShoulderCap(ctx: Ctx, hero: string, name: 'nearUpperArm' | 'farUpperArm', at: Pt, pose: SkeletonPose, color: string, flip: number) {
  const p: HeroPart = HERO_PARTS[hero][name];
  const wide = across(hero);
  const r = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * CAP * 1.15;
  const R = r * wide;
  // (turned down the torso, from chest to pelvis)
  cutOut(ctx, at, Math.atan2(pose.pelvis.y - pose.chest.y, pose.pelvis.x - pose.chest.x), `cap,${hero},${name},${color},${flip}`, { x: -R, y: -R, w: R * 2, h: R * 2 }, (g) => {
    g.scale(wide, wide * flip * (p.mirror ? -1 : 1));
    // The arm's own picture, turned so its bone runs down the torso
    g.rotate(-Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.clip();
    drawPiece(g, hero, name, color, -p.a[0], -p.a[1]);
  });
}

/**
 * The jacket's shoulder drawn again over the near arm's top (`nearShoulderOver` on the torso: a circle that radius
 * round the near shoulder, in the torso picture), so the sleeve comes out from under the jacket instead of its round
 * end sitting on top of the shoulder.
 */
function drawShoulderOver(ctx: Ctx, hero: string, torsoName: 'torso' | 'topTorso', pose: SkeletonPose, color: string, flip: number) {
  const p = HERO_PARTS[hero][torsoName]!;
  if (!p.nearShoulderOver || !p.nearShoulder || color === SILHOUETTE) return;
  const A = pose.pelvis;
  const B = pose.chest;
  const along = Math.hypot(B.x - A.x, B.y - A.y) / (Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1);
  const { nearShoulder, nearShoulderOver } = p;
  const turn = Math.atan2(B.y - A.y, B.x - A.x);
  const at = inFrame(onTorso(hero, pose, nearShoulder, flip, torsoName), A, turn);
  const r = nearShoulderOver * Math.max(along, across(hero)) + 1;
  cutOut(ctx, A, turn, `over,${hero},${torsoName},${color},${flip},${along.toFixed(2)}`, { x: at.x - r, y: at.y - r, w: r * 2, h: r * 2 }, (g) => {
    g.scale(along, across(hero) * flip);
    g.rotate(-Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]));
    g.translate(-p.a[0], -p.a[1]);
    g.beginPath();
    g.arc(nearShoulder[0], nearShoulder[1], nearShoulderOver, 0, Math.PI * 2);
    g.clip();
    drawPiece(g, hero, torsoName, color, 0, 0);
  });
}

/** Draw the torso again, but only in an area round `at`, as far as `reach`: `area` draws it from there, with the torso lying along x */
function drawTorsoIn(ctx: Ctx, hero: string, torsoName: 'torso' | 'topTorso', pose: SkeletonPose, color: string, flip: number, key: string, at: Pt, reach: number, area: (g: Ctx) => void) {
  const { pelvis, chest } = pose;
  const turn = Math.atan2(chest.y - pelvis.y, chest.x - pelvis.x);
  const long = Math.hypot(chest.x - pelvis.x, chest.y - pelvis.y);
  const from = inFrame(at, pelvis, turn);
  cutOut(ctx, at, turn, `${key},${hero},${torsoName},${color},${flip},${long.toFixed()},${from.x.toFixed()},${from.y.toFixed()}`, { x: -reach, y: -reach, w: reach * 2, h: reach * 2 }, (g) => {
    g.beginPath();
    area(g);
    g.clip();
    drawPart(g, hero, torsoName, { x: -from.x, y: -from.y }, { x: long - from.x, y: -from.y }, color, flip);
  });
}

/**
 * The near arm's round shoulder end, over the chest, without its outline across the chest (`nearShoulderRing`): the
 * chest is drawn again over just that arc. Beside the chest the arc stays: there it is the outside of the shoulder.
 */
function drawShoulderSeam(ctx: Ctx, hero: string, torsoName: 'torso' | 'topTorso', pose: SkeletonPose, shoulder: Pt, elbow: Pt, color: string, flip: number) {
  const radius = HERO_PARTS[hero][torsoName]!.nearShoulderRing;
  if (!radius || color === SILHOUETTE) return;
  const wide = across(hero);
  const back = Math.atan2(shoulder.y - elbow.y, shoulder.x - elbow.x);
  const angle = back - Math.atan2(pose.chest.y - pose.pelvis.y, pose.chest.x - pose.pelvis.x);
  const turn = Math.atan2(Math.sin(angle), Math.cos(angle));
  drawTorsoIn(ctx, hero, torsoName, pose, color, flip, `seam${Math.round(turn / BEND_STEP)}`, shoulder, (radius + 2) * wide, (g) => {
    g.arc(0, 0, (radius + 2) * wide, turn - Math.PI / 2, turn + Math.PI / 2);
    g.arc(0, 0, (radius - JOIN_LINE - 2) * wide, turn + Math.PI / 2, turn - Math.PI / 2, true);
    g.closePath();
  });
}

/** The near thigh again over the seat of the trousers (`thighOver`), so no outline crosses from one to the other */
function drawThighOver(ctx: Ctx, hero: string, torsoName: 'torso' | 'topTorso', pose: SkeletonPose, thigh: PartName, hip: Pt, knee: Pt, color: string, flip: number) {
  const torso = HERO_PARTS[hero][torsoName]!;
  if (!torso.thighOver || color === SILHOUETTE) return;
  const w = torso.thighOver * across(hero);
  const along = Math.atan2(knee.y - hip.y, knee.x - hip.x);
  const far = Math.hypot(knee.x - hip.x, knee.y - hip.y) * 0.7;
  cutOut(ctx, hip, along, `thigh,${hero},${thigh},${color},${flip},${far.toFixed()}`, { x: -w, y: -w, w: w + far, h: w * 2 }, (g) => {
    g.beginPath();
    g.arc(0, 0, w, Math.PI / 2, -Math.PI / 2);
    g.lineTo(far, -w * 0.9);
    g.lineTo(far, w * 0.9);
    g.closePath();
    g.clip();
    drawPart(g, hero, thigh, { x: 0, y: 0 }, { x: far / 0.7, y: 0 }, color, flip);
  });
  // (but her handbag hangs over her leg)
  if (!torso.bag) return;
  const [x, y, r] = torso.bag;
  const at = onTorso(hero, pose, [x, y], flip, torsoName);
  drawTorsoIn(ctx, hero, torsoName, pose, color, flip, 'bag', at, r * across(hero), (g) => g.arc(0, 0, r * across(hero), 0, Math.PI * 2));
}

/**
 * Where one arm is actually drawn for this pose (not the skeleton's joints): its hang point on the torso, its elbow
 * (a rigid upper arm ends at its own length) and its hand (moved with the elbow), and its two pieces' lengths. The
 * Bride's katana and two-handed grip use it so the sword sits in the fists Gemini drew. Undefined until loaded.
 */
export function heroDrawnArm(hero: string, pose: SkeletonPose, facing: 1 | -1, side: 'near' | 'far', top = false) {
  if (!heroSpritesReady(hero)) return undefined;
  const flip = facing > 0 ? 1 : -1;
  const torso = HERO_PARTS[hero].torso;
  const near = side === 'near';
  let shoulder = near ? (torso.nearShoulder ? onTorso(hero, pose, torso.nearShoulder, flip) : pose.leftShoulder) : torso.farShoulder ? onTorso(hero, pose, torso.farShoulder, flip) : pose.rightShoulder;
  let poseElbow = near ? pose.leftElbow : pose.rightElbow;
  let poseHand = near ? pose.leftHand : pose.rightHand;
  if (near && torso.nearShoulder && torso.nearArmShift) {
    const to = onTorso(hero, pose, [torso.nearShoulder[0] + torso.nearArmShift[0], torso.nearShoulder[1] + torso.nearArmShift[1]], flip);
    poseElbow = { x: poseElbow.x + to.x - pose.leftShoulder.x, y: poseElbow.y + to.y - pose.leftShoulder.y };
    poseHand = { x: poseHand.x + to.x - pose.leftShoulder.x, y: poseHand.y + to.y - pose.leftShoulder.y };
    shoulder = to;
  }
  const upperName = limbIn(hero, near ? 'nearUpperArm' : 'farUpperArm', top);
  const foreName = limbIn(hero, near ? 'nearForearm' : 'farForearm', top);
  const elbow = limbEnd(hero, upperName, shoulder, poseElbow);
  const hand = { x: poseHand.x + elbow.x - poseElbow.x, y: poseHand.y + elbow.y - poseElbow.y };
  // (a rigid piece is as long as drawn; a stretching one is as long as the pose's bone)
  const length = (name: PartName, A: Pt, B: Pt) => {
    const p = HERO_PARTS[hero][name]!;
    return p.rigid ? Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * across(hero) : Math.hypot(B.x - A.x, B.y - A.y);
  };
  const poseShoulder = near ? pose.leftShoulder : pose.rightShoulder;
  const upper = length(upperName, poseShoulder, near ? pose.leftElbow : pose.rightElbow);
  const fore = length(foreName, near ? pose.leftElbow : pose.rightElbow, near ? pose.leftHand : pose.rightHand);
  return { shoulder, elbow, hand, upper, fore, poseShoulder };
}

/** True once this fighter's sword hands (the Bride's forearms gripping her katana) have loaded */
export function heroSwordHandsReady(hero: string): boolean {
  return heroSpritesReady(hero) && topReady(hero, 'swordHand') && topReady(hero, 'swordHandRear');
}

/**
 * Where a named point of a rigid piece (its `points`, from its joints.py) lands in the world, for the piece hung at A
 * and turned to `angle` (as drawLimb draws a rigid limb).
 */
export function heroPiecePoint(hero: string, name: PartName, A: Pt, angle: number, facing: 1 | -1, point: string): Pt | undefined {
  const p = HERO_PARTS[hero][name];
  const at = p?.points?.[point];
  if (!p || !at) return undefined;
  const wide = across(hero);
  const flip = (facing > 0 ? 1 : -1) * (p.mirror ? -1 : 1);
  const phi = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
  const dx = at[0] - p.a[0];
  const dy = at[1] - p.a[1];
  const x = (dx * Math.cos(phi) + dy * Math.sin(phi)) * wide;
  const y = (-dx * Math.sin(phi) + dy * Math.cos(phi)) * wide * flip;
  return { x: A.x + x * Math.cos(angle) - y * Math.sin(angle), y: A.y + x * Math.sin(angle) + y * Math.cos(angle) };
}

/** How far (radians, picture's own turn) the line from point `from` to point `to` of a piece is turned from its bone */
export function heroPieceTurn(hero: string, name: PartName, from: string, to: string): number | undefined {
  const p = HERO_PARTS[hero][name];
  const f = p?.points?.[from];
  const t = p?.points?.[to];
  if (!p || !f || !t) return undefined;
  return Math.atan2(t[1] - f[1], t[0] - f[0]) - Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
}

/** What a hand holds: a pistol or shotgun (a hand piece with the gun in it, where the fighter has one) or something drawn separately */
export type HeroSpriteHold = 'pistol' | 'shotgun' | 'gun' | 'sword' | 'swordRear';

/**
 * Guns in the hands (Baba Yaga). A hand holding a pistol or shotgun swaps to Gemini's hand with that gun already in it.
 * Anything else (or a gun before those pictures load) goes in under the gripping fist: `draw(side)` draws that hand's
 * gun just before the hand, so the fingers close over its grip.
 */
export interface HeroSpriteGrip {
  near?: HeroSpriteHold;
  far?: HeroSpriteHold;
  draw: (side: 'near' | 'far') => void;
  /**
   * Draw the far hand's fist again over the near arm, clipped to a circle this wide (world units) round its piece's
   * 'grip' point: the Bride's back fist wraps the hilt that is part of her front sword piece, which is drawn after it
   */
  farFistOver?: number;
  /** Draw the far forearm again over the head: the Lion's paw over his eyes */
  farArmOver?: boolean;
  /** Drawn on the torso, under the near arm and the head (the Neon Striker's glowing gem) */
  onTorso?: () => void;
}

/** Which arm or leg to leave off (the Scarecrow's flying arm, for one). */
export interface HeroSpriteHide {
  nearArm?: boolean;
  farArm?: boolean;
  /** Seen from the front: the far arm and leg are as bright as the near ones, and their mirror image */
  front?: boolean;
}

/** True if this fighter's optional part (a top-tier or hand part) has loaded (so it's drawn in place of the normal one) */
function topReady(hero: string, name: TopPartName | HandPartName): boolean {
  const img = HERO_PARTS[hero][name] ? loaded.get(hero)?.images.get(name) : undefined;
  return pictureIn(img);
}

/** True if this fighter has Gemini's top-tier head (so nothing else needs drawing over the head for the top form). */
export function heroTopHeadReady(hero: string): boolean {
  return topReady(hero, 'topHead');
}

/** True if this fighter has Gemini's top-tier torso. */
export function heroTopTorsoReady(hero: string): boolean {
  return topReady(hero, 'topTorso');
}

/** The fighter's body and head, in the combo tier's colour (`top`: with the top tier's parts, where it has any). */
export function drawHeroSpriteBody(
  ctx: Ctx,
  hero: string,
  pose: SkeletonPose,
  color: string,
  facing: 1 | -1,
  hide: HeroSpriteHide = {},
  top = false,
  grip?: HeroSpriteGrip,
) {
  const flip = facing > 0 ? 1 : -1;
  /** One arm: its forearm (the hand piece for what it holds, and that gun under the fist if drawn separately), under or over its upper arm */
  /** A limb part, or its top-tier version when the fighter has one (the Stallion's jacked top form) */
  const limb = (name: HeroPartName): PartName => limbIn(hero, hide.front ? (name.replace('far', 'near') as HeroPartName) : name, top);
  const turned = (side: 'near' | 'far') => (hide.front && side === 'far' ? -flip : flip);
  let farFist: { name: PartName; elbow: Pt; hand: Pt; shoulder: Pt } | undefined;
  let nearFist: { name: PartName; elbow: Pt; hand: Pt; shoulder: Pt } | undefined;
  const arm = (side: 'near' | 'far', shoulder: Pt, poseElbow: Pt, poseHand: Pt, under: boolean) => {
    const upper = limb(side === 'near' ? 'nearUpperArm' : 'farUpperArm');
    // (a rigid upper arm ends where it was drawn to: the forearm starts there, still pointing the pose's way)
    const elbow = limbEnd(hero, upper, shoulder, poseElbow);
    const hand = { x: poseHand.x + elbow.x - poseElbow.x, y: poseHand.y + elbow.y - poseElbow.y };
    const forearm = () => {
      const hold = grip?.[side];
      // (a sword hand: Gemini's forearm with the fist round the hilt; the blade is drawn just before it)
      const swordName = hold === 'sword' ? 'swordHand' : hold === 'swordRear' ? 'swordHandRear' : undefined;
      const sword = swordName && topReady(hero, swordName) ? swordName : undefined;
      const withGun = sword ?? (hold === 'pistol' || hold === 'shotgun' ? gunHand(hero, side, hold) : undefined);
      if (hold && (!withGun || hold === 'sword')) {
        ctx.save();
        grip.draw(side);
        ctx.restore();
      }
      const fist = topReady(hero, 'fistHand') ? 'fistHand' : limb('nearForearm');
      const name: PartName = withGun ?? (hold ? fist : limb(side === 'near' ? 'nearForearm' : 'farForearm'));
      drawPart(ctx, hero, name, elbow, hand, color, turned(side));
      if (side === 'far') farFist = { name, elbow, hand, shoulder };
      else nearFist = { name, elbow, hand, shoulder };
    };
    if (under) forearm();
    drawPart(ctx, hero, upper, shoulder, elbow, color, turned(side));
    if (under && !grip?.[side]) drawJoin(ctx, hero, upper, shoulder, elbow, limb(side === 'near' ? 'nearForearm' : 'farForearm'), hand, color, turned(side));
    if (torso[side === 'near' ? 'nearShoulder' : 'farShoulder'] && torso.shoulderCap !== false) drawShoulderCap(ctx, hero, side === 'near' ? 'nearUpperArm' : 'farUpperArm', shoulder, pose, color, flip);
    if (!under) forearm();
  };
  /** A forearm again, over the head, with the elbow end of its sleeve */
  const drawForearmOver = (f: { name: PartName; elbow: Pt; hand: Pt; shoulder: Pt }, side: 'near' | 'far') => {
    const upper = limb(side === 'near' ? 'nearUpperArm' : 'farUpperArm');
    const r = torso.forearmUnder ? (HERO_PARTS[hero][upper]?.join ?? 0) * across(hero) : 0;
    drawPart(ctx, hero, f.name, f.elbow, f.hand, color, turned(side));
    if (!r) return;
    // (of the upper arm only the round end at the elbow: the rest stays behind the head)
    ctx.save();
    ctx.beginPath();
    ctx.arc(f.elbow.x, f.elbow.y, r + 0.2, 0, Math.PI * 2);
    ctx.clip();
    drawPart(ctx, hero, upper, f.shoulder, f.elbow, color, turned(side));
    drawJoin(ctx, hero, upper, f.shoulder, f.elbow, f.name, f.hand, color, turned(side));
    ctx.restore();
  };
  const torsoName = top && topReady(hero, 'topTorso') ? 'topTorso' : 'torso';
  const headName = top && topReady(hero, 'topHead') ? 'topHead' : 'head';
  const torso: HeroPart = HERO_PARTS[hero][torsoName]!;
  let nearShoulder = torso.nearShoulder ? onTorso(hero, pose, torso.nearShoulder, flip, torsoName) : pose.leftShoulder;
  // (nearArmShift: the near arm hangs from this far across the torso picture, and keeps the pose's own shape from
  // there: its elbow and hand move with it, so an arm the pose hangs straight down hangs straight down)
  let nearElbow = pose.leftElbow;
  let nearHand = pose.leftHand;
  if (torso.nearShoulder && torso.nearArmShift) {
    const to = onTorso(hero, pose, [torso.nearShoulder[0] + torso.nearArmShift[0], torso.nearShoulder[1] + torso.nearArmShift[1]], flip, torsoName);
    const dx = to.x - pose.leftShoulder.x;
    const dy = to.y - pose.leftShoulder.y;
    nearShoulder = to;
    nearElbow = { x: nearElbow.x + dx, y: nearElbow.y + dy };
    nearHand = { x: nearHand.x + dx, y: nearHand.y + dy };
  }
  const farShoulder = torso.farShoulder ? onTorso(hero, pose, torso.farShoulder, flip, torsoName) : pose.rightShoulder;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  /** One leg: its shin under or over its thigh */
  const leg = (side: 'near' | 'far', poseHip: Pt, knee0: Pt, foot0: Pt) => {
    // (a leg with its own hip on the torso keeps the pose's shape, moved over to it)
    const at = torso[side === 'near' ? 'nearHip' : 'farHip'];
    const hip = at ? onTorso(hero, pose, at, flip, torsoName) : poseHip;
    const poseKnee = { x: knee0.x + hip.x - poseHip.x, y: knee0.y + hip.y - poseHip.y };
    const poseFoot = { x: foot0.x + hip.x - poseHip.x, y: foot0.y + hip.y - poseHip.y };
    // (a rigid thigh ends where it was drawn to: the shin starts there, still pointing the pose's way)
    const thigh = limb(side === 'near' ? 'nearThigh' : 'farThigh');
    const knee = limbEnd(hero, thigh, hip, poseKnee);
    const foot = { x: poseFoot.x + knee.x - poseKnee.x, y: poseFoot.y + knee.y - poseKnee.y };
    const shinName = limb(side === 'near' ? 'nearShin' : 'farShin');
    const shin = () => drawPart(ctx, hero, shinName, knee, foot, color, turned(side));
    if (torso.shinUnder) shin();
    drawPart(ctx, hero, thigh, hip, knee, color, turned(side));
    if (torso.shinUnder) drawJoin(ctx, hero, thigh, hip, knee, shinName, foot, color, turned(side));
    if (!torso.shinUnder) shin();
  };
  // Far side first, then the torso, then the near side over it, then the head
  leg('far', pose.rightHip, pose.rightKnee, pose.rightFoot);
  if (!hide.farArm) arm('far', farShoulder, pose.rightElbow, pose.rightHand, !!torso.forearmUnder);
  // (legsUnder: the near leg goes under the torso too, so the jacket hangs over the top of the trousers)
  if (torso.legsUnder) leg('near', pose.leftHip, pose.leftKnee, pose.leftFoot);
  drawPart(ctx, hero, torsoName, pose.pelvis, pose.chest, color, flip);
  drawThighOver(ctx, hero, torsoName, pose, limb('nearThigh'), pose.leftHip, limbEnd(hero, limb('nearThigh'), pose.leftHip, pose.leftKnee), color, flip);
  grip?.onTorso?.();
  if (!torso.legsUnder) leg('near', pose.leftHip, pose.leftKnee, pose.leftFoot);
  const headAt = torso.neck ? onTorso(hero, pose, torso.neck, flip, torsoName) : pose.chest;
  const headTo = { x: pose.head.x + headAt.x - pose.chest.x, y: pose.head.y + headAt.y - pose.chest.y };
  // (headUnder: his near arm goes in front of his head: Saw Face swings his saw up past his face)
  if (torso.headUnder) drawPart(ctx, hero, headName, headAt, headTo, color, flip, true);
  if (!hide.nearArm) {
    arm('near', nearShoulder, nearElbow, nearHand, !!torso.forearmUnder);
    drawShoulderOver(ctx, hero, torsoName, pose, color, flip);
    drawShoulderSeam(ctx, hero, torsoName, pose, nearShoulder, nearElbow, color, flip);
    // (an enemy's shoulder plate, a piece of its torso, over the top of the arm: the arm comes out from under it)
    const plate = torsoName === 'topTorso' ? 'topPlate' : 'plate';
    if (topReady(hero, plate)) drawPart(ctx, hero, plate, pose.pelvis, pose.chest, color, flip);
  }
  // (the far fist again, over the near arm, cut to a circle round its grip)
  const fistOver = grip?.farFistOver;
  if (fistOver && farFist) {
    const f = farFist;
    // (the grip from the hand joint: past its hand joint a shrinking limb is drawn at its true size)
    const turn = Math.atan2(f.hand.y - f.elbow.y, f.hand.x - f.elbow.x);
    const g = heroPiecePoint(hero, f.name, f.elbow, turn, facing, 'grip');
    const h = heroPiecePoint(hero, f.name, f.elbow, turn, facing, 'hand');
    // (a drawn forearm's own fist has no grip point: its joint is the middle of the fist)
    const at = g && h ? { x: f.hand.x + g.x - h.x, y: f.hand.y + g.y - h.y } : (g ?? f.hand);
    if (at) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(at.x, at.y, fistOver, 0, Math.PI * 2);
      ctx.clip();
      // (a weapon with an 'edgeA' to 'edgeB' line, the top of Saw Face's engine: the fist shows only on its handle's
      // side of that line, so it comes up from behind the engine and closes over the handle, with no cut wrist)
      if (nearFist) {
        const n = nearFist;
        const t = Math.atan2(n.hand.y - n.elbow.y, n.hand.x - n.elbow.x);
        const ea = heroPiecePoint(hero, n.name, n.elbow, t, facing, 'edgeA');
        const eb = heroPiecePoint(hero, n.name, n.elbow, t, facing, 'edgeB');
        if (ea && eb) {
          const len = Math.hypot(eb.x - ea.x, eb.y - ea.y) || 1;
          const ux = ((eb.x - ea.x) / len) * 30;
          const uy = ((eb.y - ea.y) / len) * 30;
          const side = (at.x - ea.x) * -uy + (at.y - ea.y) * ux > 0 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(ea.x - ux, ea.y - uy);
          ctx.lineTo(eb.x + ux, eb.y + uy);
          ctx.lineTo(eb.x + ux - uy * side, eb.y + uy + ux * side);
          ctx.lineTo(ea.x - ux - uy * side, ea.y - uy + ux * side);
          ctx.closePath();
          ctx.clip();
        }
      }
      drawPart(ctx, hero, f.name, f.elbow, f.hand, color, flip);
      ctx.restore();
    }
  }
  if (grip?.farArmOver && farFist) drawPart(ctx, hero, 'nearForearm', farFist.elbow, farFist.hand, color, flip);
  // The head rides on the neck (so it meets the collar), leaning toward the head joint
  // (a torso with a 'neck' point: the head is joined on there, and turns about it as the pose's head does about its chest)
  if (!torso.headUnder) drawPart(ctx, hero, headName, headAt, headTo, color, flip, true);
  // (someone who faces you: the shoulders are behind the head, but a hand that crosses the face is in front of it)
  if (hide.front && torso.nearShoulderOver) for (const f of [farFist, nearFist]) if (f && f.hand.y < headAt.y) drawForearmOver(f, f === farFist ? 'far' : 'near');
  ctx.restore();
}

/**
 * One piece on its own, the middle of its bone at the origin and the bone along +x (a struck enemy's flying arm, leg,
 * chest or head), at the size it has on the body.
 */
export function drawHeroLoosePart(ctx: Ctx, hero: string, name: HeroPartName | TopPartName, color: string, flip: 1 | -1) {
  if (!heroSpritesReady(hero) || !HERO_PARTS[hero][name]) return false;
  const p = HERO_PARTS[hero][name]!;
  const half = (Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * across(hero) * (p.size ?? 1)) / 2;
  drawPart(ctx, hero, name, { x: -half, y: 0 }, { x: half, y: 0 }, color, flip, true);
  return true;
}

/**
 * Draws every piece of this one in this colour once, where nobody sees it: a phone's graphics chip only takes a picture
 * when it is first drawn, and all the pieces of an enemy at once, at the first blow, held up the song.
 */
export function showPiecesOnce(ctx: Ctx, hero: string, color: string) {
  for (const name of loaded.get(hero)?.images.keys() ?? []) {
    if (pictureIn(loaded.get(hero)?.images.get(name)) && HERO_PARTS[hero][name]) drawHeroLoosePart(ctx, hero, name as HeroPartName, color, 1);
  }
}

/** True if this one has the optional piece and it has loaded */
export function heroPieceReady(hero: string, name: TopPartName): boolean {
  return topReady(hero, name);
}

/** One piece at the size it has on the body, hung at `at` and turned to `angle` (an enemy's wings and tail) */
export function drawHeroPieceAt(ctx: Ctx, hero: string, name: TopPartName, at: Pt, angle: number, color: string, flip: 1 | -1) {
  drawLimb(ctx, hero, name, at, { x: at.x + Math.cos(angle), y: at.y + Math.sin(angle) }, color, flip);
}

/** One of a fighter's drawn arms on its own, out in the air, its fist at `hand` (the Scarecrow's flying arm) */
export function drawHeroLooseArm(ctx: Ctx, hero: string, shoulder: Pt, elbow: Pt, hand: Pt, color: string, facing: 1 | -1) {
  const parts = HERO_PARTS[hero];
  const back = (from: Pt, to: Pt, name: 'nearUpperArm' | 'nearForearm') => {
    const p = parts[name];
    const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * across(hero);
    const d = Math.hypot(from.x - to.x, from.y - to.y) || 1;
    return { x: to.x + ((from.x - to.x) / d) * len, y: to.y + ((from.y - to.y) / d) * len };
  };
  const e = back(elbow, hand, 'nearForearm');
  const s = back({ x: e.x + shoulder.x - elbow.x, y: e.y + shoulder.y - elbow.y }, e, 'nearUpperArm');
  drawPart(ctx, hero, 'nearForearm', e, hand, color, facing);
  drawPart(ctx, hero, 'nearUpperArm', s, e, color, facing);
}

/** The hand piece with this gun in it for this side, if the fighter has one and it has loaded */
function gunHand(hero: string, side: 'near' | 'far', gun: 'pistol' | 'shotgun'): HandPartName | undefined {
  if (gun === 'shotgun') return topReady(hero, 'shotgunHand') ? 'shotgunHand' : undefined;
  if (side === 'far' && topReady(hero, 'pistolHandFar')) return 'pistolHandFar';
  return topReady(hero, 'pistolHand') ? 'pistolHand' : undefined;
}

/**
 * Where the gun in this hand fires from, in the world (the barrel's end in the hand piece), or undefined if the
 * fighter has no hand piece with that gun in it. Matches drawLimb: past the hand joint a part is drawn at its true size.
 */
export function heroGunMuzzle(hero: string, pose: SkeletonPose, facing: 1 | -1, side: 'near' | 'far', gun: 'pistol' | 'shotgun'): Pt | undefined {
  if (!heroSpritesReady(hero)) return undefined;
  const name = gunHand(hero, side, gun);
  const p = name ? HERO_PARTS[hero][name] : undefined;
  if (!name || !p?.muzzle) return undefined;
  const A = side === 'near' ? pose.leftElbow : pose.rightElbow;
  const B = side === 'near' ? pose.leftHand : pose.rightHand;
  const wide = across(hero);
  const phi = Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]);
  const len = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
  const dx = p.muzzle[0] - p.a[0];
  const dy = p.muzzle[1] - p.a[1];
  const u = dx * Math.cos(phi) + dy * Math.sin(phi);
  const v = (-dx * Math.sin(phi) + dy * Math.cos(phi)) * (facing > 0 ? 1 : -1) * (p.mirror ? -1 : 1);
  const th = Math.atan2(B.y - A.y, B.x - A.x);
  const along = (u - len) * wide;
  const out = v * wide;
  return { x: B.x + Math.cos(th) * along - Math.sin(th) * out, y: B.y + Math.sin(th) * along + Math.cos(th) * out };
}
