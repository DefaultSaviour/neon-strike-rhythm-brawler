import React, { useState } from 'react';
import type { Track } from '../types/game';
import { audioEngine } from '../audio/audioEngine';
import { formatSongTime } from '../game/runProgress';
import { FitText, HardTag, SlantButton } from './arcade/ui';
import { PipMeter } from './arcade/PipMeter';
import { FullScreenButton } from './arcade/FullScreenButton';
import { SHORT_MENU, useMedia } from './useMedia';

const u = (n: number) => `calc(var(--u) * ${n})`;

/**
 * The pause screen, arcade style. The fight stays frozen in view behind a
 * slanted dark panel. On the panel: PAUSED, the song and how far in you
 * are, a music volume meter, and three buttons (Resume, Restart, Quit to Menu). There are no
 * music stripes here. App handles the keys: Space / Esc / P resume, R
 * restarts. On a short screen Restart and Quit to Menu sit side by side, so all
 * three always fit.
 */
export const PauseScreen: React.FC<{
  track: Track | null;
  /** How long the song plays (s) */
  length: number;
  practice: boolean;
  hard: boolean;
  /** Music volume (0..1) */
  volume: number;
  onVolume: (volume: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}> = ({ track, length, practice, hard, volume, onVolume, onResume, onRestart, onQuit }) => {
  // The song is frozen while paused, so read where it stopped once
  const [at] = useState(() => audioEngine.getPlaybackTime());
  const short = useMedia(SHORT_MENU);
  const duration = length;
  const ratio = duration > 0 ? Math.min(1, Math.max(0, at / duration)) : 0;
  const delay = (i: number): React.CSSProperties => ({ animationDelay: `${0.06 + i * 0.05}s` });

  const tight: React.CSSProperties | undefined = short ? { padding: `0 ${u(3)}`, fontSize: `max(13px, ${u(4.4)})` } : undefined;

  return (
    <div className="arc-frame is-see-through arc-pause">
      <div className="arc-rotate" aria-hidden="true">
        <span className="on-touch">↻ TURN YOUR PHONE SIDEWAYS</span>
        <span className="on-mouse">↔ MAKE THE WINDOW WIDER</span>
      </div>
      <div className="arc-screen is-roomy" role="dialog" aria-label="Paused">
        {/* The slanted panel, with a pink edge along its slant */}
        <div className="arc-pause-edge arc-in-left" aria-hidden="true" />
        <div className="arc-pause-panel arc-in-left" aria-hidden="true" />

        {/* Kept to the left of the middle, so your fighter stays in view */}
        <div className="absolute inset-y-0 left-0 flex flex-col justify-center" style={{ width: 'var(--pause-w)', paddingLeft: u(7), paddingRight: u(2), gap: u(short ? 2 : 2.4) }}>
          {(practice || hard) && !short && (
            <div className="arc-in-left flex" style={{ ...delay(0), gap: u(1.4) }}>
              {hard && <HardTag />}
              {practice && <span className="arc-tag">PRACTICE</span>}
            </div>
          )}
          <div className="flex items-center justify-between" style={{ gap: u(2) }}>
            <div className="arc-display arc-split arc-stamp" style={{ fontSize: u(short ? 13 : 19), transformOrigin: 'left center', ['--tilt' as string]: '-4deg' }}>
              Paused
            </div>
            {(practice || hard) && short && (
              <span className="flex flex-col items-end" style={{ gap: u(1) }}>
                {hard && <HardTag />}
                {practice && <span className="arc-tag">PRACTICE</span>}
              </span>
            )}
          </div>

          {track && (
            <div className="arc-in-left" style={{ ...delay(1), marginTop: short ? 0 : u(1) }}>
              <FitText className="arc-display" style={{ fontSize: u(5.2), color: '#fff' }}>{track.title}</FitText>
              <div className="flex items-center" style={{ gap: u(2), marginTop: u(1.4) }}>
                {/* How far into the song you are */}
                <div className="arc-strip relative flex-1" style={{ height: u(2.4), background: '#1d1d2c' }} aria-hidden="true">
                  <div className="absolute inset-y-0 left-0" style={{ width: `${ratio * 100}%`, background: 'var(--yellow)' }} />
                </div>
                {duration > 0 && (
                  <span className="font-black tabular-nums whitespace-nowrap" style={{ fontSize: `max(11px, ${u(2.8)})`, color: 'var(--muted)' }}>
                    <span style={{ color: '#fff' }}>{formatSongTime(at)}</span> / {formatSongTime(duration)}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Music volume: tap or drag (you hear it once the song resumes) */}
          <div className="arc-in-left flex items-center font-black tracking-[0.2em]" style={{ ...delay(2), gap: u(1.4), fontSize: `max(11px, ${u(2.3)})` }}>
            <span style={{ color: 'var(--muted)' }}>MUSIC</span>
            <div className="flex-1">
              <PipMeter label="Music volume" value={volume} color="var(--pink)" onChange={onVolume} />
            </div>
            <span className="tabular-nums text-right" style={{ color: '#fff', minWidth: '4ch' }}>{Math.round(volume * 100)}%</span>
          </div>

          <div className="flex flex-col" style={{ gap: u(2), marginTop: short ? 0 : u(1) }}>
            <SlantButton variant="hot" size="lg" hotkey="Space" onClick={onResume} className="arc-in-left w-full" style={delay(3)}>
              Resume
            </SlantButton>
            <div className={short ? 'flex' : 'contents'} style={{ gap: u(1.4) }}>
              <SlantButton hotkey="R" onClick={onRestart} className={`arc-in-left ${short ? 'flex-1' : 'w-full'}`} style={{ ...delay(4), ...tight }}>
                Restart
              </SlantButton>
              <SlantButton onClick={onQuit} className={`arc-in-left ${short ? 'flex-1' : 'w-full'}`} style={{ ...delay(5), ...tight }}>
                Quit to Menu
              </SlantButton>
            </div>
          </div>
        </div>
        {/* (not at the top, where the pause button was: the same tap could press it) */}
        <div className="absolute" style={{ right: u(5), bottom: u(5) }}>
          <FullScreenButton />
        </div>
      </div>
    </div>
  );
};
