// Compose mode: the loop button, its controls and the recorded line.
import { useTr } from '../../i18n';
import React, { useEffect, useState } from 'react';
import { Circle, Check, Square, Play, Trash2, Undo2, Minus, Plus, X, Pencil } from 'lucide-react';
import { Looper, BPM, METERS, MAX_BARS, MAX_LINES, Meter, LoopEvent } from '../../loop/looper';
import { HSLColor } from '../../utils/colorUtils';
import type { ComposeStep } from '../../levels/levels';

type Part = 'tempo' | 'loop' | 'clear' | 'quantize' | 'edit' | 'addline' | 'removeline' | 'volume';
/** In the guide, only what the step under way is about. */
const GUIDE_PARTS: Record<ComposeStep, Part[]> = {
  tempo: ['tempo'], sound: [], rec: ['loop', 'clear'], listen: ['loop'], quantize: ['loop', 'quantize'], edit: ['edit'],
  listen2: ['loop'], line: ['loop', 'addline'], levels: ['loop', 'volume'], remove: ['loop', 'removeline', 'volume'],
};

/** Re-renders the caller on every frame, so it follows the looper. */
export function useFrame() {
  const [, setFrame] = useState(0);
  useEffect(() => {
    let id = requestAnimationFrame(function next() {
      setFrame((n) => n + 1);
      id = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(id);
  }, []);
}

/** Line 1 takes the brush colour; the others keep their own, to be told apart. */
export const lineColor = (line: number, ink: string) => [ink, 'hsl(0 0% 85%)', 'hsl(45 85% 60%)', 'hsl(160 60% 55%)'][line];

const GRID_LABELS = { 0: 'Off', 1: '1/4', 2: '1/8', 4: '1/16' } as const;

const box = 'flex items-center justify-center gap-2 px-3 min-h-11 rounded-lg border text-sm font-medium touch-manipulation disabled:opacity-40';
const recordingStyle = { borderColor: 'hsl(0 70% 50% / 0.5)', background: 'hsl(0 70% 50% / 0.3)', color: 'hsl(0 80% 70%)' };
const plain = { borderColor: 'hsl(220 15% 18%)', background: 'hsl(220 15% 12%)', color: 'hsl(220 10% 70%)' };

export const LoopButton: React.FC<{ looper: Looper; onPress: () => void }> = ({ looper, onPress }) => {
  useFrame();
  const tr = useTr();
  const { countBeat } = looper.progress();
  const [Icon, label] = {
    empty: [Circle, 'Rec'],
    countIn: [Circle, String(countBeat)],
    recording: [Check, 'OK'],
    closing: [Check, '...'],
    playing: [Square, 'Stop loop'],
    stopped: [Play, 'Play loop'],
  }[looper.state] as [typeof Circle, string];
  const red = looper.state === 'countIn' || looper.state === 'recording' || looper.state === 'closing';
  return (
    <button
      type="button"
      // pointerdown: exact timing, and it answers while another finger is on the pad
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onPress(); }}
      onClick={(e) => { if (e.detail === 0) onPress(); }}
      className={`${box} min-w-28`}
      style={red || looper.state === 'empty'
        ? { borderColor: 'hsl(0 70% 50% / 0.5)', background: `hsl(0 70% 50% / ${red ? 0.3 : 0.12})`, color: 'hsl(0 80% 70%)' }
        : plain}
    >
      <Icon size={14} />
      <span>{tr(label)}</span>
    </button>
  );
};

/** −, BPM, + and Tap. One tempo for the loop and for the echo; fixed while something is recorded. */
const TempoButtons: React.FC<{ looper: Looper }> = ({ looper }) => {
  const tr = useTr();
  const empty = looper.state === 'empty';
  return (
    <>
      <button type="button" aria-label={tr('Slower')} className={box} style={plain} disabled={!empty} onClick={() => looper.setBpm(looper.bpm - BPM.STEP)}>
        <Minus size={14} />
      </button>
      <span className="w-16 text-center tabular-nums">{looper.bpm} BPM</span>
      <button type="button" aria-label={tr('Faster')} className={box} style={plain} disabled={!empty} onClick={() => looper.setBpm(looper.bpm + BPM.STEP)}>
        <Plus size={14} />
      </button>
      <button type="button" className={box} style={plain} disabled={!empty}
        // pointerdown: the tempo is measured at the moment of the touch
        onPointerDown={(e) => { e.preventDefault(); if (empty) looper.tap(e.timeStamp / 1000); }}
        onClick={(e) => { if (e.detail === 0) looper.tap(e.timeStamp / 1000); }}>
        Tap
      </button>
    </>
  );
};

/** The tempo row under Echo Time, outside Compose's panel. */
export const TempoControl: React.FC<{ looper: Looper }> = ({ looper }) => {
  const tr = useTr();
  useFrame();
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-end gap-1 text-sm text-muted-foreground">
        <TempoButtons looper={looper} />
      </div>
      {looper.state !== 'empty' && (
        <p className="text-right text-[10px] text-muted-foreground/70">{tr('Tempo fixed by the loop. Clear it in Compose to change.')}</p>
      )}
    </div>
  );
};

/** One path per finger stroke: left to right is time, height is the pad height. */
function strokes(events: LoopEvent[], length: number): string[] {
  const open = new Map<number, string>();
  const done: string[] = [];
  events.forEach((e) => {
    const point = `${((e.t / length) * 100).toFixed(2)} ${(4 + e.y * 52).toFixed(1)}`;
    if (e.type === 'down') open.set(e.id, `M${point} l0.2 0`);
    else if (open.has(e.id)) open.set(e.id, `${open.get(e.id)} L${point}`);
    if (e.type === 'up' && open.has(e.id)) {
      done.push(open.get(e.id)!);
      open.delete(e.id);
    }
  });
  return [...done, ...open.values()];
}

export const LoopPanel: React.FC<{ looper: Looper; onPress: () => void; onEdit: () => void; color: HSLColor; guide?: ComposeStep }> = ({ looper, onPress, onEdit, color, guide }) => {
  const tr = useTr();
  useFrame();
  const bars = looper.getBars();
  const { clicks, accents, name } = looper.meter;
  const beats = bars * clicks;
  const { position } = looper.progress();
  const region = looper.getRegion();
  const ink = `hsl(${color.h} ${color.s}% ${color.l}%)`;
  const empty = looper.state === 'empty';
  const lines = Math.max(1, looper.lineCount + (looper.dub !== 'off' ? 1 : 0));
  const show = (part: Part) => !guide || GUIDE_PARTS[guide].includes(part);
  if (guide === 'sound') return null;
  return (
    <div className="sona-panel p-3 space-y-3">
      {/* tempo first: it is chosen before recording */}
      {show('tempo') && (
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          {!guide && (
            <select aria-label={tr('Time signature')} className={box} style={plain} disabled={!empty} value={name}
              // blur so the space bar goes back to the loop button
              onChange={(e) => { looper.setMeter(e.target.value as Meter['name']); e.target.blur(); }}>
              {METERS.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
            </select>
          )}
          <TempoButtons looper={looper} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {show('loop') && <LoopButton looper={looper} onPress={onPress} />}
        {show('clear') && <button type="button" className={box} style={plain} disabled={empty} onClick={() => looper.clear()}>
          <Trash2 size={14} /> {tr('Clear')}
        </button>}
        {show('quantize') && <button type="button" className={box} aria-pressed={looper.grid !== 0} onClick={() => looper.cycleGrid()}
          style={looper.grid ? { borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.45)`, background: `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)`, color: ink } : plain}>
          {tr('Quantize {v}', { v: tr(GRID_LABELS[looper.grid]) })}
        </button>}
        {show('edit') && <button type="button" className={box} style={plain} disabled={!looper.lineCount || looper.dub !== 'off'} onClick={onEdit}>
          <Pencil size={14} /> {tr('Edit')}
        </button>}
        {show('addline') && looper.lineCount > 0 && looper.lineCount < MAX_LINES && looper.dub === 'off' && (
          <button type="button" className={box} style={plain} disabled={looper.state !== 'playing' || !!region}
            onPointerDown={(e) => { e.preventDefault(); looper.addLine(); }}
            onClick={(e) => { if (e.detail === 0) looper.addLine(); }}>
            <Plus size={14} /> {tr('Line {n}', { n: looper.lineCount + 1 })}
          </button>
        )}
        {show('removeline') && (looper.lineCount > 1 || looper.dub !== 'off') && (
          <button type="button" className={box} style={looper.dub === 'recording' ? recordingStyle : plain} onClick={() => looper.removeLine()}>
            <X size={14} />
            {looper.dub === 'armed' ? tr('Line {n} in {beats}', { n: looper.lineCount + 1, beats: looper.beatsToRestart() }) : looper.dub === 'recording' ? tr('Recording line {n}', { n: looper.lineCount + 1 }) : tr('Line {n}', { n: looper.lineCount })}
          </button>
        )}
        {!guide && looper.canUndo && (
          <button type="button" className={box} style={plain} onClick={() => looper.undo()}>
            <Undo2 size={14} /> {tr('Undo')}
          </button>
        )}
        {!guide && looper.canUndoEdit && looper.dub === 'off' && (
          <button type="button" className={box} style={plain} onClick={() => looper.undoEdit()}>
            <Undo2 size={14} /> {tr('Undo')}
          </button>
        )}
        {!guide && <div className="flex items-center gap-1 text-sm text-muted-foreground">
            <button type="button" aria-label={tr('Remove a bar')} className={box} style={plain} disabled={!looper.canChangeBars || bars <= 1} onClick={() => looper.changeBars(-1)}>
              <Minus size={14} />
            </button>
            <span className="min-w-24 text-center tabular-nums">{tr(bars === 1 ? '{n} bar' : '{n} bars', { n: bars })}</span>
            <button type="button" aria-label={tr('Add a bar')} className={box} style={plain} disabled={!looper.canChangeBars || bars >= MAX_BARS} onClick={() => looper.changeBars(1)}>
              <Plus size={14} />
            </button>
          </div>}
      </div>
      {!guide && (looper.state === 'playing' || looper.state === 'stopped') && bars > 1 && (
        <div className="flex gap-1" role="group" aria-label={tr('Bars that repeat')}>
          {Array.from({ length: bars }, (_, i) => {
            const on = !region || (i >= region.from && i <= region.to);
            return (
              <button key={i} type="button" className={`${box} flex-1 !px-0`} aria-pressed={!!region && on}
                style={region && on ? { borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.45)`, background: `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)`, color: ink } : plain}
                disabled={looper.dub !== 'off'}
                onClick={() => looper.selectBar(i)}>
                {i + 1}
              </button>
            );
          })}
          <button type="button" className={box} style={plain} disabled={!region} onClick={() => looper.selectBar(null)}>{tr('All')}</button>
        </div>
      )}
      {/* + Line needs the timbres on screen too: the drawing gives its place on small phones */}
      {guide !== 'line' && Array.from({ length: lines }, (_, line) => (
      <div key={line} className="flex items-center gap-2">
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" className={`flex-1 min-w-0 rounded-md ${lines > 2 ? 'h-10' : lines > 1 ? 'h-14' : 'h-20'}`} style={{ background: 'hsl(220 18% 9%)' }} aria-label={tr('Loop line {n}', { n: line + 1 })}>
        {Array.from({ length: beats - 1 }, (_, i) => (
          <line key={i} x1={((i + 1) / beats) * 100} x2={((i + 1) / beats) * 100} y1="0" y2="60" vectorEffect="non-scaling-stroke"
            stroke="hsl(220 15% 40%)" strokeOpacity={(i + 1) % clicks === 0 ? 0.9 : accents.includes((i + 1) % clicks) ? 0.55 : 0.2} />
        ))}
        {strokes(looper.getEvents(line), beats * looper.click).map((d, i) => (
          <path key={i} d={d} fill="none" stroke={lineColor(line, ink)} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        ))}
        {region && (
          <>
            <rect x="0" y="0" width={(region.from / bars) * 100} height="60" fill="black" opacity="0.6" />
            <rect x={((region.to + 1) / bars) * 100} y="0" width={((bars - region.to - 1) / bars) * 100} height="60" fill="black" opacity="0.6" />
          </>
        )}
        {!empty && <line x1={position * 100} x2={position * 100} y1="0" y2="60" stroke="white" vectorEffect="non-scaling-stroke" />}
      </svg>
        {show('volume') && <input type="range" min="0" max="100" step="5" aria-label={tr('Volume of line {n}', { n: line + 1 })} className="w-16 shrink-0 h-8"
          style={{ accentColor: lineColor(line, ink) }} disabled={line >= looper.lineCount}
          value={Math.round(looper.getVolume(line) * 100)} onChange={(e) => looper.setVolume(line, Number(e.target.value) / 100)} />}
      </div>
      ))}
      {!guide && <p className="text-xs text-muted-foreground">
        {tr('Choose the time signature, tempo and number of bars. Rec counts one bar, then records those bars; OK closes earlier. While it plays, + Line records one more pass over it (4 lines at most). Space bar works too.')}
      </p>}
    </div>
  );
};
