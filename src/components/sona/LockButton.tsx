// Holds up to three notes in the background, like sustain pedals: each button holds or releases one.

import { useTr } from '../../i18n';
import React from 'react';
import { HSLColor } from '../../utils/colorUtils';

interface LockButtonProps {
  lockedNotes: (string | null)[];
  onToggle: (slot: number) => void;
  color: HSLColor;
  /** Percussion alone: there is nothing to hold. */
  disabled?: boolean;
}

export const LockButton: React.FC<LockButtonProps> = ({ lockedNotes, onToggle, color, disabled = false }) => {
  const tr = useTr();

  return (
    <div role="group" aria-label={tr('Hold')} className="flex flex-col items-center gap-0.5" title={tr('Hold the note after you lift your finger, press again to release (space bar)')}>
      <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{tr('Hold')}</span>
      <div className="flex gap-1">
        {lockedNotes.map((note, i) => (
          <button
            key={i}
            type="button"
            disabled={disabled && !note}
            // pointerdown so it also answers to a second finger while the first is on the pad
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggle(i);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onToggle(i);
            }}
            aria-pressed={!!note}
            aria-label={`${tr('Hold')} ${i + 1}${note ? `: ${note}` : ''}`}
            className="h-9 w-11 [@media(pointer:coarse)]:h-11 rounded-lg text-sm font-medium transition-all duration-200 touch-manipulation disabled:opacity-30 disabled:cursor-default"
            style={{
              background: note ? `hsl(${color.h} ${color.s}% ${color.l}% / 0.25)` : 'hsl(220 15% 12%)',
              color: note ? `hsl(${color.h} ${color.s}% ${color.l}%)` : 'hsl(220 10% 60%)',
              border: note ? `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.55)` : '1px solid hsl(220 15% 18%)',
            }}
          >
            {note ?? i + 1}
          </button>
        ))}
      </div>
    </div>
  );
};
