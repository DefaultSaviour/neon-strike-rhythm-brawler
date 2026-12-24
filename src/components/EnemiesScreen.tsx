import React, { useCallback, useState } from 'react';
import type { EnemyMotionStyle } from '../game/enemyMotion';
import { ENEMY_SET_LIST, EnemySet, getEnemyStyle } from '../game/enemyStyles';
import { ArcadeScreen, SlantButton } from './arcade/ui';
import { EnemyLineup } from './arcade/EnemyFigure';
import { wrapIndex } from './arcade/fighterCarousel';
import { heardBeat, InfoName, InfoTags, u, UnlockCarousel, UnlockHeader, UnlockInfo, UnlockKeys, useCarouselKeys, useSeenAfterLook } from './arcade/UnlockCarousel';

/**
 * The Enemies tab of Unlocks (who you fight), arcade style, like the other
 * tabs: every set of enemies in the carousel, each shown by three of its
 * enemies (one for each sound) moving in your stance to the music. All sets
 * are open to everyone.
 *
 * Keys: Left / Right move, Enter or Space picks, Escape goes back.
 */

interface EnemiesScreenProps {
  selected: EnemySet;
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

export const EnemiesScreen: React.FC<EnemiesScreenProps> = ({ selected, onSelect, stance, isNew, onSeen, tabs, onClose }) => {
  const count = SETS.length;
  // Open on a new set you haven't looked at yet, if there is one, or else on the one in use
  const [focus, setFocus] = useState(() => {
    const fresh = SETS.findIndex((s) => isNew(s.id));
    return fresh >= 0 ? fresh : Math.max(0, SETS.findIndex((s) => s.id === selected));
  });
  const move = useCallback((step: number) => setFocus((f) => wrapIndex(f, step, count)), [count]);

  const set = SETS[focus];
  const chosen = set.id === selected;
  const fresh = isNew(set.id);
  useSeenAfterLook(set.id, fresh, onSeen);
  useCarouselKeys(move, chosen ? null : () => onSelect(set.id), onClose);

  return (
    <ArcadeScreen label="Enemies" stripes="flat" className="is-roomy">
      <UnlockHeader title="Enemies" onClose={onClose} tabs={tabs} />

      <UnlockCarousel
        label="Enemies"
        count={count}
        focus={focus}
        onMove={move}
        keyAt={(i) => SETS[i].id}
        nameAt={(i) => SETS[i].label}
        isNewAt={(i) => isNew(SETS[i].id)}
        floorColor={getEnemyStyle('sub', 1).color}
        render={(i, inFocus) => <EnemyLineup set={SETS[i].id} stance={stance} beatNow={heardBeat} inFocus={inFocus} className="w-full h-full" />}
      />

      {/* About the set in focus */}
      <UnlockInfo>
        <InfoTags index={focus} count={count} fresh={fresh} locked={false} />
        <InfoName name={set.label} locked={false} />
        <div className="font-bold text-[color:var(--muted)] line-clamp-2" style={{ fontSize: `max(11px, ${u(2.6)})`, lineHeight: 1.25 }}>
          {set.description}
        </div>
        {chosen ? (
          <SlantButton variant="selected" size="sm" aria-disabled="true" style={{ padding: `0 ${u(6)}`, cursor: 'default', marginTop: u(0.6) }}>
            ✓ In use
          </SlantButton>
        ) : (
          <SlantButton variant="hot" size="sm" hotkey="ENTER" onClick={() => onSelect(set.id)} style={{ padding: `0 ${u(8)}`, fontSize: u(4.2), marginTop: u(0.6) }}>
            Pick
          </SlantButton>
        )}
      </UnlockInfo>

      <UnlockKeys />
    </ArcadeScreen>
  );
};
