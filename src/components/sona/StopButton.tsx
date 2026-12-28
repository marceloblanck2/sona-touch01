// SØNA Pad v2 - Global Stop Button

import { useTr } from '../../i18n';
import React from 'react';
import { Square } from 'lucide-react';
import { HSLColor } from '../../utils/colorUtils';

interface StopButtonProps {
  onStop: () => void;
  color: HSLColor;
  activeVoices: number;
}

export const StopButton: React.FC<StopButtonProps> = ({
  onStop,
  color,
  activeVoices,
}) => {
  const tr = useTr();
  const hasActiveAudio = activeVoices > 0;

  return (
    <button
      type="button"
      // pointerdown so it also answers to a second finger while the first is on the pad
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onStop();
      }}
      // keyboard activation only (detail is 0), so a tap does not stop twice
      onClick={(e) => {
        if (e.detail === 0) onStop();
      }}
      className="flex items-center gap-2 px-4 py-2 [@media(pointer:coarse)]:min-h-11 rounded-lg touch-manipulation text-sm font-medium transition-all duration-200"
      style={{
        background: hasActiveAudio 
          ? 'hsl(0 70% 50% / 0.2)' 
          : 'hsl(220 15% 12%)',
        color: hasActiveAudio
          ? 'hsl(0 70% 65%)'
          : 'hsl(220 10% 45%)',
        border: hasActiveAudio
          ? '1px solid hsl(0 70% 50% / 0.4)'
          : '1px solid hsl(220 15% 18%)',
        boxShadow: hasActiveAudio
          ? '0 0 15px hsl(0 70% 50% / 0.2)'
          : 'none',
      }}
      title={tr('Stop all sound')}
    >
      <Square size={14} fill={hasActiveAudio ? 'currentColor' : 'none'} />
      <span>{tr('Stop')}</span>
    </button>
  );
};
