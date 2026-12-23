// Compose mode: the loop button, its controls and the recorded line.
import React, { useEffect, useState } from 'react';
import { Circle, Check, Square, Play, Trash2, Undo2, Minus, Plus } from 'lucide-react';
import { Looper, BPM, METERS, Meter, LoopEvent } from '../../loop/looper';
import { HSLColor } from '../../utils/colorUtils';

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

const GRID_LABELS = { 0: 'Off', 1: '1/4', 2: '1/8', 4: '1/16' } as const;

const box = 'flex items-center justify-center gap-2 px-3 min-h-11 rounded-lg border text-sm font-medium touch-manipulation disabled:opacity-40';
const plain = { borderColor: 'hsl(220 15% 18%)', background: 'hsl(220 15% 12%)', color: 'hsl(220 10% 70%)' };

export const LoopButton: React.FC<{ looper: Looper; onPress: () => void }> = ({ looper, onPress }) => {
  useFrame();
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
      <span>{label}</span>
    </button>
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

export const LoopPanel: React.FC<{ looper: Looper; onPress: () => void; color: HSLColor }> = ({ looper, onPress, color }) => {
  useFrame();
  const bars = looper.getBars();
  const { clicks, accents, name } = looper.meter;
  const beats = bars * clicks;
  const { position } = looper.progress();
  const region = looper.getRegion();
  const ink = `hsl(${color.h} ${color.s}% ${color.l}%)`;
  const empty = looper.state === 'empty';
  return (
    <div className="sona-panel p-3 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <LoopButton looper={looper} onPress={onPress} />
        <button type="button" className={box} style={plain} disabled={empty} onClick={() => looper.clear()}>
          <Trash2 size={14} /> Clear
        </button>
        <button type="button" className={box} aria-pressed={looper.grid !== 0} onClick={() => looper.cycleGrid()}
          style={looper.grid ? { borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.45)`, background: `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)`, color: ink } : plain}>
          Quantize {GRID_LABELS[looper.grid]}
        </button>
        {looper.canUndo && (
          <button type="button" className={box} style={plain} onClick={() => looper.undo()}>
            <Undo2 size={14} /> Undo
          </button>
        )}
        <div className="ml-auto flex items-center gap-1 text-sm text-muted-foreground">
          <select aria-label="Time signature" className={box} style={plain} disabled={!empty} value={name}
            // blur so the space bar goes back to the loop button
            onChange={(e) => { looper.setMeter(e.target.value as Meter['name']); e.target.blur(); }}>
            {METERS.map((m) => <option key={m.name} value={m.name}>{m.name}</option>)}
          </select>
          <button type="button" aria-label="Slower" className={box} style={plain} disabled={!empty} onClick={() => looper.setBpm(looper.bpm - BPM.STEP)}>
            <Minus size={14} />
          </button>
          <span className="w-16 text-center tabular-nums">{looper.bpm} BPM</span>
          <button type="button" aria-label="Faster" className={box} style={plain} disabled={!empty} onClick={() => looper.setBpm(looper.bpm + BPM.STEP)}>
            <Plus size={14} />
          </button>
          <button type="button" className={box} style={plain} disabled={!empty}
            // pointerdown: the tempo is measured at the moment of the touch
            onPointerDown={(e) => { e.preventDefault(); if (empty) looper.tap(e.timeStamp / 1000); }}
            onClick={(e) => { if (e.detail === 0) looper.tap(e.timeStamp / 1000); }}>
            Tap
          </button>
        </div>
      </div>
      {(looper.state === 'playing' || looper.state === 'stopped') && bars > 1 && (
        <div className="flex gap-1" role="group" aria-label="Bars that repeat">
          {Array.from({ length: bars }, (_, i) => {
            const on = !region || (i >= region.from && i <= region.to);
            return (
              <button key={i} type="button" className={`${box} flex-1 !px-0`} aria-pressed={!!region && on}
                style={region && on ? { borderColor: `hsl(${color.h} ${color.s}% ${color.l}% / 0.45)`, background: `hsl(${color.h} ${color.s}% ${color.l}% / 0.2)`, color: ink } : plain}
                onClick={() => looper.selectBar(i)}>
                {i + 1}
              </button>
            );
          })}
          <button type="button" className={box} style={plain} disabled={!region} onClick={() => looper.selectBar(null)}>All</button>
        </div>
      )}
      <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="w-full h-20 rounded-md" style={{ background: 'hsl(220 18% 9%)' }} aria-label="Loop line">
        {Array.from({ length: beats - 1 }, (_, i) => (
          <line key={i} x1={((i + 1) / beats) * 100} x2={((i + 1) / beats) * 100} y1="0" y2="60" vectorEffect="non-scaling-stroke"
            stroke="hsl(220 15% 40%)" strokeOpacity={(i + 1) % clicks === 0 ? 0.9 : accents.includes((i + 1) % clicks) ? 0.55 : 0.2} />
        ))}
        {strokes(looper.getEvents(), beats * looper.click).map((d, i) => (
          <path key={i} d={d} fill="none" stroke={ink} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}
        {region && (
          <>
            <rect x="0" y="0" width={(region.from / bars) * 100} height="60" fill="black" opacity="0.6" />
            <rect x={((region.to + 1) / bars) * 100} y="0" width={((bars - region.to - 1) / bars) * 100} height="60" fill="black" opacity="0.6" />
          </>
        )}
        {!empty && <line x1={position * 100} x2={position * 100} y1="0" y2="60" stroke="white" vectorEffect="non-scaling-stroke" />}
      </svg>
      <p className="text-xs text-muted-foreground">
        Choose the time signature and tempo. Rec counts one bar, then play. OK closes the loop at the end of the bar (4 bars at most). Space bar works too.
      </p>
    </div>
  );
};
