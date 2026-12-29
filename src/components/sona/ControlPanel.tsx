// SØNA Pad v2 - Control Panel Component

import { useTr } from '../../i18n';
import { stepTrail } from '../../utils/trailSteps';
import React from 'react';
import { blockOrder, BlockId } from '../../utils/blockOrder';
import { MappingSelector } from './MappingSelector';
import { ColorPicker } from './ColorPicker';
import { ECHO, echoLabel, MappingOption } from '../../utils/constants';
import { HSLColor } from '../../utils/colorUtils';
import { TonalAxis, ExpressionMode, Timbre } from '../../audio/AudioEngine';

interface ControlPanelProps {
  mappingX: MappingOption;
  mappingY: MappingOption;
  tonalAxis: TonalAxis;
  expressionMode: ExpressionMode;
  color: HSLColor;
  volume: number;
  trailDuration: number;
  glowSize: number;
  onMappingXChange: (value: MappingOption) => void;
  onMappingYChange: (value: MappingOption) => void;
  onTonalAxisChange: (axis: TonalAxis) => void;
  onExpressionModeChange: (mode: ExpressionMode) => void;
  timbres: Timbre[];
  onTimbresChange: (timbres: Timbre[]) => void;
  onColorChange: (color: HSLColor) => void;
  onVolumeChange: (volume: number) => void;
  onTrailDurationChange: (duration: number) => void;
  onGlowSizeChange: (size: number) => void;
  echoTime: number; // note value in beats
  tempo: number;
  tempoControl?: React.ReactNode;
  onEchoTimeChange: (seconds: number) => void;
  isTonal: boolean;
  onModeChange: (mode: 'tonal' | 'free') => void;
  fieldSelector?: React.ReactNode;
  /** True when the pad is split by scale: timbre zones are off and one timbre is chosen. */
  scaleZoned?: boolean;
  /** Guide: one control of phase 2, ringed, or all four once the phase is done. */
  only?: 'size' | 'trail' | 'echo' | 'color' | 'volume' | 'params' | 'tonal' | 'key' | 'mood' | 'split' | 'scales';
  /** In the guide: show the tonal controls with the parameters. */
  withTonal?: boolean;
  /** Full app: blocks used recently, newest first. */
  recent?: BlockId[];
}

// 'current' (Atual) is still in the engine but not offered for now
export const TIMBRE_ORDER = ['pure', 'light', 'heavy', 'perc'] as const;
export const TIMBRE_LABELS = { pure: 'Air', light: 'Metal', heavy: 'Velvet', perc: 'Hit' } as const;

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

interface InlineStepperProps {
  label: string;
  value: string;
  color: HSLColor;
  onMinus: () => void;
  onPlus: () => void;
  disabled?: boolean;
}

const InlineStepper: React.FC<InlineStepperProps> = ({
  label,
  value,
  color,
  onMinus,
  onPlus,
  disabled = false,
}) => {
  const tr = useTr();
  return (
    <div
      className="grid grid-cols-[104px_32px_52px_32px] items-center gap-2 justify-start"
      style={disabled ? { opacity: 0.35, pointerEvents: 'none' } : undefined}
    >
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground text-left">
        {tr(label)}
      </div>

      <button
        type="button"
        onClick={onMinus}
        className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 rounded-md border text-base leading-none active:scale-95 transition"
        style={{
          borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.25)`,
          color: `hsl(${color.h} ${color.s}% ${color.l}%)`,
          background: `hsl(${color.h} ${color.s}% ${color.l}% / 0.05)`,
        }}
        aria-label={tr('Decrease {label}', { label: tr(label) })}
      >
        –
      </button>

      <div className="text-sm text-center text-foreground/90">
        {tr(value)}
      </div>

      <button
        type="button"
        onClick={onPlus}
        className="h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11 rounded-md border text-base leading-none active:scale-95 transition"
        style={{
          borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.25)`,
          color: `hsl(${color.h} ${color.s}% ${color.l}%)`,
          background: `hsl(${color.h} ${color.s}% ${color.l}% / 0.05)`,
        }}
        aria-label={tr('Increase {label}', { label: tr(label) })}
      >
        +
      </button>
    </div>
  );
};

interface PillButtonProps {
  active: boolean;
  label: string;
  color: HSLColor;
  onClick: () => void;
}

const PillButton: React.FC<PillButtonProps> = ({
  active,
  label,
  color,
  onClick,
}) => {
  const tr = useTr();
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-9 [@media(pointer:coarse)]:min-h-11 px-3 py-1.5 rounded-md border text-[11px] uppercase tracking-[0.12em] transition active:scale-95"
      style={{
        borderColor: active
          ? `hsl(${color.h} ${color.s}% ${color.l}% / 0.65)`
          : `hsl(${color.h} ${color.s}% ${color.l}% / 0.18)`,
        color: active
          ? `hsl(${color.h} ${color.s}% ${color.l}%)`
          : `hsl(${color.h} ${color.s}% ${color.l}% / 0.62)`,
        background: active
          ? `hsl(${color.h} ${color.s}% ${color.l}% / 0.14)`
          : `hsl(${color.h} ${color.s}% ${color.l}% / 0.04)`,
      }}
    >
      {tr(label)}
    </button>
  );
};

/** The timbres, on their own: they come first on the page, above the scenes. */
export const TimbreSection: React.FC<Pick<ControlPanelProps, 'timbres' | 'onTimbresChange' | 'color' | 'scaleZoned'>> = ({
  timbres,
  onTimbresChange,
  color,
  scaleZoned = false,
}) => {
  const tr = useTr();
  const zoned = timbres.length > 1;

  // Fixed left to right order; at least one timbre stays selected
  const toggleTimbre = (option: Timbre) => {
    if (scaleZoned) {
      onTimbresChange([option]); // scale zones: a single timbre, chosen here
      return;
    }
    const next = timbres.includes(option)
      ? timbres.filter((t) => t !== option)
      : TIMBRE_ORDER.filter((t) => t === option || timbres.includes(t));
    if (next.length > 0) onTimbresChange(next);
  };

  return (
    <>
      <div className="space-y-1">
        <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {tr('Timbre')}
        </label>
        <div className="grid grid-cols-4 gap-2">
          {TIMBRE_ORDER.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => toggleTimbre(option)}
              aria-pressed={timbres.includes(option)}
              className="h-9 [@media(pointer:coarse)]:h-11 rounded-lg text-xs font-medium transition-all"
              style={{
                background:
                  timbres.includes(option)
                    ? `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)`
                    : 'hsl(220 15% 12%)',
                border:
                  timbres.includes(option)
                    ? `1px solid hsl(${color.h} ${color.s}% ${color.l}% / 0.45)`
                    : '1px solid hsl(220 15% 18%)',
              }}
            >
              {TIMBRE_LABELS[option]}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground/70">
          {scaleZoned
            ? tr('Scale zones are on: one timbre for the whole pad.')
            : zoned
            ? tr('{n} zones, left to right. Pan is locked per zone, intensity is the same, pitch is on the Y axis.', { n: timbres.length })
            : tr('Select more than one timbre to split the pad into zones.')}
        </p>
      </div>

    </>
  );
};

export const ControlPanel: React.FC<ControlPanelProps> = ({
  mappingX,
  mappingY,
  tonalAxis,
  expressionMode,
  color,
  volume,
  trailDuration,
  glowSize,
  onMappingXChange,
  onMappingYChange,
  onTonalAxisChange,
  onExpressionModeChange,
  timbres,
  onTimbresChange,
  onColorChange,
  onVolumeChange,
  onTrailDurationChange,
  onGlowSizeChange,
  echoTime,
  tempo,
  tempoControl,
  onEchoTimeChange,
  isTonal,
  onModeChange,
  fieldSelector,
  scaleZoned = false,
  only,
  withTonal = false,
  recent = [],
}) => {
  const tr = useTr();
  // Below the shortest repeat time the stepper turns the echo off.
  const stepEcho = (direction: 1 | -1) => {
    const steps: number[] = [...ECHO.DIVISIONS];
    const at = Math.max(0, steps.indexOf(echoTime));
    onEchoTimeChange(steps[Math.max(0, Math.min(steps.length - 1, at + direction))]);
  };

  const zoned = timbres.length > 1;
  const onlyPerc = timbres.length === 1 && timbres[0] === 'perc';

  // Panel order: mode, timbres, the colour (under the timbres in Free, under the levels in
  // Tonal, where it only tints the background), the levels, and the mapping at the end.
  const modeBlock = (
    <>
      <div className="space-y-2">
        <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {tr('Mode')}
        </label>
        <div className={`flex gap-2 ${only === 'tonal' ? 'w-fit rounded-lg p-1 ring-4 ring-foreground' : ''}`}>
          <PillButton
            active={isTonal}
            label="Tonal"
            color={color}
            onClick={() => onModeChange('tonal')}
          />
          <PillButton
            active={!isTonal}
            label="Free"
            color={color}
            onClick={() => onModeChange('free')}
          />
        </div>
        <p className="text-[10px] text-muted-foreground/70">
          {tr(isTonal
            ? 'Notes snap to a scale, so every touch sounds musical.'
            : 'The pitch glides with your finger, like a string or a theremin.')}
        </p>
        {isTonal && fieldSelector}
      </div>

    </>
  );

  const show = (name: 'size' | 'trail' | 'echo' | 'volume') => !only || only === 'params' || only === name;
  const ring = (name: string) => (only === name ? 'w-fit rounded-lg py-1 pl-1 pr-4 ring-4 ring-foreground' : '');

  const levelsBlock = (
    <>
      <div className="space-y-2 pt-1">
        {show('volume') && (
        <div className={ring('volume')}>
        <InlineStepper
          label="Volume"
          value={`${Math.round(volume * 100)}%`}
          color={color}
          onMinus={() => onVolumeChange(clamp(volume - 0.08, 0, 1))}
          onPlus={() => onVolumeChange(clamp(volume + 0.08, 0, 1))}
        />
        </div>
        )}

        {show('size') && (
        <div className={ring('size')}>
        <InlineStepper
          label="Brush Size"
          value={`${Math.round(glowSize * 100)}%`}
          color={color}
          onMinus={() => onGlowSizeChange(clamp(glowSize - 0.15, 0.3, 3))}
          onPlus={() => onGlowSizeChange(clamp(glowSize + 0.15, 0.3, 3))}
        />
        </div>
        )}

        {show('trail') && (
        <div className={ring('trail')}>
        <InlineStepper
          label="Trail/Reverb"
          value={trailDuration > 0 ? `${trailDuration.toFixed(1)}s` : 'Off'}
          color={color}
          onMinus={() => onTrailDurationChange(stepTrail(trailDuration, -1))}
          onPlus={() => onTrailDurationChange(stepTrail(trailDuration, 1))}
        />
        </div>
        )}

        {show('echo') && (
        <div className={ring('echo')}>
        <InlineStepper
          label="Echo Time"
          value={echoLabel(onlyPerc ? 0 : echoTime)}
          color={color}
          disabled={onlyPerc}
          onMinus={() => stepEcho(-1)}
          onPlus={() => stepEcho(1)}
        />
        </div>
        )}
        {!only && tempoControl}
        {!only && <p className="pt-1 text-[10px] leading-snug text-muted-foreground/70">
          {tr('Trail/Reverb: how long the light trail and the room reverb last. Echo Time: the note value between the repeats of a quick tap, at {tempo} BPM (the same tempo as in Compose).', { tempo })}
        </p>}
      </div>
    </>
  );

  const colorBlock = (
    <>
      <div className="space-y-1">
        <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {/* In Tonal the notes have their own colours: this one only tints the background */}
          {tr(isTonal ? 'Background' : 'Brush Color')}
        </label>
        <ColorPicker color={color} onChange={onColorChange} />
      </div>
    </>
  );

  if (only === 'tonal' || only === 'key' || only === 'mood' || only === 'split' || only === 'scales') {
    return <div className="space-y-4">{modeBlock}</div>;
  }

  if (only) {
    return (
      <div className="space-y-4">
        {only === 'params' && withTonal && modeBlock}
        {(only === 'color' || only === 'params') && <div className={only === 'color' ? 'rounded-lg p-1 ring-4 ring-foreground' : ''}>{colorBlock}</div>}
        {only !== 'color' && levelsBlock}
      </div>
    );
  }

  // the blocks sit straight in the parent's column, so they can change places with scenes and timbres
  const block = (id: BlockId, content: React.ReactNode) => (
    <div data-block={id} className="border-b border-border/30 pb-4" style={{ order: blockOrder(recent, id, isTonal) }}>
      {content}
    </div>
  );

  return (
    <div className="contents">
      {block('mode', modeBlock)}
      {block('color', colorBlock)}
      {block('levels', levelsBlock)}
      <details data-block="advanced" style={{ order: blockOrder(recent, 'advanced', isTonal) }}>
        <summary className="cursor-pointer select-none py-1 [@media(pointer:coarse)]:py-3 text-[10px] uppercase tracking-[0.18em] text-muted-foreground hover:text-foreground">
          {tr('Advanced: axes and mapping')}
        </summary>
        <div className="space-y-4 pt-3">
{zoned ? (
            <p className="text-[10px] text-muted-foreground/70">
              {tr('With zones, pan and intensity are locked and pitch is on the Y axis. Axis, expression and mapping return with a single timbre.')}
            </p>
          ) : isTonal ? (
<>
      <div className="space-y-2 pt-1">
        <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {tr('Tonal axis and expression')}
        </label>

        <div className="space-y-1">
          <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            {tr('Tonal Axis')}
          </div>

          <div className="flex flex-wrap gap-2">
            <PillButton
              active={tonalAxis === 'x'}
              label="X"
              color={color}
              onClick={() => onTonalAxisChange('x')}
            />

            <PillButton
              active={tonalAxis === 'y'}
              label="Y"
              color={color}
              onClick={() => onTonalAxisChange('y')}
            />
          </div>
        </div>

        <div className="space-y-1 pt-1">
          <div className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground/80">
            {tr('Expression')}
          </div>

          <div className="flex flex-wrap gap-2">
            <PillButton
              active={expressionMode === 'pan'}
              label="Pan"
              color={color}
              onClick={() => onExpressionModeChange('pan')}
            />

            <PillButton
              active={expressionMode === 'intensity'}
              label="Intensity"
              color={color}
              onClick={() => onExpressionModeChange('intensity')}
            />

            <PillButton
              active={expressionMode === 'delay'}
              label="Delay"
              color={color}
              onClick={() => onExpressionModeChange('delay')}
            />
          </div>
        </div>
      </div>

</>
) : (
<>
      <div className="space-y-2">
        <label className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {tr('Free mapping')}
        </label>

        <MappingSelector
          axis="X"
          value={mappingX}
          onChange={onMappingXChange}
          color={color}
        />

        <MappingSelector
          axis="Y"
          value={mappingY}
          onChange={onMappingYChange}
          color={color}
        />
      </div>

</>
)}
        </div>
      </details>
    </div>
  );
};
