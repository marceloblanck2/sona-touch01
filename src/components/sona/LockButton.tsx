// Holds the current note in the background, like a sustain pedal.

import React from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { HSLColor } from '../../utils/colorUtils';

interface LockButtonProps {
  lockedNote: string | null;
  onToggle: () => void;
  color: HSLColor;
}

export const LockButton: React.FC<LockButtonProps> = ({ lockedNote, onToggle, color }) => {
  const Icon = lockedNote ? Lock : LockOpen;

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
      className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 touch-manipulation"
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
      title="Travar ou soltar a nota (barra de espaço)"
    >
      <Icon size={14} />
      <span>{lockedNote ? `Travada ${lockedNote}` : 'Travar'}</span>
    </button>
  );
};
