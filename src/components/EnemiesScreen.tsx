import React, { useCallback, useEffect, useRef, useState } from 'react';
import { enemySetInfo, ENEMY_SET_UNLOCKS, nextEnemySet } from '../game/enemySetUnlocks';
import { type LifetimeStats, progressText } from '../game/heroUnlocks';
import type { EnemyMotionStyle } from '../game/enemyMotion';
import { ENEMY_SET_LIST, EnemySet, getEnemyStyle } from '../game/enemyStyles';
import { ArcadeScreen, SlantButton } from './arcade/ui';
import { EnemyLineup } from './arcade/EnemyFigure';
import { wrapIndex } from './arcade/fighterCarousel';
import { GoalBar, heardBeat, InfoName, InfoTags, u, UnlockCarousel, UnlockFooter, UnlockHeader, UnlockInfo, useCarouselKeys, useSeenAfterLook } from './arcade/UnlockCarousel';

/**
 * The Enemies tab of Unlocks (who you fight), arcade style, like the other
 * tabs: every set of enemies in the carousel, each shown by three of its
 * enemies (one for each sound) moving in your stance to the music. The iron
 * animals are free. The others are black until their goal is reached, or until
 * an ad opens the next one (the pink offer in the header).
 *
 * Keys: Left / Right move, Enter or Space picks, Escape goes back.
 */

interface EnemiesScreenProps {
  stats: LifetimeStats;
  selected: EnemySet;
  isUnlocked: (id: EnemySet) => boolean;
  /** Watch an ad to open the next set now; present only when an ad can be shown here */
  onWatchAd?: () => void;
  adBusy?: boolean;
  /** Why ads can't be offered here, shown in place of the ad button */
  adsOffNote?: string | null;
  /** A message after watching an ad (unlocked, or why not) */
  notice?: string | null;
  onSelect: (id: EnemySet) => void;
  /** How the enemies move (the stance in use) */
  stance: EnemyMotionStyle;
  /** Not yet looked at: these wear a NEW tag */
  isNew: (id: EnemySet) => boolean;
  /** The player has looked at this set */
  onSeen: (id: EnemySet) => void;
  /** The tab bar, shown top right */
  tabs?: React.ReactNode;
  onClose: () => void;
}

const SETS = ENEMY_SET_LIST;

export const EnemiesScreen: React.FC<EnemiesScreenProps> = ({ stats, selected, isUnlocked, onWatchAd, adBusy, adsOffNote, notice, onSelect, stance, isNew, onSeen, tabs, onClose }) => {
  const count = SETS.length;
  // Open on a new set you haven't looked at yet, if there is one, or else on the one in use
  const [focus, setFocus] = useState(() => {
    const fresh = SETS.findIndex((s) => isNew(s.id));
    return fresh >= 0 ? fresh : Math.max(0, SETS.findIndex((s) => s.id === selected));
  });
  const move = useCallback((step: number) => setFocus((f) => wrapIndex(f, step, count)), [count]);

  // A set just opened by an ad (and in use): bring it into focus
  const was = useRef(selected);
  useEffect(() => {
    if (was.current === selected) return;
    was.current = selected;
    setFocus(Math.max(0, SETS.findIndex((s) => s.id === selected)));
  }, [selected]);

  const set = SETS[focus];
  const unlocked = isUnlocked(set.id);
  const next = nextEnemySet(stats);
  const goal = ENEMY_SET_UNLOCKS[set.id];
  const chosen = set.id === selected;
  const fresh = isNew(set.id);
  useSeenAfterLook(set.id, fresh, onSeen);
  useCarouselKeys(move, chosen || !unlocked ? null : () => onSelect(set.id), onClose);

  return (
    <ArcadeScreen label="Enemies" stripes="flat" className="is-roomy">
      <UnlockHeader
        title="Enemies"
        onClose={onClose}
        offer={onWatchAd && next ? { name: enemySetInfo(next)!.label, busy: !!adBusy, done: false, onWatch: onWatchAd } : undefined}
        offerNote={next ? adsOffNote : null}
        tabs={tabs}
      />

      <UnlockCarousel
        label="Enemies"
        count={count}
        focus={focus}
        onMove={move}
        keyAt={(i) => SETS[i].id}
        nameAt={(i) => SETS[i].label}
        isNewAt={(i) => isNew(SETS[i].id)}
        floorColor={unlocked ? getEnemyStyle('sub', 1).color : '#3a3f58'}
        render={(i, inFocus) => <EnemyLineup set={SETS[i].id} stance={stance} beatNow={heardBeat} inFocus={inFocus} locked={!isUnlocked(SETS[i].id)} className="w-full h-full" />}
      />

      {/* About the set in focus */}
      <UnlockInfo>
        <InfoTags index={focus} count={count} fresh={fresh} locked={!unlocked} notice={notice} />
        <InfoName name={set.label} locked={!unlocked} />
        <div className="font-bold text-[color:var(--muted)] line-clamp-2" style={{ fontSize: `max(11px, ${u(2.6)})`, lineHeight: 1.25 }}>
          {set.description}
        </div>
        {!unlocked && goal ? (
          <>
            <div className="font-bold text-[color:var(--yellow)]" style={{ fontSize: `max(11px, ${u(2.6)})` }}>
              {goal.label}
            </div>
            <GoalBar fraction={stats[goal.stat] / goal.target} text={progressText(goal, Math.min(goal.target, stats[goal.stat]))} />
          </>
        ) : chosen ? (
          <SlantButton variant="selected" size="sm" aria-disabled="true" style={{ padding: `0 ${u(6)}`, cursor: 'default', marginTop: u(0.6) }}>
            ✓ In use
          </SlantButton>
        ) : (
          <SlantButton variant="hot" size="sm" hotkey="ENTER" onClick={() => onSelect(set.id)} style={{ padding: `0 ${u(8)}`, fontSize: u(4.2), marginTop: u(0.6) }}>
            Pick
          </SlantButton>
        )}
      </UnlockInfo>

      <UnlockFooter earned={SETS.filter((s) => isUnlocked(s.id)).length} count={count} />
    </ArcadeScreen>
  );
};
