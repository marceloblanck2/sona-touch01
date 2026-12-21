import React from 'react';
import { HSLColor } from '../../utils/colorUtils';
import { VoiceIndicator } from './VoiceIndicator';
import { StopButton } from './StopButton';
import { LockButton } from './LockButton';

interface HeaderProps {
  activeVoices: number;
  color: HSLColor;
  isInitialized: boolean;
  onStop: () => void;
  lockedNote: string | null;
  onToggleLock: () => void;
}

const BUILD_TAG = 'build zones 20 (pitch lightness, hold)';
const isPublicSite =
  typeof window !== 'undefined' && window.location.hostname === 'sona-touch01.lovable.app';

export const Header: React.FC<HeaderProps> = ({
  activeVoices,
  color,
  isInitialized,
  onStop,
  lockedNote,
  onToggleLock,
}) => {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 py-4 bg-transparent">
      <div className="flex flex-col bg-transparent">
        <h1
          className="text-2xl font-semibold tracking-[0.2em]"
          style={{
            backgroundImage: `linear-gradient(135deg, hsl(${color.h} ${color.s}% ${color.l}%), hsl(${(color.h + 30) % 360} ${color.s}% ${Math.min(color.l + 10, 95)}%))`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            textShadow: '0 1px 2px rgba(0,0,0,0.3)',
          }}
        >
          SØM
        </h1>

        <span
          className="text-[10px] text-muted-foreground tracking-[0.28em] uppercase mt-1"
          style={{ textShadow: '0 1px 1px rgba(0,0,0,0.2)' }}
        >
          Marcelo Blanck
        </span>

        <span
          className="text-[10px] text-muted-foreground tracking-wide mt-1"
          style={{ textShadow: '0 1px 1px rgba(0,0,0,0.2)' }}
        >
          Touch-based sensory instrument
        </span>

        {/* Build tag for tests: shows which build is loaded. Hidden on the public site. */}
        {!isPublicSite && (
          <span className="text-[9px] text-muted-foreground/60 tracking-wide mt-0.5">
            {BUILD_TAG}
          </span>
        )}
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <div
            className="w-2 h-2 rounded-full"
            style={{
              background: isInitialized
                ? `hsl(${color.h} ${color.s}% ${color.l}%)`
                : 'hsl(220 10% 40%)',
              boxShadow: isInitialized
                ? `0 0 10px hsl(${color.h} ${color.s}% ${color.l}% / 0.5)`
                : 'none',
            }}
          />
          <span className="text-xs text-muted-foreground">
            {isInitialized ? '432 Hz' : 'Ready'}
          </span>
        </div>

        <LockButton lockedNote={lockedNote} onToggle={onToggleLock} color={color} />

        <StopButton
          onStop={onStop}
          color={color}
          activeVoices={lockedNote ? activeVoices + 1 : activeVoices}
        />

        <VoiceIndicator activeVoices={activeVoices} color={color} />
      </div>
    </header>
  );
};
