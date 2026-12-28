// Holds the current note in the background, like a sustain pedal.

import React from 'react';
import { Pin, PinOff } from 'lucide-react';
import { HSLColor } from '../../utils/colorUtils';

interface LockButtonProps {
  lockedNote: string | null;
  onToggle: () => void;
  color: HSLColor;
  label?: string;
  holdingLabel?: string;
}

export const LockButton: React.FC<LockButtonProps> = ({ lockedNote, onToggle, color, label = 'Hold', holdingLabel = 'Holding' }) => {
  const Icon = lockedNote ? Pin : PinOff;

  return (
    <button
      type="button"
      // pointerdown so it also answers to a second finger while the first is on the pad
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onToggle();
      }}
      aria-pressed={!!lockedNote}
      className="flex items-center gap-2 px-4 py-2 [@media(pointer:coarse)]:min-h-11 rounded-lg text-sm font-medium transition-all duration-200 touch-manipulation"
      style={{
        background: lockedNote
          ? `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)`
          : 'hsl(220 15% 12%)',
        color: lockedNote
          ? `hsl(${color.h} ${color.s}% ${color.l}%)`
          : 'hsl(220 10% 60%)',
        border: lockedNote
          ? `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.45)`
          : '1px solid hsl(220 15% 18%)',
      }}
      title="Hold the note after you lift your finger, press again to release (space bar)"
    >
      <Icon size={14} />
      <span>{lockedNote ? `${holdingLabel} ${lockedNote}` : label}</span>
    </button>
  );
};
