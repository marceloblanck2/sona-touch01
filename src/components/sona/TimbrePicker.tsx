// Level 1: only the timbres, with the same rules as the control panel.

import React from 'react';
import type { Timbre } from '../../audio/AudioEngine';
import type { HSLColor } from '../../utils/colorUtils';
import { TIMBRE_LABELS, TIMBRE_ORDER } from './ControlPanel';

interface TimbrePickerProps {
  timbres: Timbre[];
  onChange: (timbres: Timbre[]) => void;
  color: HSLColor;
  scaleZoned: boolean;
  title: string;
  hint: string;
}

export const TimbrePicker: React.FC<TimbrePickerProps> = ({ timbres, onChange, color, scaleZoned, title, hint }) => {
  const toggle = (option: Timbre) => {
    if (scaleZoned) return onChange([option]);
    const next = timbres.includes(option)
      ? timbres.filter((t) => t !== option)
      : TIMBRE_ORDER.filter((t) => t === option || timbres.includes(t));
    if (next.length > 0) onChange(next);
  };
  return (
    <div className="space-y-1">
      <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{title}</span>
      <div className="grid grid-cols-4 gap-2">
        {TIMBRE_ORDER.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => toggle(option)}
            aria-pressed={timbres.includes(option)}
            className="h-11 rounded-lg text-xs font-medium"
            style={{
              background: timbres.includes(option) ? `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)` : 'hsl(220 15% 12%)',
              border: timbres.includes(option) ? `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.45)` : '1px solid hsl(220 15% 18%)',
            }}
          >
            {TIMBRE_LABELS[option]}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground/80">{hint}</p>
    </div>
  );
};
