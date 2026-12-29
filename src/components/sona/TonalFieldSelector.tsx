// SØNA Touch 01: Tonal Field Selector
// Key + Scale: Major and Minor are one tap, every other scale opens under "More scales".
// "Split the pad" turns Major or Minor into four scale zones.

import { useTr } from '../../i18n';
import React, { useState } from 'react';
import {
  TonalField,
  NOTE_NAMES,
  SCALE_CHOICES,
  SCALE_ZONE_SETS,
  buildTonalField,
  buildScaleZoneFields,
  scaleZoneSetOf,
  scaleMoodOf,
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
  /** Guide step: that control is circled, and the ones not taught yet stay out of the way. */
  focus?: 'tonal' | 'key' | 'mood' | 'split' | 'scales';
  /** One line, key and scale (the copy under the pad). */
  compact?: boolean;
}

const ORDER = ['tonal', 'key', 'mood', 'split', 'scales'] as const;
const RING = 'rounded-lg p-1 ring-4 ring-foreground';

const GLISSANDO = 'glissando';

// the one scale a mood stands for when the pad is not split
const MOOD_SCALE: Record<ScaleZoneSet, string> = { major: 'major', minor: 'natural_minor' };

export const TonalFieldSelector: React.FC<TonalFieldSelectorProps> = ({
  currentField,
  onSelect,
  scaleZones = [],
  onScaleZones,
  accentColor,
  focus,
  compact = false,
}) => {
  const taught = (part: (typeof ORDER)[number]) => !focus || ORDER.indexOf(part) <= ORDER.indexOf(focus);
  const ring = (part: (typeof ORDER)[number]) => (focus === part ? RING : '');
  const tr = useTr();
  const zoned = scaleZones.length > 1;
  const [more, setMore] = useState(false);
  const zoneSet = zoned ? scaleZoneSetOf(scaleZones) : null;
  const rootPc = currentField ? currentField.rootMidi % 12 : 2;
  const scaleKey =
    currentField && currentField.id !== 'tonal-free' ? currentField.scaleKey : GLISSANDO;
  const mood: ScaleZoneSet | null = zoned ? zoneSet : scaleMoodOf(scaleKey);
  const scaleInfo = SCALE_CHOICES.find((c) => c.key === scaleKey);

  const accent = `hsl(${accentColor.h} ${accentColor.s}% ${accentColor.l}%`;
  const selectStyle: React.CSSProperties = {
    background: 'hsl(220 15% 12%)',
    border: `1px solid ${accent} / 0.3)`,
  };
  const selectClass =
    'h-10 [@media(pointer:coarse)]:h-11 w-full rounded-lg px-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring';
  const labelClass = 'text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80';

  const changeNote = (value: string) => {
    if (zoned && onScaleZones) {
      // same tonic in every zone
      onScaleZones(scaleZones.map((f) => buildTonalField(Number(value), f.scaleKey)));
      return;
    }
    onSelect(buildTonalField(Number(value), scaleKey === GLISSANDO ? 'major' : scaleKey));
  };

  // Major or Minor: with the pad split it swaps the four zones, otherwise it sets the scale.
  const changeMood = (next: ScaleZoneSet) => {
    if (zoned ? next === mood : scaleKey === MOOD_SCALE[next]) return;
    if (zoned && onScaleZones) onScaleZones(buildScaleZoneFields(rootPc, next));
    else onSelect(buildTonalField(rootPc, MOOD_SCALE[next]));
  };

  // Split the pad: four zones left to right, each with its own scale on the same tonic.
  const changeSplit = (on: boolean) => {
    if (on === zoned) return;
    if (on) {
      onScaleZones?.(buildScaleZoneFields(rootPc, mood ?? 'major'));
    } else {
      onSelect(buildTonalField(rootPc, zoned ? scaleZones[0].scaleKey : 'major'));
    }
  };

  const changeScale = (value: string) => {
    onSelect(buildTonalField(rootPc, value));
    setMore(false);
  };

  const pill = (active: boolean): React.CSSProperties => ({
    background: active ? `${accent} / 0.2)` : 'hsl(220 15% 12%)',
    border: active ? `1px solid ${accent} / 0.45)` : '1px solid hsl(220 15% 18%)',
  });
  const pillClass = 'h-10 [@media(pointer:coarse)]:h-11 rounded-lg text-xs font-medium transition-all';

  const others = SCALE_CHOICES.filter((c) => c.key !== MOOD_SCALE.major && c.key !== MOOD_SCALE.minor);
  const other = zoned ? undefined : others.find((c) => c.key === scaleKey);
  const moreOpen = !zoned && taught('scales') && (more || focus === 'scales');

  const keySelect = (
    <select aria-label={tr('Key')} className={selectClass} style={selectStyle} value={rootPc} onChange={(e) => changeNote(e.target.value)}>
      {NOTE_NAMES.map((name, pc) => (
        <option key={name} value={pc}>
          {name}
        </option>
      ))}
    </select>
  );

  const scaleRow = (
    <div className="space-y-2">
      <div className={`grid gap-2 ${!zoned && taught('scales') ? 'grid-cols-[1fr_1fr_1.4fr]' : 'grid-cols-2'}`}>
        {(['major', 'minor'] as const).map((m) => {
          const active = zoned ? mood === m : scaleKey === MOOD_SCALE[m];
          return (
            <button key={m} type="button" onClick={() => changeMood(m)} aria-pressed={active} className={pillClass} style={pill(active)}>
              {tr(m === 'major' ? 'Major' : 'Minor')}
            </button>
          );
        })}
        {!zoned && taught('scales') && (
          <button type="button" onClick={() => setMore((o) => !o)} aria-expanded={moreOpen} className={`${pillClass} px-1 leading-tight ${focus === 'scales' ? 'ring-4 ring-foreground' : ''}`} style={pill(!!other)}>
            {other ? tr(other.label) : tr('More scales')} ▾
          </button>
        )}
      </div>
      {moreOpen && (
        <div className="grid grid-cols-2 gap-2">
          {others.map((scale) => (
            <button key={scale.key} type="button" onClick={() => changeScale(scale.key)} aria-pressed={scaleKey === scale.key} className={`${pillClass} px-1 leading-tight`} style={pill(scaleKey === scale.key)}>
              {tr(scale.label)}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (compact) {
    return (
      <div className="w-64 max-w-full space-y-2">
        {keySelect}
        {scaleRow}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <label className={`block space-y-1 ${ring('key')}`}>
        <span className={labelClass}>{tr('Key')}</span>
        {keySelect}
      </label>

      <div className={`space-y-1 ${taught('mood') ? ring('mood') : 'invisible'}`}>
        <span className={labelClass}>{tr('Scale')}</span>
        {scaleRow}
      </div>

      {onScaleZones && taught('split') && (
        <div className={`space-y-1 ${ring('split')}`}>
          <span className={labelClass}>{tr('Split the pad in 4 scales')}</span>
          <div className="grid grid-cols-2 gap-2">
            {([false, true] as const).map((on) => (
              <button
                key={String(on)}
                type="button"
                onClick={() => changeSplit(on)}
                aria-pressed={zoned === on}
                className={pillClass}
                style={pill(zoned === on)}
              >
                {tr(on ? 'On' : 'No')}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="text-[11px] leading-snug text-muted-foreground/75">
        {zoned
          ? tr('{v}, left to right. Where a touch starts picks the scale; then drag freely. One timbre.', {
              v: SCALE_ZONE_SETS[mood ?? 'major'].map((k) => tr(SCALE_CHOICES.find((c) => c.key === k)?.label ?? k)).join(', '),
            })
          : scaleInfo
          ? `${tr(scaleInfo.label)}: ${tr(scaleInfo.character)}.`
          : tr('No scale: the pitch glides.')}
      </p>
    </div>
  );
};
