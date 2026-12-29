// SØNA Touch 01: Tonal Field Selector
// Key + Mood (Major or Minor) are the quick choices. "Split the pad" turns the mood into four
// scale zones. Every other scale is under "More scales".
// "Fluid glissando" is the free mode (no scale), the same as the Free switch.

import { useTr } from '../../i18n';
import React from 'react';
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
    if (next === mood) return;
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
    onSelect(value === GLISSANDO ? null : buildTonalField(rootPc, value));
  };

  const pill = (active: boolean): React.CSSProperties => ({
    background: active ? `${accent} / 0.2)` : 'hsl(220 15% 12%)',
    border: active ? `1px solid ${accent} / 0.45)` : '1px solid hsl(220 15% 18%)',
  });
  const pillClass = 'h-10 [@media(pointer:coarse)]:h-11 rounded-lg text-xs font-medium transition-all';

  if (compact) {
    return (
      <div className="grid grid-cols-[88px_1fr] gap-2">
        <select aria-label={tr('Key')} className={selectClass} style={selectStyle} value={rootPc} onChange={(e) => changeNote(e.target.value)}>
          {NOTE_NAMES.map((name, pc) => (
            <option key={name} value={pc}>{name}</option>
          ))}
        </select>
        {zoned ? (
          <div className="grid grid-cols-2 gap-2">
            {(['major', 'minor'] as const).map((m) => (
              <button key={m} type="button" onClick={() => changeMood(m)} aria-pressed={mood === m} className={pillClass} style={pill(mood === m)}>
                {tr(m === 'major' ? 'Major' : 'Minor')}
              </button>
            ))}
          </div>
        ) : (
          <select aria-label={tr('Scale')} className={selectClass} style={selectStyle} value={scaleKey} onChange={(e) => changeScale(e.target.value)}>
            {SCALE_CHOICES.map((scale) => (
              <option key={scale.key} value={scale.key}>{tr(scale.label)}</option>
            ))}
            <option value={GLISSANDO}>{tr('Fluid glissando')}</option>
          </select>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <label className={`space-y-1 ${ring('key')}`}>
          <span className={labelClass}>{tr('Key')}</span>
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

        <div className={`space-y-1 ${taught('mood') ? ring('mood') : 'invisible'}`}>
          <span className={labelClass}>{tr('Mood')}</span>
          <div className="grid grid-cols-2 gap-2">
            {(['major', 'minor'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => changeMood(m)}
                aria-pressed={mood === m}
                className={pillClass}
                style={pill(mood === m)}
              >
                {tr(m === 'major' ? 'Major' : 'Minor')}
              </button>
            ))}
          </div>
        </div>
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

      {!zoned && taught('scales') && (
        <details className={`group ${ring('scales')}`} open={focus === 'scales' || undefined}>
          <summary className="cursor-pointer select-none text-[11px] text-muted-foreground/80 hover:text-foreground py-1 [@media(pointer:coarse)]:py-3">
            {tr('More scales')}
          </summary>
          <label className="block space-y-1 pt-1">
            <span className={labelClass}>{tr('Scale')}</span>
            <select
              className={selectClass}
              style={selectStyle}
              value={scaleKey}
              onChange={(e) => changeScale(e.target.value)}
            >
              {SCALE_CHOICES.map((scale) => (
                <option key={scale.key} value={scale.key}>
                  {tr(scale.label)}
                </option>
              ))}
              <option value={GLISSANDO}>{tr('Fluid glissando')}</option>
            </select>
          </label>
        </details>
      )}
    </div>
  );
};
