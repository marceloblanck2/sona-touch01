// SØNA Touch 01 — Tonal Field Selector
// Two boxes: which of the 12 notes, and which scale.
// "Fluid glissando" is the free mode (no scale), the same as the Livre switch.

import React from 'react';
import {
  TonalField,
  NOTE_NAMES,
  SCALE_CHOICES,
  buildTonalField,
  buildScaleZoneFields,
  scaleZoneSetOf,
  ScaleZoneSet,
} from '../../audio/scales/MUSICAL_PRESETS';
import { HSLColor } from '../../utils/colorUtils';

interface TonalFieldSelectorProps {
  currentField: TonalField | null;
  onSelect: (field: TonalField | null) => void;
  /** Scales of the zones, left to right, when the pad is split by scale (empty = one scale). */
  scaleZones?: TonalField[];
  onScaleZones?: (fields: TonalField[]) => void;
  accentColor: HSLColor;
}

const GLISSANDO = 'glissando';

export const TonalFieldSelector: React.FC<TonalFieldSelectorProps> = ({
  currentField,
  onSelect,
  scaleZones = [],
  onScaleZones,
  accentColor,
}) => {
  const zoned = scaleZones.length > 1;
  const zoneSet = zoned ? scaleZoneSetOf(scaleZones) : null;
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
    if (zoned && onScaleZones) {
      // same tonic in every zone
      onScaleZones(scaleZones.map((f) => buildTonalField(Number(value), f.scaleKey)));
      return;
    }
    onSelect(buildTonalField(Number(value), scaleKey === GLISSANDO ? 'major' : scaleKey));
  };

  // Off = one scale for the whole pad (the one of the first zone, if the zones were on).
  // Major or Minor = four zones, left to right, each with its own scale on the same tonic.
  const changeZoneSet = (set: ScaleZoneSet | 'off') => {
    if (set === 'off') {
      if (zoned) onSelect(buildTonalField(rootPc, scaleZones[0].scaleKey));
      return;
    }
    if (set === zoneSet || !onScaleZones) return;
    onScaleZones(buildScaleZoneFields(rootPc, set));
  };

  const changeScale = (value: string) => {
    onSelect(value === GLISSANDO ? null : buildTonalField(rootPc, value));
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            Note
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

        {!zoned && (
          <label className="space-y-1">
            <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
              Scale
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
              <option value={GLISSANDO}>Fluid glissando</option>
            </select>
          </label>
        )}
      </div>

      {currentField && currentField.id !== 'tonal-free' && onScaleZones && (
        <div className="space-y-1">
          <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            Scale zones
          </span>
          <div className="grid grid-cols-3 gap-2">
            {([['off', 'Off'], ['major', 'Major'], ['minor', 'Minor']] as const).map(([key, label]) => {
              const active = key === 'off' ? !zoned : zoneSet === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => changeZoneSet(key)}
                  aria-pressed={active}
                  className="h-9 rounded-lg text-xs font-medium transition-all"
                  style={{
                    background: active
                      ? `hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}% / 0.2)`
                      : 'hsl(220 15% 12%)',
                    border: active
                      ? `1px solid hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}% / 0.45)`
                      : '1px solid hsl(220 15% 18%)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-muted-foreground/70">
            {zoned
              ? zoneSet === 'minor'
                ? 'Minor, minor pentatonic, harmonic minor, chromatic. The first touch picks the scale; drag freely. One timbre.'
                : 'Major, major pentatonic, whole tone, chromatic. The first touch picks the scale; drag freely. One timbre.'
              : 'Or split the pad into four scales on the same tonic.'}
          </p>
        </div>
      )}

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
