import React from 'react';
import { Maximize, Minimize } from 'lucide-react';
import { useFullScreen } from '../../platform/fullScreen';
import { SlantButton } from './ui';

/** Full screen on and off. It is not there where the game may not use it (CrazyGames, another site's frame, iPhones). */
export const FullScreenButton: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => {
  const { available, on, toggle } = useFullScreen();
  if (!available) return null;
  const Icon = on ? Minimize : Maximize;
  const label = on ? 'Leave full screen' : 'Full screen';
  return (
    <SlantButton size="sm" onClick={toggle} aria-label={label} title={label} className={className} style={{ minWidth: 48, ...style }}>
      <Icon style={{ width: 'max(16px, calc(var(--u) * 3.6))', height: 'max(16px, calc(var(--u) * 3.6))' }} />
    </SlantButton>
  );
};
