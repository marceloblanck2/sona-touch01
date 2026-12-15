// SØNA Touch 01 — Tonal Field Selector
// Two boxes: which of the 12 notes, and which scale.
// "Glissando fluido" is the free mode (no scale), the same as the Livre switch.

import React from 'react';
import {
  TonalField,
  NOTE_NAMES,
  SCALE_CHOICES,
  buildTonalField,
} from '../../audio/scales/MUSICAL_PRESETS';
import { HSLColor } from '../../utils/colorUtils';

interface TonalFieldSelectorProps {
  currentField: TonalField | null;
  onSelect: (field: TonalField | null) => void;
  accentColor: HSLColor;
}

const GLISSANDO = 'glissando';

export const TonalFieldSelector: React.FC<TonalFieldSelectorProps> = ({
  currentField,
  onSelect,
  accentColor,
}) => {
  const rootPc = currentField ? currentField.rootMidi % 12 : 2;
  const scaleKey =
    currentField && currentField.id !== 'tonal-free' ? currentField.scaleKey : GLISSANDO;

  const selectStyle: React.CSSProperties = {
    background: 'hsl(220 15% 12%)',
    border: `1px solid hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}% / 0.3)`,
  };
  const selectClass =
    'h-9 w-full rounded-lg px-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring';

  const changeNote = (value: string) => {
    onSelect(buildTonalField(Number(value), scaleKey === GLISSANDO ? 'major' : scaleKey));
  };
  const changeScale = (value: string) => {
    onSelect(value === GLISSANDO ? null : buildTonalField(rootPc, value));
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            Nota
          </span>
          <select
            className={selectClass}
            style={selectStyle}
            value={rootPc}
            onChange={(e) => changeNote(e.target.value)}
          >
            {NOTE_NAMES.map((name, pc) => (
              <option key={name} value={pc}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            Escala
          </span>
          <select
            className={selectClass}
            style={selectStyle}
            value={scaleKey}
            onChange={(e) => changeScale(e.target.value)}
          >
            {SCALE_CHOICES.map((scale) => (
              <option key={scale.key} value={scale.key}>
                {scale.label}
              </option>
            ))}
            <option value={GLISSANDO}>Glissando fluido</option>
          </select>
        </label>
      </div>

      {currentField && currentField.id !== 'tonal-free' && (
        <p
          className="text-[10px] tracking-wider uppercase"
          style={{ color: `hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}%)` }}
        >
          {currentField.emotionalCharacter}
        </p>
      )}
    </div>
  );
};
