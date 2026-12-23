import { describe, expect, it } from 'vitest';
import { DEBRIS_GRAVITY, knockedOverPose, shatterEnemy, stepDebris } from '../game/debrisPhysics';
import { enemyPose } from '../game/enemyMotion';
import { type ENEMY_ART, ENEMY_SETS, enemySetArt, FALLS_WHOLE } from '../game/enemyStyles';
import { HERO_PARTS } from '../game/heroParts';
import { enemySkeleton } from './enemySprites';

const drawn = Object.values<typeof ENEMY_ART>(ENEMY_SETS).flatMap((set) => Object.values(set).flatMap((tiers) => Object.values(tiers)));

/** A repeatable random source */
const seeded = () => {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const shatter = (art: string | undefined, style: 'run' | 'robot' | 'handstand' = 'run', facing = -1, power = 1) => {
  let id = 0;
  return shatterEnemy(
    { x: 0, pose: enemyPose(style, 0.5, 'heavy'), facing, scale: 1.15, color: '#ff1744', accent: '#ff8a80', art, hasBlade: false, power, extraShards: 0, random: seeded() },
    () => id++
  );
};

describe('enemies drawn from pictures', () => {
  it('has every piece for each of them, and a head and chest seen from the front', () => {
    expect(drawn).toContain('titan');
    for (const who of drawn) {
      const parts = HERO_PARTS[who!];
      expect(parts, who).toBeDefined();
      expect(parts.topHead, who).toBeDefined();
      expect(parts.topTorso, who).toBeDefined();
      // (a machine's shoulder plate, over the top of the arm: a piece of the chest, so it shares the chest's joints)
      if (enemySetArt('machines').includes(who!))
      for (const [plate, chest] of [[parts.plate, parts.torso], [parts.topPlate, parts.topTorso]] as const) {
        expect(plate, who).toBeDefined();
        const length = (p: { a: readonly number[]; b: readonly number[] }) => Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]);
        expect(Math.abs(length(plate!) - length(chest!)), who).toBeLessThan(0.5);
      }
      // (from the front each leg has its own hip, one on each side of the body)
      expect(parts.topTorso!.nearHip![0]).toBeGreaterThan(parts.topTorso!.farHip![0]);
      expect(parts.topTorso!.nearShoulder![0]).toBeGreaterThan(parts.topTorso!.farShoulder![0]);
    }
  });

  it("puts the enemy's front side on the fighters' near side", () => {
    const p = enemyPose('run', 0.5, 'heavy');
    const s = enemySkeleton(p);
    expect(s.leftHand).toEqual(p.frontHand);
    expect(s.rightFoot).toEqual(p.backFoot);
    expect(s.leftHip).toEqual(p.pelvis);
  });

  it('breaks into its own head, chest, arms and legs', () => {
    const parts = shatter('titan').flatMap((p) => (p.art ? [p.art.part] : []));
    expect(parts.sort()).toEqual(['head', 'nearForearm', 'nearForearm', 'nearShin', 'nearShin', 'nearThigh', 'nearThigh', 'nearUpperArm', 'nearUpperArm', 'torso']);
    // The front ones when it was facing the player
    expect(shatter('titan', 'robot').flatMap((p) => (p.art ? [p.art.part] : []))).toEqual(expect.arrayContaining(['topHead', 'topTorso']));
    expect(shatter('titan', 'run', 1).find((p) => p.art)!.art!.flip).toBe(1);
    expect(shatter('titan', 'run', -1).find((p) => p.art)!.art!.flip).toBe(-1);
  });

  it('has its head on: the neck and the shoulders are places on the chest', () => {
    for (const who of drawn)
      for (const name of ['torso', 'topTorso'] as const) {
        const chest = HERO_PARTS[who!][name]!;
        for (const joint of ['neck', 'nearShoulder', 'farShoulder'] as const) {
          const [x, y] = chest[joint]!;
          expect(x > 0 && x < chest.w && y > 0 && y < chest.h, `${who} ${name} ${joint}`).toBe(true);
        }
        // The neck is at the top, between the shoulders
        expect(chest.neck![1], `${who} ${name}`).toBeLessThan(chest.h * 0.35);
      }
  });

  it('knocks a person over in one piece, flat on the back', () => {
    for (const who of FALLS_WHOLE)
    for (const style of ['run', 'robot', 'handstand'] as const)
      for (const facing of [1, -1])
        for (const power of [0.9, 1.35, 2.4]) {
          const pieces = shatter(who, style, facing, power);
          const says = `${who} ${style} ${facing} ${power}`;
          // (no arm, leg or head on its own)
          expect(pieces.filter((p) => ['body', 'head', 'torso', 'limb', 'weapon'].includes(p.role)).map((p) => p.role), says).toEqual(['body']);
          expect(pieces.some((p) => !['body', 'shard'].includes(p.role)), `${says}: loses something of its own`).toBe(true);
          expect(pieces.some((p) => p.art), says).toBe(false);
          const [body] = pieces;
          expect(pieces.length, says).toBeGreaterThan(6);
          expect(Math.sign(body.vx), says).toBe(-facing);
          for (let t = 0; t < 1.3; t += 1 / 60) stepDebris(pieces, { floorY: 68, pitHalfWidth: 0, beltSpeed: 0, gravity: DEBRIS_GRAVITY }, 1 / 60);
          // Lying down, face up: the way it faces is a quarter turn round from its head
          expect(Math.abs(Math.sin(body.angle)), says).toBeLessThan(0.12);
          expect(Math.sin(body.angle + (body.body!.flip * Math.PI) / 2), says).toBeLessThan(-0.9);
          expect(body.y + body.radius, says).toBeLessThan(69);
        }
  });

  it('rides the belt lying down and fades before the pit, at the speed of every song: nobody stands up again', () => {
    for (const bpm of [120, 141, 160, 197, 200])
      for (const who of FALLS_WHOLE)
        for (const facing of [1, -1])
          for (const power of [0.9, 1.6, 2.4]) {
            const pieces = shatter(who, 'run', facing, power);
            const body = pieces[0];
            body.x = facing * -75;
            const says = `${who} ${facing} ${power} at ${bpm} BPM`;
            let lying = false;
            let t = 0;
            for (; pieces.includes(body) && t < 8; t += 1 / 60) {
              stepDebris(pieces, { floorY: 68, pitHalfWidth: 44, beltSpeed: (220 * bpm) / 120, gravity: DEBRIS_GRAVITY, halfWidth: 260 }, 1 / 60);
              const flat = Math.abs(Math.sin(body.angle)) < 0.2;
              if (flat && body.y + body.radius > 64) lying = true;
              // Once down it stays down, and what is left of it at the pit cannot be seen
              if (lying && body.alpha > 0.1) expect(flat, `${says} after ${t.toFixed(2)} s`).toBe(true);
              if (Math.abs(body.x) < 44) expect(body.alpha, says).toBeLessThan(0.1);
            }
            expect(pieces, says).not.toContain(body);
            expect(t, says).toBeLessThan(5);
          }
  });

  it('breaks a skeleton pirate into its bones, and gold coins fly out', () => {
    for (const who of enemySetArt('pirates')) {
      const pieces = shatter(who, 'robot');
      const parts = pieces.flatMap((p) => (p.art ? [p.art.part] : []));
      expect(parts, who).toEqual(expect.arrayContaining(['topHead', 'topTorso', 'nearUpperArm', 'nearForearm', 'nearThigh', 'nearShin']));
      expect(pieces.filter((p) => p.role === 'coin').length, who).toBe(5);
      expect(pieces.some((p) => p.role === 'body'), who).toBe(false);
    }
    // (and none out of a machine)
    expect(shatter('titan').some((p) => p.role === 'coin')).toBe(false);
  });

  it('leaves only smoke, a log in its colour and throwing stars where a ninja stood', () => {
    for (const who of enemySetArt('ninjas'))
      for (const facing of [1, -1])
        for (const power of [0.9, 2.4]) {
          const pieces = shatter(who, 'run', facing, power);
          const says = `${who} ${facing} ${power}`;
          expect(pieces.some((p) => p.art || p.body), says).toBe(false);
          const logs = pieces.filter((p) => p.role === 'log');
          expect(logs.map((p) => p.accent), says).toEqual(['#ff1744']);
          expect(Math.sign(logs[0].vx), says).toBe(-facing);
          expect(pieces.filter((p) => p.role === 'star').length, says).toBe(4);
          // The smoke hangs where he was, and is gone before the next enemy gets there
          const smoke = pieces.filter((p) => p.role === 'smoke');
          expect(smoke.length, says).toBeGreaterThan(4);
          for (let t = 0; t < 0.55; t += 1 / 60) {
            stepDebris(pieces, { floorY: 68, pitHalfWidth: 0, beltSpeed: 0, gravity: DEBRIS_GRAVITY }, 1 / 60);
            for (const p of smoke) expect(Math.abs(p.x) < 60 && p.radius >= 0, says).toBe(true);
          }
          expect(pieces.some((p) => p.role === 'smoke'), says).toBe(false);
          expect(pieces, says).toContain(logs[0]);
        }
  });

  it('starts to fall from the pose it was hit in, and ends limp', () => {
    const body = shatter('granny')[0].body!;
    expect(knockedOverPose(body, 0)).toEqual(body.from);
    expect(knockedOverPose(body, 1).frontHand).toEqual(body.limp.frontHand);
    expect(knockedOverPose(shatter('granny', 'robot')[0].body!, 1).facingCamera).toBe(true);
  });

  it('loses its wings or its tail when it breaks', () => {
    const loose = (art: string) => shatter(art).flatMap((p) => (p.art && (p.art.part === 'wing' || p.art.part === 'tail') ? [p] : []));
    expect(loose('seraph').map((p) => p.art!.part)).toEqual(['wing', 'wing']);
    expect(loose('wraith')).toHaveLength(2);
    expect(loose('ronin').map((p) => p.art!.part)).toEqual(['tail']);
    // (facing left, they start behind it, on the right)
    for (const p of [...loose('seraph'), ...loose('ronin')]) expect(p.x).toBeGreaterThan(0);
  });

  it('breaks a fighter (the Shadow Fighter) into pieces that fighter has', () => {
    for (const style of ['run', 'robot'] as const) for (const p of shatter('dragon', style)) if (p.art) expect(HERO_PARTS.dragon[p.art.part], p.art.part).toBeDefined();
  });

  it('flies apart the same way with pictures as with sticks', () => {
    const sticks = shatter(undefined);
    const pieces = shatter('titan');
    expect(sticks.some((p) => p.art)).toBe(false);
    expect(pieces.map((p) => [p.role, p.mass, p.radius])).toEqual(sticks.map((p) => [p.role, p.mass, p.radius]));
    pieces.forEach((p, i) => {
      expect(p.vx).toBeCloseTo(sticks[i].vx, 6);
      expect(p.vy).toBeCloseTo(sticks[i].vy, 6);
    });
  });
});
