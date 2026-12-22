import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DRAG_HANDLES, DragHandle, handleAt, handlePosition, moveShownHandle } from '../game/customAnimation';
import { getHero, HEROES } from '../game/heroes';
import { editFromMove, HERO_HIP_LIMITS, stanceFrom } from '../game/heroPoses';
import { keyToPlayerPose } from '../game/heroMoves/poseBuilder';
import { assemblePose, PoseRig } from '../game/enemyMotion';
import { ENEMY_ART } from '../game/enemyStyles';
import { enemyPose } from '../game/enemyMotion';
import { drawnJoints } from './fighterArt';
import { enemyJoints } from './enemySprites';

const playerPose = (rig: PoseRig) => keyToPlayerPose({ pose: assemblePose(rig, 0, false), ms: 0 });

describe("the Pose Studio's circles on a drawn fighter", () => {
  beforeAll(() => {
    // (their pictures count as loaded: only where the joints are drawn is tested)
    vi.stubGlobal('Image', class { complete = true; naturalWidth = 1; onload = () => {}; set src(_: string) { this.onload(); } });
  });
  afterAll(() => vi.unstubAllGlobals());

  it.each(HEROES.map((h) => h.id))('%s: every circle has a place, and is picked up there', (id) => {
    const rig = editFromMove(getHero(id).moves[0]).poses[0];
    const at = drawnJoints(playerPose(rig), id, false)!;
    for (const h of DRAG_HANDLES) {
      expect(Number.isFinite(at[h].x + at[h].y), h).toBe(true);
      const got = handleAt(rig, at[h], 5, at)!;
      // (two joints can be on the same spot, like both hands on a sword)
      expect(Math.hypot(at[got].x - at[h].x, at[got].y - at[h].y)).toBeLessThan(0.01);
    }
  });

  it('a hand or a foot goes to the pointer, not beside it', () => {
    for (const id of ['dragon', 'proWrestler', 'kid', 'spartan'] as const) {
      const rig = editFromMove(getHero(id).moves[0]).poses[0];
      const shown = (r: PoseRig) => drawnJoints(playerPose(r), id, false);
      for (const h of ['frontHand', 'backHand', 'frontFoot', 'backFoot'] as DragHandle[]) {
        const from = shown(rig)![h];
        const chest = shown(rig)!.chest;
        const to = { x: from.x + (chest.x - from.x) * 0.15, y: from.y + (chest.y - from.y) * 0.15 };
        const now = shown(moveShownHandle(rig, h, to, shown, HERO_HIP_LIMITS))![h];
        expect(Math.hypot(now.x - to.x, now.y - to.y), `${id} ${h}`).toBeLessThan(1);
      }
    }
  });

  it('every drawn enemy has its circles too, from the side and from the front', () => {
    for (const [band, tiers] of Object.entries(ENEMY_ART)) for (const tier of Object.keys(tiers)) for (const style of ['run', 'robot'] as const) {
      const p = enemyPose(style, 0.5, 'heavy');
      const at = enemyJoints(p, band as 'sub', Number(tier) as 1, false)!;
      for (const h of DRAG_HANDLES) expect(Number.isFinite(at[h].x + at[h].y), `${band} ${tier} ${h}`).toBe(true);
      // (its arms hang from its own wide shoulders)
      expect(at.frontHand.x === p.frontHand.x && at.frontHand.y === p.frontHand.y).toBe(false);
    }
  });

  it('without drawings, dragging works on the rig itself', () => {
    const rig = editFromMove(getHero('dragon').moves[0]).poses[0];
    const to = { x: rig.frontHand.x - 5, y: rig.frontHand.y - 5 };
    const moved = moveShownHandle(rig, 'frontHand', to, () => undefined, HERO_HIP_LIMITS);
    const at = handlePosition(moved, 'frontHand');
    expect(Math.hypot(at.x - to.x, at.y - to.y)).toBeLessThan(0.5);
  });
});

it('an edited stance keeps its weapon and its grip', () => {
  const idle = getHero('babaYaga').idlePose;
  const rig = editFromMove(getHero('babaYaga').moves[0]).poses[0];
  expect(stanceFrom(idle, rig)).toMatchObject({ prop: 'pistol', twoHands: 1 });
});
