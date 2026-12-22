import { describe, expect, it } from 'vitest';
import { shatterEnemy } from '../game/debrisPhysics';
import { enemyPose } from '../game/enemyMotion';
import { ENEMY_ART } from '../game/enemyStyles';
import { HERO_PARTS } from '../game/heroParts';
import { enemySkeleton } from './enemySprites';

const drawn = Object.values(ENEMY_ART).flatMap((tiers) => Object.values(tiers));

/** A repeatable random source */
const seeded = () => {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const shatter = (art: string | undefined, style: 'run' | 'robot' = 'run', facing = -1) => {
  let id = 0;
  return shatterEnemy(
    { x: 0, pose: enemyPose(style, 0.5, 'heavy'), facing, scale: 1.15, color: '#ff1744', accent: '#ff8a80', art, hasBlade: false, power: 1, extraShards: 0, random: seeded() },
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
      // (its shoulder plate, over the top of the arm: a piece of the chest, so it shares the chest's joints)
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
