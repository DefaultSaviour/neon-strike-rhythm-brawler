import { describe, expect, it } from 'vitest';
import { AttackMove, Point2D, SkeletonPose } from '../types/game';
import { ATTACK_MOVES, getMoveForCombo, getOrientedPose, orientEffectOnly } from './animations';
import { LIMB } from './enemyMotion';
import { DEFAULT_HERO, getHero, HEROES } from './heroes';
import { EMPTY_STATS, isHeroUnlocked } from './heroUnlocks';
import { keyToPlayerPose, safeFold } from './heroMoves/poseBuilder';
import { SAW_FACE_POSE_EDITS } from './heroMoves/sawFacePoses';
import { COMBO_SNAP_SEC, comboDuration, comboFrame, STILL_DRIFT } from './combo';
import { katanaTip, muzzlePoint, postEnds } from '../components/fighterArt';

const dist = (a: Point2D, b: Point2D) => Math.hypot(a.x - b.x, a.y - b.y);
const dragon = getHero('dragon');

function expectSolidLimbs(p: SkeletonPose) {
  expect(dist(p.leftShoulder, p.leftElbow)).toBeCloseTo(LIMB.upperArm, 3);
  expect(dist(p.leftElbow, p.leftHand)).toBeCloseTo(LIMB.forearm, 3);
  expect(dist(p.rightShoulder, p.rightElbow)).toBeCloseTo(LIMB.upperArm, 3);
  expect(dist(p.rightElbow, p.rightHand)).toBeCloseTo(LIMB.forearm, 3);
  expect(dist(p.pelvis, p.leftKnee)).toBeCloseTo(LIMB.thigh, 3);
  expect(dist(p.leftKnee, p.leftFoot)).toBeCloseTo(LIMB.shin, 3);
  expect(dist(p.pelvis, p.rightKnee)).toBeCloseTo(LIMB.thigh, 3);
  expect(dist(p.rightKnee, p.rightFoot)).toBeCloseTo(LIMB.shin, 3);
}

describe('heroes', () => {
  it('every hero has a unique id and name, a stance and moves', () => {
    expect(new Set(HEROES.map((h) => h.id)).size).toBe(HEROES.length);
    expect(new Set(HEROES.map((h) => h.label)).size).toBe(HEROES.length);
    for (const h of HEROES) {
      expect(h.moves.length).toBeGreaterThan(0);
      expect(h.idlePose.head).toBeDefined();
    }
  });

  it('every hero has a short one-line tagline for their card', () => {
    for (const h of HEROES) {
      expect(h.tagline.length, h.id).toBeGreaterThan(0);
      expect(h.tagline.length, h.id).toBeLessThanOrEqual(30);
    }
    expect(getHero('bride').tagline).toBe('The Bride deserves her revenge');
  });

  it('move ids are unique across all heroes', () => {
    const ids = HEROES.flatMap((h) => h.moves.map((m) => m.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('unknown or missing hero ids fall back to the default hero', () => {
    expect(getHero('not-a-hero').id).toBe(DEFAULT_HERO);
    expect(getHero(undefined).id).toBe(DEFAULT_HERO);
  });

  it('with no hero given, the original move list is still the default', () => {
    expect(getMoveForCombo(0, 0)).toBe(ATTACK_MOVES[0]);
  });
});

describe('The Neon Striker', () => {
  const striker = getHero('striker');
  const keysOf = (m: AttackMove) => m.sequence!.map(keyToPlayerPose);

  it('has 21 moves spread over the 5 combo tiers (5, 5, 4, 4, 3), all combos with different names', () => {
    expect([1, 2, 3, 4, 5].map((t) => striker.moves.filter((m) => m.tier === t).length)).toEqual([5, 5, 4, 4, 3]);
    expect(new Set(striker.moves.map((m) => m.name)).size).toBe(21);
    for (const m of striker.moves) expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps every move simple: 2 or 3 big poses, 4 for a finisher', () => {
    for (const m of striker.moves) {
      const poses = m.sequence!.filter((k) => !k.hold).length;
      expect(poses).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
    }
  });

  it('jumping moves really leave the ground', () => {
    const lowestFoot = (name: string) => {
      const p = keyToPlayerPose(striker.moves.find((m) => m.name === name)!.sequence![0]);
      return Math.max(p.leftFoot.y, p.rightFoot.y);
    };
    for (const name of ['Flying Knee', 'Rocket Punch', 'Dropkick', 'Tornado Kick', 'Scissor Cleave']) expect(lowestFoot(name)).toBeLessThan(60);
  });

  it('every pose keeps its limbs solid and stays above the floor', () => {
    for (const m of striker.moves) {
      for (const p of keysOf(m)) {
        expectSolidLimbs(p);
        for (const pt of [p.leftFoot, p.rightFoot, p.leftKnee, p.rightKnee, p.leftHand, p.rightHand, p.head]) {
          expect(pt.y).toBeLessThanOrEqual(68.001);
        }
      }
    }
  });

  it('the first keyframe is the hit, with a trail, and the hips never drift far from his spot', () => {
    for (const m of striker.moves) {
      expect(m.sequence![0].trail).toBeDefined();
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x)).toBeLessThanOrEqual(12);
    }
  });

  it('every move ends down on the floor (standing, kneeling or in the splits), so the pose can be held', () => {
    for (const m of striker.moves) {
      const last = keysOf(m).at(-1)!;
      expect(Math.max(last.leftFoot.y, last.rightFoot.y)).toBeGreaterThan(64);
    }
  });

  it('no two moves end in the same pose', () => {
    const ends = striker.moves.map((m) => keysOf(m).at(-1)!);
    const gap = (a: SkeletonPose, b: SkeletonPose) =>
      dist(a.head, b.head) + dist(a.leftHand, b.leftHand) + dist(a.rightHand, b.rightHand) + dist(a.leftFoot, b.leftFoot) + dist(a.rightFoot, b.rightFoot);
    for (let i = 0; i < ends.length; i++) {
      for (let j = i + 1; j < ends.length; j++) expect(gap(ends[i], ends[j]), `${striker.moves[i].name} vs ${striker.moves[j].name}`).toBeGreaterThan(40);
    }
  });

  it('goes big: he gets upside down, does the splits, and jumps high', () => {
    const key = (name: string, i: number) => keyToPlayerPose(striker.moves.find((m) => m.name === name)!.sequence!.filter((k) => !k.hold)[i]);
    // Upside down: the head is below the hips
    for (const [name, i] of [['Cartwheel Kick', 0], ['Flash Kick', 1], ['Dragon Whip', 1], ['Omega Burst', 2]] as const) {
      const p = key(name, i);
      expect(p.head.y, name).toBeGreaterThan(p.pelvis.y);
    }
    // The splits: feet far apart, hips nearly on the floor
    const split = key('Axe Kick', 1);
    expect(Math.abs(split.leftFoot.x - split.rightFoot.x)).toBeGreaterThan(110);
    expect(split.pelvis.y).toBeGreaterThan(55);
    // A high jump: both feet well clear of the floor
    const star = key('Thunder Palm', 1);
    expect(Math.max(star.leftFoot.y, star.rightFoot.y)).toBeLessThan(40);
  });

  it('stays in the last pose of a move, then recovers to the stance when the hold runs out', () => {
    expect(striker.holdsPose).toBe(true);
    const keys = striker.moves[0].sequence!;
    const rest = striker.idlePose;
    const same = (p: SkeletonPose) => p;
    const hold = 1;
    const end = comboDuration(keys) - 0.14; // when the last keyframe is reached
    const last = keyToPlayerPose(keys.at(-1)!);

    const held = comboFrame(end + 0.5, rest, keys, rest, 16, same, hold);
    expect(held.held).toBe(true);
    expect(held.pose.rightHand).toEqual(last.rightHand);
    expect(held.pose.bladeSlash).toBeUndefined(); // the hit effect is over
    expect(held.lungeX).toBe(0); // he has stepped back to his spot

    const after = comboFrame(end + hold + 0.14, rest, keys, rest, 16, same, hold);
    expect(after.held).toBeFalsy();
    expect(after.pose.rightHand.x).toBeCloseTo(rest.rightHand.x, 3);

    // Without a hold (every other hero) he recovers straight away
    const noHold = comboFrame(end + 0.14, rest, keys, rest, 16, same);
    expect(noHold.pose.rightHand.x).toBeCloseTo(rest.rightHand.x, 3);
  });
});

describe('The Little Dragon', () => {
  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(dragon.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => dragon.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(dragon.moves.map((m) => m.name)).size).toBe(25);
  });

  it('in tier 4 he stands on one leg: the rear foot stays planted and the lead foot never touches the floor', () => {
    const tier4 = dragon.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      for (const k of m.sequence!) {
        expect(k.pose.backFoot.y, m.name).toBeCloseTo(68, 3);
        expect(k.pose.frontFoot.y, m.name).toBeLessThan(56);
        expect(Math.abs(k.pose.pelvis.x)).toBeLessThanOrEqual(12);
      }
      // Every hit in the tier comes from that one raised leg
      for (const k of m.sequence!.filter((key) => key.trail)) {
        expect(dist(k.trail!.end, k.pose.frontFoot)).toBeLessThan(30);
      }
    }
  });

  it('waits on one leg between tier 4 attacks, knee raised, and only in tier 4', () => {
    const rest = dragon.moves.find((m) => m.tier === 4)!.restPose!;
    expect(Math.max(rest.leftFoot.y, rest.rightFoot.y)).toBeCloseTo(68, 3);
    expect(Math.min(rest.leftFoot.y, rest.rightFoot.y)).toBeLessThan(56);
    expect(Math.min(rest.leftKnee.y, rest.rightKnee.y)).toBeLessThan(rest.pelvis.y); // the knee is up above the hip
    for (const m of dragon.moves) expect(!!m.restPose).toBe(m.tier === 4);
  });

  it('the one leg kicks high, low, straight out and behind him', () => {
    const hit = (name: string, i = 0) => dragon.moves.find((m) => m.name === name)!.sequence!.filter((k) => !k.hold)[i].pose;
    expect(hit('High and Low').frontFoot.y).toBeLessThan(hit('High and Low').chest.y); // head height
    expect(hit('High and Low', 1).frontFoot.y).toBeGreaterThan(hit('High and Low', 1).pelvis.y + 25); // shin height
    const side = hit('Side Thrust');
    expect(Math.abs(side.frontFoot.y - side.pelvis.y)).toBeLessThan(8); // straight out from the hip
    const mule = hit('Mule Kick');
    expect(mule.head.x).toBeLessThan(mule.pelvis.x - 20); // folded right over, away from the enemy
    const up = hit('Three and Hold', 2);
    expect(up.frontFoot.y).toBeLessThan(up.head.y); // the foot ends above his own head
  });

  it('holds the last pose of each move, so every move ends with a foot on the floor', () => {
    expect(dragon.holdsPose).toBe(true);
    for (const m of dragon.moves) {
      const last = m.sequence!.at(-1)!.pose;
      expect(Math.max(last.frontFoot.y, last.backFoot.y), m.name).toBeGreaterThan(60);
    }
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [dragon.idlePose, ...dragon.moves.flatMap((m) => [m.pose, ...(m.sequence ?? []).map((k) => keyToPlayerPose(k))])];
    expect(poses.length).toBeGreaterThan(60);
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, with a trail', () => {
    for (const m of dragon.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash).toEqual(m.sequence![0].trail);
      for (const k of m.sequence!.slice(1)) expect(k.ms).toBeGreaterThan(0);
    }
    // Plenty of real multi-hit combos, not just single blows.
    const multiHit = dragon.moves.filter((m) => m.sequence!.filter((k) => k.trail).length >= 3);
    expect(multiHit.length).toBeGreaterThanOrEqual(8);
  });

  it('jumping moves really leave the ground', () => {
    const airborneHit = ['Hurricane Kick', 'Bicycle Kick', 'Tiger Knee', 'Scissor Takedown', 'Final Dragon'];
    expect(dragon.moves.filter((m) => airborneHit.includes(m.name))).toHaveLength(airborneHit.length);
    for (const name of airborneHit) {
      const k = dragon.moves.find((m) => m.name === name)!.sequence![0];
      expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y)).toBeLessThan(64);
    }
    // The uppercut starts on the ground and launches into the air.
    const up = dragon.moves.find((m) => m.name === 'Rising Dragon Uppercut')!.sequence!;
    expect(up[0].pose.frontFoot.y).toBeCloseTo(68, 3);
    expect(Math.max(up[1].pose.frontFoot.y, up[1].pose.backFoot.y)).toBeLessThan(64);
  });

  it('the nunchaku come out for the nunchaku combo only', () => {
    const withProp = dragon.moves.filter((m) => m.sequence!.some((k) => k.prop));
    expect(withProp.map((m) => m.name)).toEqual(['Nunchaku Fury']);
    expect(withProp[0].pose.prop).toBe('nunchaku');
    expect(withProp[0].sequence!.every((k) => k.prop === 'nunchaku')).toBe(true);
  });

  it('strikes land toward the enemy (in front of the body)', () => {
    for (const m of dragon.moves) {
      expect(m.pose.bladeSlash!.end.x).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('facing left mirrors the pose and keeps the nunchaku', () => {
    const m = dragon.moves.find((x) => x.pose.prop)!;
    expect(m).toBeDefined();
    const left = getOrientedPose(m.pose, 'left');
    expect(left.prop).toBe('nunchaku');
    expect(left.bladeSlash!.end.x).toBeCloseTo(-m.pose.bladeSlash!.end.x, 6);
  });
});

describe('Baba Yaga', () => {
  const baba = getHero('babaYaga');
  const allKeys = baba.moves.flatMap((m) => m.sequence!);

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(baba.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => baba.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(baba.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [baba.idlePose, ...baba.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('holds every hit for a beat, and holds the final pose before recovering', () => {
    for (const m of baba.moves) {
      const seq = m.sequence!;
      seq.forEach((k, i) => {
        if (!k.trail || k.hold || i === seq.length - 1) return;
        expect(seq[i + 1].pose).toEqual(k.pose);
        expect(seq[i + 1].hold).toBe(true);
        // The hit's effect carries on through the hold
        expect(seq[i + 1].trail).toEqual(k.trail);
      });
      const [before, last] = seq.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of baba.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x).toBeGreaterThan(m.pose.pelvis.x);
      for (const k of m.sequence!.slice(1)) expect(k.ms).toBeGreaterThan(0);
    }
  });

  it('keeps every move simple: a few big poses and at most two shots (finishers a little more)', () => {
    for (const m of baba.moves) {
      const finisher = m.tier === 5;
      // Holds repeat the pose before them; only count the real poses.
      const poses = m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));
      expect(poses.length).toBeLessThanOrEqual(finisher ? 4 : 3);
      expect(m.sequence!.filter((k) => k.shot && !k.hold).length).toBeLessThanOrEqual(finisher ? 3 : 2);
    }
  });

  it('always has a weapon in hand, and holds the pistol two-handed at the chest when idle', () => {
    expect(allKeys.every((k) => k.prop)).toBe(true);
    const idle = baba.idlePose;
    expect(idle.prop).toBe('pistol');
    expect(dist(idle.leftHand, idle.rightHand)).toBeLessThan(6);
    expect(idle.leftHand.x).toBeGreaterThan(idle.chest.x);
  });

  it('shots only fire with a trail (the bullet streak), and only on guns', () => {
    const shots = allKeys.filter((k) => k.shot);
    expect(shots.length).toBeGreaterThan(15);
    for (const k of shots) {
      expect(k.trail).toBeDefined();
      expect(['pistol', 'pistols', 'shotgun']).toContain(k.prop);
    }
    // ...and the kicks, elbows and the pencil never do
    expect(allKeys.filter((k) => k.prop === 'pencil').some((k) => k.shot)).toBe(false);
  });

  it('the muzzle flash sits at the end of the gun that is firing', () => {
    const dual = baba.moves.find((m) => m.name === 'Dual Pistols')!.sequence!.filter((k) => k.shot && !k.hold).map((k) => keyToPlayerPose(k));
    // Lead hand fires first, then the rear hand
    expect(dist(muzzlePoint(dual[0], 1)!, dual[0].leftHand)).toBeCloseTo(18, 3);
    expect(dist(muzzlePoint(dual[1], 1)!, dual[1].rightHand)).toBeCloseTo(18, 3);
    const blast = keyToPlayerPose(baba.moves.find((m) => m.name === 'Shotgun Blast')!.sequence![0]);
    expect(dist(muzzlePoint(blast, 1)!, blast.leftHand)).toBeCloseTo(32, 3);
    expect(muzzlePoint(baba.idlePose, 1)).toBeUndefined();
  });

  it('the shotgun, dual pistols and pencil come out for their own moves', () => {
    const using = (prop: string) => baba.moves.filter((m) => m.sequence!.some((k) => k.prop === prop)).map((m) => m.name);
    expect(using('shotgun')).toEqual(['Shotgun Blast', 'Shotgun Pump Combo']);
    expect(using('pencil')).toEqual(['Pencil Strike']);
    expect(using('pistols')).toEqual(['Dual Pistols', 'Gun-Kata Spin', 'Left, Right', 'High and Low', 'Under the Arm', 'Mark and Sky', 'Baba Yaga']);
  });

  it('the wall run really leaves the ground', () => {
    const k = baba.moves.find((m) => m.name === 'Wall Run Shot')!.sequence![0];
    expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y)).toBeLessThan(64);
  });

  it('facing left mirrors the shot and keeps the gun', () => {
    const m = baba.moves.find((x) => x.name === 'Double Tap')!;
    const left = getOrientedPose(m.pose, 'left');
    expect(left.prop).toBe('pistol');
    expect(left.shot).toBe('lead');
    expect(muzzlePoint(left, -1)!.x).toBeCloseTo(-muzzlePoint(m.pose, 1)!.x, 6);
  });

  it('the flash stops when the combo recovers to the stance', () => {
    const m = baba.moves.find((x) => x.name === 'Quick Draw')!;
    const end = comboFrame(comboDuration(m.sequence!) - 0.01, baba.idlePose, m.sequence!, baba.idlePose, 0, (p) => p);
    expect(end.pose.shot).toBeFalsy();
  });

  it('in tier 4 both guns are out and his feet never move: same feet and hips in every pose, only the arms change', () => {
    const tier4 = baba.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    const rest = tier4[0].restPose!;
    const poses = tier4.flatMap((m) => m.sequence!.map((k) => keyToPlayerPose(k)));
    for (const p of [rest, ...poses]) {
      expect(p.leftFoot).toEqual(rest.leftFoot);
      expect(p.rightFoot).toEqual(rest.rightFoot);
      expect(p.pelvis).toEqual(rest.pelvis);
      expect(p.chest).toEqual(rest.chest);
      expect(p.prop).toBe('pistols');
    }
    // And the arms really do move: every pose in a move has its hands somewhere new
    for (const m of tier4) {
      const real = m.sequence!.filter((k) => !k.hold).map((k) => k.pose);
      for (let i = 1; i < real.length; i++) {
        expect(dist(real[i].frontHand, real[i - 1].frontHand) + dist(real[i].backHand, real[i - 1].backHand), m.name).toBeGreaterThan(30);
      }
    }
  });

  it('in tier 4 every pose fires, and both guns get used in each move', () => {
    for (const m of baba.moves.filter((mv) => mv.tier === 4)) {
      const real = m.sequence!.filter((k) => !k.hold);
      expect(real.every((k) => !!k.shot && !!k.trail), m.name).toBe(true);
      expect(new Set(real.map((k) => k.shot)).size, m.name).toBe(2);
    }
  });

  it('waits with the guns crossed on his chest between tier 4 attacks, and only in tier 4', () => {
    const rest = baba.moves.find((m) => m.tier === 4)!.restPose!;
    for (const hand of [rest.leftHand, rest.rightHand]) {
      expect(dist(hand, rest.chest)).toBeLessThan(16);
    }
    for (const m of baba.moves) expect(!!m.restPose).toBe(m.tier === 4);
  });

  it('holds the last pose of each move, so every move ends with a foot on the floor', () => {
    expect(baba.holdsPose).toBe(true);
    for (const m of baba.moves) {
      const last = m.sequence!.at(-1)!.pose;
      expect(Math.max(last.frontFoot.y, last.backFoot.y), m.name).toBeGreaterThan(60);
    }
  });
});

describe('The One', () => {
  const one = getHero('theOne');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 21 moves spread over the 5 combo tiers (5, 5, 4, 4, 3), all with different names', () => {
    expect(one.moves).toHaveLength(21);
    const perTier = [1, 2, 3, 4, 5].map((t) => one.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 4, 4, 3]);
    expect(new Set(one.moves.map((m) => m.name)).size).toBe(21);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [one.idlePose, ...one.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of one.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x).toBeGreaterThan(m.pose.pelvis.x);
      for (const k of m.sequence!.slice(1)) expect(k.ms).toBeGreaterThan(0);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of one.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of one.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x)).toBeLessThanOrEqual(12);
    }
  });

  it('the tier 4 moves float: he stays off the floor for the whole combo', () => {
    const floating = one.moves.filter((m) => m.tier === 4);
    expect(floating).toHaveLength(4);
    for (const m of floating) {
      for (const k of m.sequence!) expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y)).toBeLessThan(64);
    }
  });

  it('in tier 4 he sits cross-legged in the air: knees out to either side, feet tucked in under him', () => {
    for (const m of one.moves.filter((mv) => mv.tier === 4)) {
      for (const k of m.sequence!) {
        const p = k.pose;
        expect(p.frontKnee.x - p.pelvis.x).toBeGreaterThan(25);
        expect(p.pelvis.x - p.backKnee.x).toBeGreaterThan(25);
        expect(Math.abs(p.frontFoot.x - p.pelvis.x)).toBeLessThan(8);
        expect(Math.abs(p.backFoot.x - p.pelvis.x)).toBeLessThan(8);
      }
    }
  });

  it('in tier 4 he sits like a monk at prayer in every keyframe: palms together at his chest, elbows out either side', () => {
    const poses = one.moves.filter((mv) => mv.tier === 4).flatMap((m) => [...m.sequence!.map((k) => k.pose)]);
    for (const p of poses) {
      expect(dist(p.frontHand, p.backHand)).toBeLessThan(3);
      expect(Math.abs(p.frontHand.x - p.pelvis.x)).toBeLessThan(3);
      expect(p.frontHand.y).toBeGreaterThan(p.chest.y); // below the collar
      expect(p.frontHand.y).toBeLessThan(p.pelvis.y); // above the lap
      expect(p.frontElbow.x).toBeGreaterThan(p.pelvis.x + 10);
      expect(p.backElbow.x).toBeLessThan(p.pelvis.x - 10);
    }
  });

  it('in tier 4 he never turns: only the hit goes over to the enemy on the left', () => {
    for (const m of one.moves) expect(!!m.still).toBe(m.tier === 4);
    const hit = one.moves.find((m) => m.tier === 4)!.pose;
    const left = orientEffectOnly(hit, 'left');
    expect(left.leftHand).toEqual(hit.leftHand);
    expect(left.leftKnee).toEqual(hit.leftKnee);
    expect(left.head).toEqual(hit.head);
    expect(left.bladeSlash!.end.x).toBeCloseTo(-hit.bladeSlash!.end.x, 6);
    expect(orientEffectOnly(hit, 'right')).toBe(hit);
  });

  it('in tier 4 the hits just appear: each is a cut in the air on the strike line, touching nothing of his', () => {
    const cuts = one.moves.filter((mv) => mv.tier === 4).map((m) => ({ name: m.name, hit: m.sequence![0] }));
    for (const { name, hit } of cuts) {
      const reach = Math.max(hit.pose.frontHand.x, hit.pose.frontKnee.x, hit.pose.frontFoot.x, hit.pose.frontElbow.x);
      const [lo, hi] = [Math.min(hit.trail!.start.x, hit.trail!.end.x), Math.max(hit.trail!.start.x, hit.trail!.end.x)];
      expect(lo, name).toBeGreaterThan(reach + 10); // a clear gap between him and the cut
      // Once he has drifted over, the cut sits across the strike line at 78
      expect(lo + STILL_DRIFT).toBeLessThanOrEqual(78);
      expect(hi + STILL_DRIFT).toBeGreaterThanOrEqual(78);
    }
    for (let i = 0; i < cuts.length; i++) {
      for (let j = i + 1; j < cuts.length; j++) {
        const [p, q] = [cuts[i].hit.trail!, cuts[j].hit.trail!];
        expect(dist(p.start, q.start) + dist(p.end, q.end)).toBeGreaterThan(30);
      }
    }
  });

  it('drifts his whole body to the side he attacks, stays there while he holds, and starts the next move from there', () => {
    const keys = one.moves.find((m) => m.tier === 4)!.sequence!;
    const rest = one.idlePose;
    const same = (p: SkeletonPose) => p;
    const end = comboDuration(keys) - 0.14;
    // Over to the right, and still there well into the hold
    const held = comboFrame(end + 0.5, rest, keys, rest, STILL_DRIFT, same, 1, { stay: true });
    expect(held.held).toBe(true);
    expect(held.lungeX).toBe(STILL_DRIFT);
    // The next attack, to the left, starts from where he is and glides across: no jump back to the middle
    const start = comboFrame(0, rest, keys, rest, -STILL_DRIFT, same, 1, { fromLunge: STILL_DRIFT, stay: true });
    expect(start.lungeX).toBe(STILL_DRIFT);
    const landed = comboFrame(COMBO_SNAP_SEC, rest, keys, rest, -STILL_DRIFT, same, 1, { fromLunge: STILL_DRIFT, stay: true });
    expect(landed.lungeX).toBeCloseTo(-STILL_DRIFT, 6);
    // He stays clear of the timing circle (its edge is at 78 - 22): his knee is the widest part of him
    const knee = Math.max(...keys.map((k) => k.pose.frontKnee.x));
    expect(knee + STILL_DRIFT).toBeLessThan(78 - 22);
  });

  it('stays sitting in the air at prayer between tier 4 attacks, and nowhere else', () => {
    const rest = one.moves.find((m) => m.tier === 4)!.restPose!;
    expect(Math.max(rest.leftFoot.y, rest.rightFoot.y)).toBeLessThan(64);
    expect(dist(rest.leftHand, rest.rightHand)).toBeLessThan(3);
    for (const m of one.moves) expect(!!m.restPose).toBe(m.tier === 4);
  });

  it('holds the last pose of each move, and no two moves in a tier end in the same pose', () => {
    expect(one.holdsPose).toBe(true);
    const gap = (a: SkeletonPose, b: SkeletonPose) =>
      dist(a.head, b.head) + dist(a.leftHand, b.leftHand) + dist(a.rightHand, b.rightHand) + dist(a.leftFoot, b.leftFoot) + dist(a.rightFoot, b.rightFoot);
    // Not tier 4: there he ends every move the same way, sitting still
    for (const tier of [1, 2, 3, 5]) {
      const moves = one.moves.filter((m) => m.tier === tier);
      const ends = moves.map((m) => keyToPlayerPose(m.sequence!.at(-1)!));
      for (let i = 0; i < ends.length; i++) {
        for (let j = i + 1; j < ends.length; j++) expect(gap(ends[i], ends[j]), `${moves[i].name} vs ${moves[j].name}`).toBeGreaterThan(20);
      }
    }
  });

  it('jumping moves really leave the ground', () => {
    for (const name of ['Wall-Run Kick', 'Corkscrew Kick', 'Flying Knee', 'Air Pirouette Kick', 'Superman Punch']) {
      const k = one.moves.find((m) => m.name === name)!.sequence![0];
      expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y)).toBeLessThan(64);
    }
  });

  it('fights bare-handed', () => {
    expect(one.moves.every((m) => m.sequence!.every((k) => !k.prop && !k.shot))).toBe(true);
  });
});

describe('Drunken Master', () => {
  const dm = getHero('drunkenMaster');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(dm.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => dm.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(dm.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [dm.idlePose, ...dm.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of dm.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of dm.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('staggers about wildly, but his hips never drift far from his spot', () => {
    for (const m of dm.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
    // ...while the upper body really does lurch: some moves lean far over each way
    const leans = dm.moves.flatMap((m) => m.sequence!.map((k) => k.pose.chest.x - k.pose.pelvis.x));
    expect(Math.max(...leans)).toBeGreaterThan(15);
    expect(Math.min(...leans)).toBeLessThan(-15);
  });

  it('never lets go of his gourd; it swings on its string and the bench comes out only for their own moves', () => {
    for (const m of dm.moves) for (const k of m.sequence!) expect(['gourd', 'gourdSwing', 'bench']).toContain(k.prop);
    const using = (prop: string) => dm.moves.filter((m) => m.sequence!.some((k) => k.prop === prop)).map((m) => m.name);
    expect(using('gourdSwing')).toEqual(['Gourd Swing Combo']);
    expect(using('bench')).toEqual(['Bench Smash']);
  });

  it('drinks from the gourd in his stance: the rear hand is up at his mouth', () => {
    const idle = dm.idlePose;
    expect(dist(idle.rightHand, idle.head)).toBeLessThan(12);
  });

  it('jumping moves really leave the ground, and he really does fall over', () => {
    for (const name of ['Lean-and-Leap', 'Drunken Monkey Climb']) {
      const k = dm.moves.find((m) => m.name === name)!.sequence![0];
      expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y)).toBeLessThan(64);
    }
    // Out cold: lying flat, head down near the floor
    const out = dm.moves.find((m) => m.name === 'Wake-Up Uppercut')!.sequence!.find((k) => k.ms >= 250)!;
    expect(out.pose.head.y).toBeGreaterThan(40);
  });

  it('in tier 4 he just falls over onto them: stiff as a plank from heels to head, heels on the floor, no step in', () => {
    const tier4 = dm.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      expect(m.planted, m.name).toBe(true);
      expect(m.restPose, m.name).toBeDefined();
      for (const k of m.sequence!) {
        const p = k.pose;
        // Tipped a long way over toward the enemy...
        const tip = (Math.atan2(p.chest.x - p.pelvis.x, p.pelvis.y - p.chest.y) * 180) / Math.PI;
        expect(tip, m.name).toBeGreaterThanOrEqual(40);
        // ...in one straight line: the back heel, hips and chest line up
        const legTip = (Math.atan2(p.pelvis.x - p.backFoot.x, p.backFoot.y - p.pelvis.y) * 180) / Math.PI;
        expect(Math.abs(legTip - tip), m.name).toBeLessThan(2);
        // Both heels on the floor, behind his spot
        expect(Math.min(p.frontFoot.y, p.backFoot.y), m.name).toBeGreaterThan(67);
        expect(Math.max(p.frontFoot.x, p.backFoot.x), m.name).toBeLessThan(-20);
      }
    }
    for (const m of dm.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('falling, his head stops short of the timing circle', () => {
    for (const m of dm.moves.filter((x) => x.tier === 4)) {
      for (const k of m.sequence!) expect(dist(k.pose.head, { x: 78, y: -2 }), m.name).toBeGreaterThan(32);
    }
  });

  it('between falls he stands bolt upright, and he still drinks on the way down in One for the Road', () => {
    const rest = dm.moves.find((m) => m.tier === 4)!.restPose!;
    expect(Math.abs(rest.chest.x - rest.pelvis.x)).toBeLessThan(8);
    for (const k of dm.moves.find((m) => m.name === 'One for the Road')!.sequence!) expect(dist(k.pose.backHand, k.pose.head)).toBeLessThan(12);
  });

  it('holds the last pose of each move, so none ends in the air', () => {
    expect(dm.holdsPose).toBe(true);
    for (const m of dm.moves) {
      const last = m.sequence!.at(-1)!.pose;
      expect(Math.max(last.frontFoot.y, last.backFoot.y, last.pelvis.y + 10), m.name).toBeGreaterThan(64);
    }
  });
});


describe('The Pro Wrestler', () => {
  const pw = getHero('proWrestler');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(pw.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => pw.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(pw.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [pw.idlePose, ...pw.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of pw.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of pw.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of pw.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('the slams are marked, and every slam drives him down toward the mat', () => {
    const slams = pw.moves.filter((m) => m.slam);
    expect(slams.length).toBeGreaterThanOrEqual(10);
    expect(slams.map((m) => m.name)).toEqual(expect.arrayContaining(['Suplex', 'Powerbomb', 'Piledriver Drop', 'Championship Finisher']));
    for (const m of slams) {
      const lowest = Math.max(...m.sequence!.map((k) => k.pose.pelvis.y));
      expect(lowest, m.name).toBeGreaterThan(30);
    }
    // The plain strikes are not slams
    expect(pw.moves.find((m) => m.name === 'Chop')!.slam).toBeFalsy();
  });

  it('lifts them overhead before the big slams', () => {
    for (const name of ['Powerbomb', 'Suplex', 'Championship Finisher']) {
      const keys = pw.moves.find((m) => m.name === name)!.sequence!;
      const highestHands = Math.min(...keys.map((k) => Math.min(k.pose.frontHand.y, k.pose.backHand.y)));
      expect(highestHands, name).toBeLessThan(keys[0].pose.head.y);
    }
  });

  it('the flat double dropkick is a finisher, and the shoulder-first Spear is mid-level', () => {
    const dropkick = pw.moves.find((m) => m.name === 'Flying Double Dropkick')!;
    expect(dropkick.tier).toBe(5);
    // Flat out in the air, both feet driving forward together
    const k = dropkick.sequence![0].pose;
    expect(Math.abs(k.frontFoot.y - k.backFoot.y)).toBeLessThan(10);
    expect(Math.min(k.frontFoot.x, k.backFoot.x)).toBeGreaterThan(k.pelvis.x + 40);
    expect(Math.abs(k.chest.y - k.pelvis.y)).toBeLessThan(12);

    const spear = pw.moves.find((m) => m.name === 'Spear')!;
    expect(spear.tier).toBe(3);
    // Bent almost flat, head driving forward, one leg kicked up behind
    const s = spear.sequence![0].pose;
    expect(s.head.x).toBeGreaterThan(s.pelvis.x + 40);
    expect(Math.min(s.frontFoot.y, s.backFoot.y)).toBeLessThan(s.pelvis.y);
  });

  it('the steel chair comes out for the chair shot only, in both hands', () => {
    const withChair = pw.moves.filter((m) => m.sequence!.some((k) => k.prop === 'chair'));
    expect(withChair.map((m) => m.name)).toEqual(['Steel Chair Shot']);
    for (const k of withChair[0].sequence!) expect(dist(k.pose.frontHand, k.pose.backHand)).toBeLessThan(14);
  });

  it('jumping moves really leave the ground', () => {
    for (const name of ['Flying Double Dropkick', 'Flying Crossbody', 'Moonsault', 'Flying Elbow from the Top Rope']) {
      const k = pw.moves.find((m) => m.name === name)!.sequence![0];
      expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y), name).toBeLessThan(64);
    }
  });

  it('in tier 4 he does nothing but elbow drops: every hit comes off the lead elbow, and he ends down on the mat on it', () => {
    const tier4 = pw.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      expect(m.slam, m.name).toBe(true);
      // Every hit effect starts from the lead elbow's arm
      for (const k of m.sequence!.filter((x) => x.trail)) {
        expect(dist(k.trail!.end, k.pose.frontElbow), m.name).toBeLessThan(22);
      }
      // He ends flat on the mat: elbow near the floor under his chest, head well below standing height
      const last = m.sequence!.at(-1)!.pose;
      expect(last.frontElbow.y, m.name).toBeGreaterThan(54);
      expect(last.pelvis.y, m.name).toBeGreaterThan(44);
      expect(last.head.y, m.name).toBeGreaterThan(10);
    }
    for (const m of pw.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('between elbow drops he stands tall with the elbow cocked up above his shoulder', () => {
    const rest = pw.moves.find((m) => m.tier === 4)!.restPose!;
    expect(rest.pelvis.y).toBeLessThan(15);
    expect(Math.min(rest.leftElbow.y, rest.rightElbow.y)).toBeLessThan(rest.chest.y);
  });

  it('holds the last pose of each move, so none ends in the air', () => {
    expect(pw.holdsPose).toBe(true);
    for (const m of pw.moves) {
      const last = m.sequence!.at(-1)!.pose;
      expect(Math.max(last.frontFoot.y, last.backFoot.y, last.pelvis.y + 14, last.frontElbow.y + 8), m.name).toBeGreaterThan(58);
    }
  });
});


describe('The White Swan', () => {
  const pb = getHero('ballerina');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(pb.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => pb.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(pb.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [pb.idlePose, ...pb.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of pb.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of pb.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from her spot: the hips stay near the centre in every keyframe', () => {
    for (const m of pb.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('her stance is the drawn pose: hands joined above her head, legs in a diamond', () => {
    const idle = pb.idlePose;
    // Hands meet, above the head (the back one a touch lower, as the player posed it)
    expect(dist(idle.leftHand, idle.rightHand)).toBeLessThan(3);
    expect(idle.leftHand.y).toBeLessThan(idle.head.y);
    // Elbows rounded out either side
    expect(Math.abs(idle.leftElbow.x - idle.rightElbow.x)).toBeGreaterThan(15);
    // Diamond legs: feet together, knees turned out wide
    expect(Math.abs(idle.leftFoot.x - idle.rightFoot.x)).toBeLessThan(10);
    expect(Math.abs(idle.leftKnee.x - idle.rightKnee.x)).toBeGreaterThan(30);
    expect(idle.leftFoot.y).toBeCloseTo(68, 0);
  });

  it('in her normal form (tiers 1-4) she never breaks the pose: hands joined overhead, only kicking', () => {
    for (const m of pb.moves.filter((x) => x.tier <= 4)) {
      for (const k of m.sequence!) {
        const p = keyToPlayerPose(k);
        expect(dist(p.leftHand, p.rightHand), m.name).toBeLessThan(3);
        expect(p.leftHand.y, m.name).toBeLessThan(p.head.y);
        // Every hit is a kick, never a punch
        if (k.trail) expect(dist(k.trail.end, p.head), m.name).toBeGreaterThan(20);
      }
      // (in tier 4 the turn itself is the hit: see the pirouettes below)
      if (m.tier === 4) continue;
      for (const k of m.sequence!.filter((x) => x.trail)) {
        const p = keyToPlayerPose(k);
        const footEnd = Math.min(dist(k.trail!.end, p.leftFoot), dist(k.trail!.end, p.rightFoot));
        expect(footEnd, m.name).toBeLessThan(30);
      }
    }
  });

  it('kicks both ways: out to the enemy, and back out the other side', () => {
    const lowTiers = pb.moves.filter((m) => m.tier <= 4).flatMap((m) => m.sequence!.filter((k) => k.trail));
    const toEnemy = lowTiers.filter((k) => k.trail!.end.x > k.pose.pelvis.x);
    const otherSide = lowTiers.filter((k) => k.trail!.end.x < k.pose.pelvis.x);
    expect(toEnemy.length).toBeGreaterThan(15);
    expect(otherSide.length).toBeGreaterThanOrEqual(4);
  });

  it('really kicks to the ceiling: the grand battements put the foot above her head', () => {
    for (const name of ['Grand Battement', 'Curtain Call']) {
      const k = pb.moves.find((m) => m.name === name)!.sequence![0].pose;
      expect(k.frontFoot.y, name).toBeLessThan(k.head.y);
    }
  });

  it('her swan-tutu finishers are the full ballet: Swan Lake opens with a flying split leap', () => {
    const jete = pb.moves.find((m) => m.name === 'Swan Lake')!.sequence![0].pose;
    expect(Math.max(jete.frontFoot.y, jete.backFoot.y)).toBeLessThan(64);
    expect(jete.frontFoot.x - jete.backFoot.x).toBeGreaterThan(100);
  });

  it('the turning steps are marked for a spin blur, and the plain kicks are not', () => {
    const spins = pb.moves.filter((m) => m.sequence!.some((k) => k.pose && keyToPlayerPose(k).spin));
    expect(spins.map((m) => m.name)).toEqual(expect.arrayContaining(['Fouetté Kick', 'Black Swan']));
    expect(spins.map((m) => m.name)).not.toContain('Grand Battement');
  });

  it('dances bare-handed', () => {
    expect(pb.moves.every((m) => m.sequence!.every((k) => !k.prop))).toBe(true);
  });

  it('in tier 4 she does nothing but pirouettes: up on one pointe, turning on the spot, and ending balanced out of the turn', () => {
    const tier4 = pb.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      expect(m.planted, m.name).toBe(true);
      const real = realPoses(m);
      expect(real).toHaveLength(3);
      // The turn: two keyframes with the spin blur, the working leg swapping sides between them
      expect(real[0].spin && real[1].spin, m.name).toBe(true);
      expect(real[0].pose.frontKnee.x, m.name).toBeGreaterThan(real[0].pose.pelvis.x);
      expect(real[1].pose.frontKnee.x, m.name).toBeLessThan(real[1].pose.pelvis.x);
      for (const k of m.sequence!) {
        // One foot on the floor under her, the other well off it
        expect(k.pose.backFoot.y, m.name).toBeGreaterThan(67);
        expect(Math.abs(k.pose.backFoot.x), m.name).toBeLessThan(6);
        expect(k.pose.frontFoot.y, m.name).toBeLessThan(50);
      }
      // She finishes in the waiting pose: passé on pointe, no blur
      const last = m.sequence!.at(-1)!;
      expect(last.spin, m.name).toBeFalsy();
      expect(keyToPlayerPose(last).leftFoot).toEqual(m.restPose!.leftFoot);
      expect(keyToPlayerPose(last).rightFoot).toEqual(m.restPose!.rightFoot);
    }
    for (const m of pb.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('holds the last pose of each move, so none ends in a spin blur or in the air', () => {
    expect(pb.holdsPose).toBe(true);
    for (const m of pb.moves) {
      const last = m.sequence!.at(-1)!;
      expect(!!last.spin, m.name).toBe(false);
      expect(Math.max(last.pose.frontFoot.y, last.pose.backFoot.y), m.name).toBeGreaterThan(67);
    }
  });
});


describe('The Stallion', () => {
  const st = getHero('stallion');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 16 moves spread over the 5 combo tiers (5, 5, 4, 1, 1), all with different names', () => {
    expect(st.moves).toHaveLength(16);
    const perTier = [1, 2, 3, 4, 5].map((t) => st.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 4, 1, 1]); // tiers 4 and 5 are one move each: the skipping rope and the meat locker
    expect(new Set(st.moves.map((m) => m.name)).size).toBe(16);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [st.idlePose, ...st.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of st.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of st.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of st.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('is a boxer: every hit is a punch, and his feet stay planted', () => {
    for (const m of st.moves) {
      for (const k of m.sequence!) {
        if (k.trail) expect(Math.min(dist(k.trail.end, k.pose.frontHand), dist(k.trail.end, k.pose.backHand)), m.name).toBeLessThan(30);
        // No kicks, no jumps (rising onto the toes behind a punch is fine; skipping rope hops)
        if (m.name !== 'Skipping Rope') expect(Math.min(k.pose.frontFoot.y, k.pose.backFoot.y), m.name).toBeGreaterThan(64);
      }
    }
  });

  it('holds the skipping rope over his head between tier 4 attacks, and every attack is the hop with the rope under his feet', () => {
    const rope = st.moves.find((m) => m.tier === 4)!;
    expect(rope.restPose?.prop).toBe('ropeOver');
    expect(rope.sequence![0].prop).toBe('ropeUnder');
    expect(rope.sequence![rope.sequence!.length - 1].prop).toBe('ropeOver');
    const meat = st.moves.find((m) => m.tier === 5)!;
    expect(meat.restPose?.prop).toBe('meat');
    expect(meat.sequence!.every((k) => k.prop === 'meat')).toBe(true);
  });

  it('stands in a boxing guard: both gloves up by his chin', () => {
    const idle = st.idlePose;
    for (const hand of [idle.leftHand, idle.rightHand]) {
      expect(dist(hand, idle.head)).toBeLessThan(26);
      expect(hand.y).toBeLessThan(idle.chest.y);
    }
  });

  it('is earned by completing 5 songs', () => {
    const later = (n: number) => ({ enemiesDefeated: 0, perfects: 0, bestCombo: 0, songsCleared: n, playSeconds: 0, adUnlocks: 0, heroAds: 0, adHeroes: 0, adEnemies: 0, totalScore: 0, backdropAds: 0, backdropsUnlocked: 0, okHits: 0, bestClearAccuracy: 0, flawlessClears: 0, mostMissesCleared: 0, songsDied: 0, songsQuit: 0, bestOkStreak: 0 });
    expect(isHeroUnlocked('stallion', later(4))).toBe(false);
    expect(isHeroUnlocked('stallion', later(5))).toBe(true);
  });
});

describe('hit effects on held combos', () => {
  it("never blink off and back on during one hit: the trail stays on from the hit through its hold", () => {
    for (const hero of [getHero('babaYaga'), getHero('theOne'), getHero('drunkenMaster'), getHero('proWrestler'), getHero('ballerina'), getHero('stallion')]) {
      for (const m of hero.moves) {
        const keys = m.sequence!;
        const total = comboDuration(keys);
        let wasOn = false;
        let offs = 0;
        // Sample every 5 ms; count how often the effect switches off while a later key still has one
        for (let t = 0; t < total; t += 0.005) {
          const on = !!comboFrame(t, hero.idlePose, keys, hero.idlePose, 0, (p) => p).pose.bladeSlash;
          if (wasOn && !on) offs++;
          wasOn = on;
        }
        // Once per real hit at most (hits separated by a non-hit pose), never more
        const hits = keys.filter((k) => k.trail && !k.hold).length;
        expect(offs, `${hero.label}: ${m.name}`).toBeLessThanOrEqual(hits);
      }
    }
  });

  it('the first hit still shows its effect from the very first frame', () => {
    const one = getHero('theOne');
    const m = one.moves[0];
    const f = comboFrame(COMBO_SNAP_SEC / 2, one.idlePose, m.sequence!, one.idlePose, 0, (p) => p);
    expect(f.pose.bladeSlash).toBeDefined();
  });
});

describe('getMoveForCombo with a hero', () => {
  it('unlocks tougher moves as the combo grows, cycling through each tier', () => {
    expect(getMoveForCombo(0, 0, dragon.moves).tier).toBe(1);
    expect(getMoveForCombo(10, 0, dragon.moves).tier).toBe(2);
    expect(getMoveForCombo(20, 0, dragon.moves).tier).toBe(3);
    expect(getMoveForCombo(40, 0, dragon.moves).tier).toBe(4);
    expect(getMoveForCombo(60, 0, dragon.moves).tier).toBe(5);
    const tier1 = dragon.moves.filter((m) => m.tier === 1);
    expect(getMoveForCombo(0, 6, dragon.moves)).toBe(tier1[6 % tier1.length]);
  });

  it("falls back to the best tier a hero has when it hasn't got the target tier yet", () => {
    const onlyBasics: AttackMove[] = dragon.moves.filter((m) => m.tier <= 2);
    expect(getMoveForCombo(80, 0, onlyBasics).tier).toBe(2);
  });
});

describe('safeFold', () => {
  it('opens a limb folded exactly back on itself, and leaves others alone', () => {
    expect(safeFold({ upper: 110, lower: -70 }).lower).not.toBe(-70);
    expect(safeFold({ upper: 0, lower: 180 }).lower).not.toBe(180);
    expect(safeFold({ upper: 40, lower: -20 })).toEqual({ upper: 40, lower: -20 });
  });
});

describe('The Kid', () => {
  const kid = getHero('kid');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(kid.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => kid.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(kid.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [kid.idlePose, ...kid.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of kid.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of kid.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of kid.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('every hit comes from a hand or a foot', () => {
    for (const m of kid.moves) {
      for (const k of m.sequence!) {
        if (!k.trail) continue;
        const ends = [k.pose.frontHand, k.pose.backHand, k.pose.frontFoot, k.pose.backFoot];
        expect(Math.min(...ends.map((e) => dist(k.trail!.end, e))), m.name).toBeLessThan(30);
      }
    }
  });

  it('finishes on the crane: up on one leg, front knee raised, arms spread like wings', () => {
    const crane = kid.moves.find((m) => m.name === 'Crane Kick')!;
    const last = crane.sequence![crane.sequence!.length - 1].pose;
    expect(last.backFoot.y).toBeCloseTo(68, 0);
    expect(last.frontFoot.y).toBeLessThan(50);
    expect(last.frontKnee.y).toBeLessThan(last.pelvis.y);
    for (const hand of [last.frontHand, last.backHand]) expect(hand.y).toBeLessThan(last.chest.y);
  });

  it('stands in a karate stance: lead hand open and forward, rear fist chambered at the hip', () => {
    const idle = kid.idlePose;
    expect(idle.leftHand.x).toBeGreaterThan(idle.chest.x + 15);
    expect(Math.abs(idle.rightHand.y - idle.pelvis.y)).toBeLessThan(14);
  });

  it('is earned by training for 30 minutes', () => {
    const after = (s: number) => ({ enemiesDefeated: 0, perfects: 0, bestCombo: 0, songsCleared: 0, playSeconds: s, adUnlocks: 0, heroAds: 0, adHeroes: 0, adEnemies: 0, totalScore: 0, backdropAds: 0, backdropsUnlocked: 0, okHits: 0, bestClearAccuracy: 0, flawlessClears: 0, mostMissesCleared: 0, songsDied: 0, songsQuit: 0, bestOkStreak: 0 });
    expect(isHeroUnlocked('kid', after(1799))).toBe(false);
    expect(isHeroUnlocked('kid', after(1800))).toBe(true);
  });

  it('in tier 4 he stays up on one leg in the crane with his arms raised, and waits in the crane', () => {
    const tier4 = kid.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      for (const k of m.sequence!) {
        const p = k.pose;
        // Both fists raised above his chest in every keyframe
        expect(Math.max(p.frontHand.y, p.backHand.y), m.name).toBeLessThan(p.chest.y);
        // Never on both feet: one foot is always off the floor (the designer's poses swap legs, and jump, in some)
        expect(Math.min(p.frontFoot.y, p.backFoot.y), m.name).toBeLessThan(60);
      }
      // Every tier 4 move waits in the same crane
      expect(m.restPose, m.name).toEqual(tier4[0].restPose);
    }
    for (const m of kid.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('holds the last pose of each move, so none ends in the air', () => {
    expect(kid.holdsPose).toBe(true);
    for (const m of kid.moves) {
      const last = m.sequence!.at(-1)!.pose;
      expect(Math.max(last.frontFoot.y, last.backFoot.y), m.name).toBeGreaterThan(67);
    }
  });
});


describe('The Spartan', () => {
  const sp = getHero('spartan');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(sp.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => sp.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(sp.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [sp.idlePose, ...sp.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of sp.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of sp.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of sp.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('stands braced behind his shield, spear cocked over his shoulder', () => {
    const idle = sp.idlePose;
    expect(idle.leftHand.x).toBeGreaterThan(idle.chest.x + 10);
    expect(idle.rightHand.y).toBeLessThan(idle.chest.y);
  });

  it('has the kick into the pit as a slam finisher', () => {
    const pit = sp.moves.find((m) => m.name === 'Into the Pit')!;
    expect(pit.tier).toBe(5);
    expect(pit.slam).toBe(true);
    expect(pit.sequence![0].pose.frontFoot.y).toBeLessThan(40);
  });

  it('is earned by reaching a 300 combo (300 Spartans)', () => {
    const after = (n: number) => ({ enemiesDefeated: 0, perfects: 0, bestCombo: n, songsCleared: 0, playSeconds: 0, adUnlocks: 0, heroAds: 0, adHeroes: 0, adEnemies: 0, totalScore: 0, backdropAds: 0, backdropsUnlocked: 0, okHits: 0, bestClearAccuracy: 0, flawlessClears: 0, mostMissesCleared: 0, songsDied: 0, songsQuit: 0, bestOkStreak: 0 });
    expect(isHeroUnlocked('spartan', after(299))).toBe(false);
    expect(isHeroUnlocked('spartan', after(300))).toBe(true);
  });

  it('in tier 4 he does nothing but the pit kick: on the back leg, leaning right back, every hit the flat of the front foot, and he ends on the kick', () => {
    const tier4 = sp.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      for (const k of m.sequence!) {
        const p = k.pose;
        // Standing on the back leg, the front foot off the floor, leaning back away from the enemy
        expect(p.backFoot.y, m.name).toBeGreaterThan(67);
        expect(p.frontFoot.y, m.name).toBeLessThan(50);
        expect(p.chest.x, m.name).toBeLessThan(p.pelvis.x);
        if (k.trail) {
          // The hit is the front foot, with the leg driven out straight
          expect(dist(k.trail.end, p.frontFoot), m.name).toBeLessThan(26);
          expect(dist(p.frontFoot, p.pelvis), m.name).toBeGreaterThan(60);
        }
      }
      expect(m.sequence!.at(-1)!.trail, m.name).toBeDefined();
    }
    for (const m of sp.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('between pit kicks he stands tall on both feet, shield out and spear held up', () => {
    const rest = sp.moves.find((m) => m.tier === 4)!.restPose!;
    expect(Math.min(rest.leftFoot.y, rest.rightFoot.y)).toBeGreaterThan(67);
    expect(Math.abs(rest.leftHand.x - rest.rightHand.x)).toBeGreaterThan(25);
    // The spear hand is up by his head, so the spear points at the sky and stays out of the rear timing circle
    expect(Math.min(rest.leftHand.y, rest.rightHand.y)).toBeLessThan(rest.chest.y);
  });

  it('holds the last pose of each move, so none ends in the air or in a spin', () => {
    expect(sp.holdsPose).toBe(true);
    for (const m of sp.moves) {
      const last = m.sequence!.at(-1)!;
      expect(!!last.spin, m.name).toBe(false);
      expect(Math.max(last.pose.frontFoot.y, last.pose.backFoot.y), m.name).toBeGreaterThan(67);
    }
  });
});


describe('The Disco King', () => {
  const dk = getHero('discoKing');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(dk.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => dk.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(dk.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [dk.idlePose, ...dk.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of dk.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of dk.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of dk.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('strikes the pose: finger to the sky, other hand on the hip', () => {
    const pose = dk.moves.find((m) => m.name === 'Point to the Sky')!.pose;
    expect(pose.leftHand.y).toBeLessThan(pose.head.y);
    expect(pose.leftHand.x).toBeGreaterThan(pose.chest.x);
    expect(dist(pose.rightHand, pose.pelvis)).toBeLessThan(14);
  });

  it('spins in his spin moves', () => {
    const spin = dk.moves.find((m) => m.name === 'Disco Spin')!;
    expect(spin.sequence![0].spin).toBe(true);
  });

  it('is earned by landing 2,500 PERFECT hits', () => {
    const after = (n: number) => ({ enemiesDefeated: 0, perfects: n, bestCombo: 0, songsCleared: 0, playSeconds: 0, adUnlocks: 0, heroAds: 0, adHeroes: 0, adEnemies: 0, totalScore: 0, backdropAds: 0, backdropsUnlocked: 0, okHits: 0, bestClearAccuracy: 0, flawlessClears: 0, mostMissesCleared: 0, songsDied: 0, songsQuit: 0, bestOkStreak: 0 });
    expect(isHeroUnlocked('discoKing', after(2499))).toBe(false);
    expect(isHeroUnlocked('discoKing', after(2500))).toBe(true);
  });

  it('in tier 4 he does nothing but spins: two blurred keyframes on the spot, then he stops dead in a clean pose', () => {
    const tier4 = dk.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      expect(m.planted, m.name).toBe(true);
      const real = m.sequence!.filter((k) => !k.hold);
      expect(real).toHaveLength(3);
      // The spin: both blurred, hips on his spot, the arms swapping sides as he goes round
      for (const k of real.slice(0, 2)) {
        expect(k.spin, m.name).toBe(true);
        expect(k.pose.pelvis.x, m.name).toBe(0);
        expect(Math.min(k.pose.frontFoot.y, k.pose.backFoot.y), m.name).toBeGreaterThan(67);
      }
      expect(real[0].trail, m.name).toBeDefined();
      expect(real[0].pose.frontHand.x, m.name).toBeGreaterThan(real[0].pose.chest.x);
      // The finish: no blur, no hit effect, both feet down
      const last = real[2];
      expect(!!last.spin, m.name).toBe(false);
      expect(last.trail, m.name).toBeUndefined();
      expect(Math.min(last.pose.frontFoot.y, last.pose.backFoot.y), m.name).toBeGreaterThan(67);
    }
    // Every spin stops in a different pose
    const finishes = tier4.map((m) => JSON.stringify(m.sequence!.at(-1)!.pose));
    expect(new Set(finishes).size).toBe(4);
    for (const m of dk.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('holds the last pose of each move, so none ends in a spin blur or in the air', () => {
    expect(dk.holdsPose).toBe(true);
    for (const m of dk.moves) {
      const last = m.sequence!.at(-1)!;
      expect(!!last.spin, m.name).toBe(false);
      expect(Math.max(last.pose.frontFoot.y, last.pose.backFoot.y), m.name).toBeGreaterThan(67);
    }
  });
});


describe('The Bride', () => {
  const GRIP_GAP = 9;
  const br = getHero('bride');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(br.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => br.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(br.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [br.idlePose, ...br.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of br.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of br.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of br.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('stands on guard: long stance, both hands on the hilt in front of her', () => {
    const idle = br.idlePose;
    expect(dist(idle.leftHand, idle.rightHand)).toBeLessThan(10);
    expect(idle.leftHand.x).toBeGreaterThan(idle.chest.x + 10);
  });

  it('holds the sword in both hands in every attack outside the quick draws: the rear hand on the hilt behind the lead hand', () => {
    // (the tier 4 quick draws are one-handed: see below)
    for (const m of br.moves.filter((x) => x.tier !== 4)) {
      for (const k of m.sequence!) {
        if (!k.trail) continue;
        expect(dist(k.pose.frontHand, k.pose.backHand), m.name).toBeLessThan(GRIP_GAP);
      }
    }
  });

  it('finishes with a whirlwind: two spins', () => {
    const w = br.moves.find((m) => m.name === 'Whirlwind')!;
    expect(w.tier).toBe(5);
    expect(w.sequence!.filter((k) => k.spin && !k.hold).length).toBe(2);
  });

  it('is earned by completing 8 songs, or straight away by watching one rewarded ad', () => {
    const after = (songs: number, ads = 0) => ({ enemiesDefeated: 0, perfects: 0, bestCombo: 0, songsCleared: songs, playSeconds: 0, adUnlocks: 0, heroAds: ads, adHeroes: 0, adEnemies: 0, totalScore: 0, backdropAds: 0, backdropsUnlocked: 0, okHits: 0, bestClearAccuracy: 0, flawlessClears: 0, mostMissesCleared: 0, songsDied: 0, songsQuit: 0, bestOkStreak: 0 });
    expect(isHeroUnlocked('bride', after(7))).toBe(false);
    expect(isHeroUnlocked('bride', after(8))).toBe(true);
    expect(isHeroUnlocked('bride', after(0, 1))).toBe(true);
    // Watching ads for enemy stances doesn't count toward her
    expect(isHeroUnlocked('bride', { ...after(0), adUnlocks: 5 })).toBe(false);
  });

  it('in tier 4 she does nothing but the quick draw: one cut with one hand, and the sword goes straight back to her hip', () => {
    const tier4 = br.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      const real = m.sequence!.filter((k) => !k.hold);
      expect(real).toHaveLength(2);
      const [cut, away] = real;
      // The cut: the lead hand out in front with the hit, the rear hand left behind at her hip (not on the hilt)
      expect(cut.trail, m.name).toBeDefined();
      expect(cut.pose.frontHand.x, m.name).toBeGreaterThan(cut.pose.chest.x + 15);
      expect(dist(cut.pose.frontHand, cut.pose.backHand), m.name).toBeGreaterThan(25);
      // Sheathed: no hit, the lead hand back at her hip, the blade pointing down and back behind her
      expect(away.trail, m.name).toBeUndefined();
      expect(dist(away.pose.frontHand, away.pose.pelvis), m.name).toBeLessThan(22);
      const tip = katanaTip(keyToPlayerPose(away), 1);
      expect(tip.x, m.name).toBeLessThan(away.pose.pelvis.x - 20);
      expect(tip.y, m.name).toBeGreaterThan(away.pose.pelvis.y);
      // ...clear of the rear timing circle
      expect(dist(tip, { x: -78, y: -2 }), m.name).toBeGreaterThan(40);
      // And that is the pose she waits in
      expect(keyToPlayerPose(away).leftHand).toEqual(m.restPose!.leftHand);
      expect(keyToPlayerPose(away).rightHand).toEqual(m.restPose!.rightHand);
    }
    for (const m of br.moves) expect(!!m.restPose, m.name).toBe(m.tier === 4);
  });

  it('holds the last pose of each move, so none ends in a spin or in the air', () => {
    expect(br.holdsPose).toBe(true);
    for (const m of br.moves) {
      const last = m.sequence!.at(-1)!;
      expect(!!last.spin, m.name).toBe(false);
      expect(Math.max(last.pose.frontFoot.y, last.pose.backFoot.y), m.name).toBeGreaterThan(67);
    }
  });
});


describe('Saw Face', () => {
  const GRIP_GAP = 14;
  const sf = getHero('sawFace');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 23 moves spread over the 5 combo tiers (5, 5, 8, 2, 3), all with different names', () => {
    expect(sf.moves).toHaveLength(23);
    const perTier = [1, 2, 3, 4, 5].map((t) => sf.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 2, 3]);
    expect(new Set(sf.moves.map((m) => m.name)).size).toBe(23);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [sf.idlePose, ...sf.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of sf.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      // Tier 4 is the dance: he doesn't strike at anyone (see below)
      if (m.tier === 4) continue;
      expect(m.sequence![0].trail).toBeDefined();
      // The designer's own studio poses are taken exactly as drawn
      if (SAW_FACE_POSE_EDITS[m.name]) continue;
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it("uses the designer's studio poses for the finishers", () => {
    for (const [name, edit] of Object.entries(SAW_FACE_POSE_EDITS)) {
      const m = sf.moves.find((x) => x.name === name)!;
      const poses = m.sequence!.filter((k) => !k.hold);
      expect(poses.length, name).toBe(edit.poses.length);
      expect(poses[0].pose.frontHand.x, name).toBeCloseTo(edit.poses[0].frontHand.x, 0);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of sf.moves) {
      // Tier 4 is the dance: one pose, with the saw whirled round (see below)
      if (m.tier !== 4) expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe', () => {
    for (const m of sf.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('holds the chainsaw in both hands in every pose: the rear hand on the rear handle behind the lead hand', () => {
    expect(dist(sf.idlePose.leftHand, sf.idlePose.rightHand)).toBeLessThan(GRIP_GAP);
    for (const m of sf.moves) {
      for (const k of m.sequence!) expect(dist(k.pose.frontHand, k.pose.backHand), m.name).toBeLessThan(GRIP_GAP);
    }
  });

  it('every finisher ends with the dance: the saw goes up over his head, and he whirls round', () => {
    for (const m of sf.moves.filter((x) => x.tier === 5)) {
      const after = m.sequence!.slice(1);
      expect(after.some((k) => k.pose.frontHand.y < k.pose.head.y), m.name).toBe(true);
      expect(m.sequence![m.sequence!.length - 1].spin, m.name).toBe(true);
    }
    // ...and below the dance tier the saw never goes up over his head
    for (const m of sf.moves.filter((x) => x.tier < 4)) {
      for (const k of m.sequence!) expect(k.pose.frontHand.y, m.name).toBeGreaterThan(k.pose.head.y);
    }
  });

  it("is earned by landing 666 PERFECT hits (The Bride's ad doesn't open him)", () => {
    const after = (n: number, ads = 0) => ({ enemiesDefeated: 0, perfects: n, bestCombo: 0, songsCleared: 0, playSeconds: 0, adUnlocks: 0, heroAds: ads, adHeroes: 0, adEnemies: 0, totalScore: 0, backdropAds: 0, backdropsUnlocked: 0, okHits: 0, bestClearAccuracy: 0, flawlessClears: 0, mostMissesCleared: 0, songsDied: 0, songsQuit: 0, bestOkStreak: 0 });
    expect(isHeroUnlocked('sawFace', after(665))).toBe(false);
    expect(isHeroUnlocked('sawFace', after(666))).toBe(true);
    expect(isHeroUnlocked('sawFace', after(0, 1))).toBe(false);
  });

  it('in tier 4 he just dances: the saw up overhead, no strike, feet planted, and he never turns', () => {
    const tier4 = sf.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(2);
    for (const m of tier4) {
      expect(m.still, m.name).toBe(true);
      expect(m.planted, m.name).toBe(true);
      for (const keys of [m.sequence!, m.leftSequence!]) {
        // He snaps to the pose with the saw up overhead, and ends back in the very same pose
        expect(keys[0].pose.frontHand.y, m.name).toBeLessThan(keys[0].pose.chest.y - 15);
        expect(keys.at(-1)!.pose).toEqual(keys[0].pose);
      }
      for (const k of [...m.sequence!, ...m.leftSequence!]) {
        expect(k.trail, m.name).toBeUndefined();
        expect(Math.max(k.pose.frontFoot.y, k.pose.backFoot.y), m.name).toBeGreaterThan(66);
        expect(dist(k.pose.frontHand, k.pose.backHand), m.name).toBeLessThan(GRIP_GAP);
      }
    }
    for (const m of sf.moves) {
      expect(!!m.restPose, m.name).toBe(m.tier === 4);
      expect(!!m.leftSequence, m.name).toBe(m.tier === 4);
    }
  });

  it('the dance has a pose for each side, as the designer drew them: saw over to the right with his head thrown left, and the other way round', () => {
    for (const m of sf.moves.filter((x) => x.tier === 4)) {
      const right = m.sequence![0].pose;
      const left = m.leftSequence![0].pose;
      // An attack to the right: the saw's hands are right of his head
      expect(right.frontHand.x, m.name).toBeGreaterThan(right.head.x + 15);
      // An attack to the left: they are left of it
      expect(left.frontHand.x, m.name).toBeLessThan(left.head.x - 15);
      // Same wide stance on both sides: the feet barely move
      expect(dist(right.frontFoot, left.frontFoot), m.name).toBeLessThan(8);
      expect(dist(right.backFoot, left.backFoot), m.name).toBeLessThan(8);
    }
  });

  it('in the dance the saw goes once right round over his head: four quarter turns, toward the enemy first, and only the saw arm moves', () => {
    const angle = (k: { pose: { frontElbow: Point2D; frontHand: Point2D } }) => Math.atan2(k.pose.frontHand.y - k.pose.frontElbow.y, k.pose.frontHand.x - k.pose.frontElbow.x);
    for (const m of sf.moves.filter((x) => x.tier === 4)) {
      for (const [keys, turn] of [[m.sequence!, 1], [m.leftSequence!, -1]] as const) {
        const real = keys.filter((k) => !k.hold);
        expect(real).toHaveLength(5);
        let total = 0;
        for (let i = 1; i < real.length; i++) {
          const step = ((((angle(real[i]) - angle(real[i - 1])) * turn) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          expect(step, m.name).toBeCloseTo(Math.PI / 2, 5);
          total += step;
          expect(real[i].pose.pelvis).toEqual(real[0].pose.pelvis);
          expect(real[i].pose.head).toEqual(real[0].pose.head);
          expect(real[i].pose.frontFoot).toEqual(real[0].pose.frontFoot);
        }
        expect(total).toBeCloseTo(Math.PI * 2, 5);
      }
    }
  });

  it('holds the last pose of each move; only the dances end in a whirl', () => {
    expect(sf.holdsPose).toBe(true);
    for (const m of sf.moves.filter((x) => x.tier < 5)) expect(!!m.sequence!.at(-1)!.spin, m.name).toBe(false);
  });
});


describe('The Scarecrow', () => {
  const GRIP_GAP = 16;
  const sc = getHero('scarecrow');
  const realPoses = (m: AttackMove) =>
    m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));

  it('has 25 moves spread over the 5 combo tiers (5, 5, 8, 4, 3), all with different names', () => {
    expect(sc.moves).toHaveLength(25);
    const perTier = [1, 2, 3, 4, 5].map((t) => sc.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 8, 4, 3]);
    expect(new Set(sc.moves.map((m) => m.name)).size).toBe(25);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [sc.idlePose, ...sc.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of sc.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    for (const m of sc.moves) {
      expect(realPoses(m).length).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from his spot: the hips stay near the centre in every keyframe (tier 4 tips over instead, see below)', () => {
    for (const m of sc.moves.filter((mv) => mv.tier !== 4)) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('slumps in his stance, arms hanging down like empty sleeves', () => {
    const idle = sc.idlePose;
    expect(idle.leftHand.y).toBeGreaterThan(idle.chest.y + 10);
    expect(idle.rightHand.y).toBeGreaterThan(idle.chest.y + 10);
  });

  it('his signature: on his big hits an arm flies off into them, from the very first tier', () => {
    const flying = sc.moves.flatMap((m) => m.sequence!.filter((k) => k.flyingArm && !k.hold).map((k) => ({ m, k })));
    expect(flying.length).toBeGreaterThanOrEqual(4);
    expect(sc.moves.find((m) => m.name === 'Flying Fist')!.tier).toBe(1);
    for (const { m, k } of flying) {
      // Only on a hit, thrown from the arm that flies, and well out past his hand
      expect(k.trail, m.name).toBeDefined();
      const hand = k.flyingArm === 'front' ? k.pose.frontHand : k.pose.backHand;
      expect(dist(hand, k.trail!.end), m.name).toBeGreaterThan(35);
      expect(k.prop, m.name).not.toBe('pole');
    }
  });

  it('swings his pole two-handed, and only in the pole moves', () => {
    const poleMoves = sc.moves.filter((m) => m.sequence!.some((k) => k.prop === 'pole'));
    expect(poleMoves.length).toBeGreaterThanOrEqual(5);
    for (const m of poleMoves) {
      for (const k of m.sequence!) if (k.prop === 'pole') expect(dist(k.pose.frontHand, k.pose.backHand), m.name).toBeLessThan(GRIP_GAP);
    }
    expect(sc.moves.find((m) => m.name === 'Floppy Jab')!.sequence!.some((k) => k.prop)).toBe(false);
  });

  it('really falls in a heap and springs back out of it', () => {
    const pile = sc.moves.find((m) => m.name === 'Pile Up')!;
    expect(pile.sequence![0].pose.pelvis.y).toBeGreaterThan(40);
    expect(pile.sequence![pile.sequence!.length - 1].pose.pelvis.y).toBeLessThan(15);
  });

  it('is earned by dying in 10 songs (quitting does not count), with no ad shortcut', () => {
    const after = (n: number, ads = 0) => ({ ...EMPTY_STATS, songsDied: n, heroAds: ads });
    expect(isHeroUnlocked('scarecrow', after(9))).toBe(false);
    expect(isHeroUnlocked('scarecrow', after(10))).toBe(true);
    expect(isHeroUnlocked('scarecrow', after(0, 1))).toBe(false);
  });

  it('in tier 4 he is back on his post: feet off the floor in every pose, and the foot of the post never leaves his spot', () => {
    const tier4 = sc.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    const rest = tier4[0].restPose!;
    expect(rest.prop).toBe('post');
    expect(postEnds(rest).foot.x).toBeCloseTo(0, 5);
    for (const m of tier4) {
      expect(m.planted, m.name).toBe(true);
      for (const k of m.sequence!) {
        const p = keyToPlayerPose(k);
        expect(p.prop, m.name).toBe('post');
        expect(Math.max(p.leftFoot.y, p.rightFoot.y), m.name).toBeLessThan(66);
        const { foot } = postEnds(p);
        expect(foot.x, m.name).toBeCloseTo(0, 5);
        expect(foot.y, m.name).toBeCloseTo(68, 5);
      }
    }
    for (const m of sc.moves) {
      expect(!!m.restPose, m.name).toBe(m.tier === 4);
      expect(!!m.planted, m.name).toBe(m.tier === 4);
    }
  });

  it('in tier 4 the post tips toward the enemy on every hit, and never so far that he covers the timing circles', () => {
    for (const m of sc.moves.filter((mv) => mv.tier === 4)) {
      const hit = m.sequence![0].pose;
      expect(hit.pelvis.x, m.name).toBeGreaterThan(15);
      for (const k of m.sequence!) {
        // The circle sits on the strike line at (78, -2) with radius 22; his head is about 10 across
        for (const q of [k.pose.pelvis, k.pose.chest, k.pose.head]) expect(dist(q, { x: 78, y: -2 }), m.name).toBeGreaterThan(22 + 10);
      }
    }
  });

  it('holds the last pose of each move, and none of them ends in a spin', () => {
    expect(sc.holdsPose).toBe(true);
    for (const m of sc.moves) expect(!!m.sequence!.at(-1)!.spin, m.name).toBe(false);
  });
});

describe('The Tin Man', () => {
  const H = getHero('tinMan');

  it('has 21 moves spread over the 5 combo tiers (5, 5, 4, 4, 3), all with different names', () => {
    expect(H.moves).toHaveLength(21);
    const perTier = [1, 2, 3, 4, 5].map((t) => H.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 4, 4, 3]);
    expect(new Set(H.moves.map((m) => m.name)).size).toBe(21);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [H.idlePose, ...H.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of H.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    const realPoses = (m: AttackMove) =>
      m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));
    for (const m of H.moves) {
      expect(realPoses(m).length, m.name).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from the spot: the hips stay near the centre in every keyframe', () => {
    for (const m of H.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('rusts solid in tier 4: his whole body stays locked in his stance, and only his forearms move', () => {
    const idle = H.idlePose;
    const locked = ['pelvis', 'chest', 'head', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftKnee', 'rightKnee', 'leftFoot', 'rightFoot'] as const;
    const rusty = H.moves.filter((m) => m.tier === 4);
    expect(rusty).toHaveLength(4);
    for (const m of rusty) {
      const hands = new Set<string>();
      for (const k of m.sequence!) {
        const p = keyToPlayerPose(k);
        for (const j of locked) expect(dist(p[j], idle[j]), `${m.name} ${j}`).toBeLessThan(1e-6);
        hands.add(`${p.leftHand.x.toFixed(2)},${p.leftHand.y.toFixed(2)},${p.rightHand.x.toFixed(2)},${p.rightHand.y.toFixed(2)}`);
      }
      expect(hands.size, m.name).toBeGreaterThan(1);
    }
  });

  it('every hit of every combo is the axe: never a fist, a foot or his head', () => {
    for (const m of H.moves) {
      for (const k of m.sequence!) {
        if (!k.trail) continue;
        const p = keyToPlayerPose(k);
        const [ex, ey] = [p.leftHand.x - p.leftElbow.x, p.leftHand.y - p.leftElbow.y];
        const l = Math.hypot(ex, ey);
        // Out along his lead forearm, as far as the axe head
        expect(dist(k.trail.end, { x: p.leftHand.x + (ex / l) * 30, y: p.leftHand.y + (ey / l) * 30 }), m.name).toBeLessThan(0.5);
      }
    }
  });

  it('stands stiff-legged, the axe raised in front', () => {
    expect(H.idlePose.pelvis.y).toBeLessThan(10);
    expect(H.idlePose.leftHand.x).toBeGreaterThan(H.idlePose.chest.x);
  });

  it('oils his jaw with the oil can, and only then', () => {
    const oil = H.moves.find((m) => m.name === 'Oil Change')!;
    const last = keyToPlayerPose(oil.sequence![oil.sequence!.length - 1]);
    expect(last.prop).toBe('oilcan');
    expect(dist(last.rightHand, last.head)).toBeLessThan(18);
    expect(H.moves.find((m) => m.name === 'Axe Chop')!.sequence!.some((k) => k.prop)).toBe(false);
  });

  it('every finisher ends with a hand over his new heart', () => {
    for (const m of H.moves.filter((x) => x.tier === 5)) {
      const last = keyToPlayerPose(m.sequence![m.sequence!.length - 1]);
      expect(dist(last.rightHand, last.chest), m.name).toBeLessThan(10);
    }
  });

  it('is earned by hitting 20 OKs in a row', () => {
    expect(isHeroUnlocked('tinMan', { ...EMPTY_STATS, bestOkStreak: 19 })).toBe(false);
    expect(isHeroUnlocked('tinMan', { ...EMPTY_STATS, bestOkStreak: 20 })).toBe(true);
  });
});

describe('The Lion', () => {
  const H = getHero('lion');

  it('has 21 moves spread over the 5 combo tiers (5, 5, 4, 4, 3), all with different names', () => {
    expect(H.moves).toHaveLength(21);
    const perTier = [1, 2, 3, 4, 5].map((t) => H.moves.filter((m) => m.tier === t).length);
    expect(perTier).toEqual([5, 5, 4, 4, 3]);
    expect(new Set(H.moves.map((m) => m.name)).size).toBe(21);
  });

  it('every pose keeps its limbs solid and stays above the floor, in every keyframe of every combo', () => {
    const poses = [H.idlePose, ...H.moves.flatMap((m) => [m.pose, ...m.sequence!.map((k) => keyToPlayerPose(k))])];
    for (const p of poses) {
      expectSolidLimbs(p);
      for (const q of [p.leftFoot, p.rightFoot, p.leftHand, p.rightHand, p.head]) {
        expect(q.y).toBeLessThanOrEqual(68 + 1e-6);
      }
    }
  });

  it('every move is a combo whose first keyframe is the hit, landing toward the enemy', () => {
    for (const m of H.moves) {
      expect(m.sequence!.length).toBeGreaterThanOrEqual(2);
      expect(m.sequence![0].trail).toBeDefined();
      expect(m.pose.bladeSlash!.end.x, m.name).toBeGreaterThan(m.pose.pelvis.x);
    }
  });

  it('keeps every move simple and holds its poses so they read', () => {
    const realPoses = (m: AttackMove) =>
      m.sequence!.filter((k, i) => i === 0 || JSON.stringify(k.pose) !== JSON.stringify(m.sequence![i - 1].pose));
    for (const m of H.moves) {
      expect(realPoses(m).length, m.name).toBeLessThanOrEqual(m.tier === 5 ? 4 : 3);
      const [before, last] = m.sequence!.slice(-2);
      expect(last.pose).toEqual(before.pose);
      expect(last.ms).toBeGreaterThanOrEqual(150);
    }
  });

  it('never drifts far from the spot: the hips stay near the centre in every keyframe', () => {
    for (const m of H.moves) {
      for (const k of m.sequence!) expect(Math.abs(k.pose.pelvis.x), m.name).toBeLessThanOrEqual(12);
    }
  });

  it('starts out a scaredy-cat: most tier 1 swipes end with him cowering, paws over his face', () => {
    const cowering = H.moves.filter((m) => m.tier === 1).filter((m) => {
      const last = keyToPlayerPose(m.sequence![m.sequence!.length - 1]);
      return dist(last.leftHand, last.head) < 12 && dist(last.rightHand, last.head) < 12;
    });
    expect(cowering.length).toBeGreaterThanOrEqual(3);
  });

  it('finds his courage: every finisher ends on a roaring double-biceps flex, both fists up by his head', () => {
    for (const m of H.moves.filter((x) => x.tier === 5)) {
      const last = keyToPlayerPose(m.sequence![m.sequence!.length - 1]);
      for (const [hand, elbow] of [[last.leftHand, last.leftElbow], [last.rightHand, last.rightElbow]] as const) {
        expect(hand.y, m.name).toBeLessThan(last.chest.y - 10);
        // Forearm upright, fist above the elbow: a flex, not a reach
        expect(hand.y, m.name).toBeLessThan(elbow.y - 15);
      }
    }
  });

  it('is earned by running away from 5 songs', () => {
    expect(isHeroUnlocked('lion', { ...EMPTY_STATS, songsQuit: 4 })).toBe(false);
    expect(isHeroUnlocked('lion', { ...EMPTY_STATS, songsQuit: 5 })).toBe(true);
  });

  it('cannot bear to look for the first three tiers: one paw stays over his eyes and he only hits with the other', () => {
    const low = H.moves.filter((m) => m.tier <= 3);
    expect(low).toHaveLength(14);
    for (const m of low) {
      for (const k of m.sequence!) {
        const p = keyToPlayerPose(k);
        // The rear paw (the right one, facing right) is on his face in every pose
        expect(dist(p.rightHand, p.head), m.name).toBeLessThan(12);
        // So no hit ever starts from it
        if (k.trail && dist(k.trail.end, k.pose.head) > 20) expect(dist(k.trail.end, k.pose.backHand), m.name).toBeGreaterThan(20);
      }
      expect(dist(m.restPose!.rightHand, m.restPose!.head), m.name).toBeLessThan(12);
      expect(dist(m.restPose!.leftHand, m.restPose!.head), m.name).toBeGreaterThan(20);
    }
  });

  it('in tier 4 the paw comes down: he looks when he hits, uses both paws, and waits in his normal stance', () => {
    const tier4 = H.moves.filter((m) => m.tier === 4);
    expect(tier4).toHaveLength(4);
    for (const m of tier4) {
      const hit = keyToPlayerPose(m.sequence![0]);
      expect(dist(hit.rightHand, hit.head), m.name).toBeGreaterThan(14);
      expect(dist(hit.leftHand, hit.head), m.name).toBeGreaterThan(14);
    }
    for (const m of H.moves) expect(!!m.restPose, m.name).toBe(m.tier <= 3);
  });

  it('holds the last pose of each move, so every move ends with a foot on the floor and not in a spin', () => {
    expect(H.holdsPose).toBe(true);
    for (const m of H.moves) {
      const last = m.sequence!.at(-1)!;
      expect(Math.max(last.pose.frontFoot.y, last.pose.backFoot.y), m.name).toBeGreaterThan(60);
      expect(!!last.spin, m.name).toBe(false);
    }
  });
});
