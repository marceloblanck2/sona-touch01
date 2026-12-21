// SØNA Touch 01 — Tonal Field Selector
// Two boxes: which of the 12 notes, and which scale.
// "Fluid glissando" is the free mode (no scale), the same as the Livre switch.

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
  const zoneCount = zoned ? scaleZones.length : 1;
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

  // 1 = one scale for the pad; 2 to 4 = that many zones. Keeps the scales already chosen and fills
  // the new zones with scales not used yet.
  const changeZoneCount = (n: number) => {
    if (n === zoneCount) return;
    if (n === 1) {
      onSelect(buildTonalField(rootPc, zoned ? scaleZones[0].scaleKey : 'major'));
      return;
    }
    if (!onScaleZones) return;
    const keys = zoned
      ? scaleZones.map((f) => f.scaleKey)
      : [scaleKey === GLISSANDO ? 'major' : scaleKey];
    const spare = SCALE_CHOICES.map((c) => c.key).filter((k) => !keys.includes(k));
    while (keys.length < n) keys.push(spare.shift() ?? 'major');
    onScaleZones(keys.slice(0, n).map((k) => buildTonalField(rootPc, k)));
  };

  const changeZoneScale = (zone: number, key: string) => {
    if (!onScaleZones) return;
    onScaleZones(scaleZones.map((f, i) => (i === zone ? buildTonalField(rootPc, key) : f)));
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
          <div className="grid grid-cols-4 gap-2">
            {[1, 2, 3, 4].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => changeZoneCount(n)}
                aria-pressed={zoneCount === n}
                className="h-9 rounded-lg text-xs font-medium transition-all"
                style={{
                  background:
                    zoneCount === n
                      ? `hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}% / 0.2)`
                      : 'hsl(220 15% 12%)',
                  border:
                    zoneCount === n
                      ? `1px solid hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}% / 0.45)`
                      : '1px solid hsl(220 15% 18%)',
                }}
              >
                {n === 1 ? 'Off' : n}
              </button>
            ))}
          </div>
          {zoned && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {scaleZones.map((f, i) => (
                <label key={i} className="space-y-1">
                  <span className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
                    Zone {i + 1}
                  </span>
                  <select
                    className={selectClass}
                    style={selectStyle}
                    value={f.scaleKey}
                    onChange={(e) => changeZoneScale(i, e.target.value)}
                  >
                    {SCALE_CHOICES.map((scale) => (
                      <option key={scale.key} value={scale.key}>
                        {scale.label}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}
          <p className="text-[10px] text-muted-foreground/70">
            {zoned
              ? 'The first touch picks the scale; you can drag into any zone. One timbre only.'
              : 'Split the pad into 2 to 4 scales on the same tonic.'}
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
