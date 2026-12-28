// The zoomed line: drag a stroke to move it in time or pitch, or delete it. Sits where the pad is.
import { useTr } from '../../i18n';
import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Undo2, Check } from 'lucide-react';
import { Looper, LoopEvent } from '../../loop/looper';
import { HSLColor } from '../../utils/colorUtils';
import { LoopButton, lineColor, useFrame } from './LoopPanel';

const button = 'flex items-center justify-center gap-2 px-3 min-h-11 rounded-lg border text-sm font-medium touch-manipulation disabled:opacity-40';
const plain = { borderColor: 'hsl(220 15% 18%)', background: 'hsl(220 15% 12%)', color: 'hsl(220 10% 70%)' };
const TAP = 6; // pixels: less than this is a tap, which only selects

interface Drag {
  id: number; fromX: number; fromY: number; dx: number; dy: number;
  grip: LoopEvent; // the point of the stroke under the finger: the one heard while dragging
  time: number; // the moment of the loop under the finger
  moved: boolean; note: string | null;
}

export const LoopEditor: React.FC<{ looper: Looper; color: HSLColor; onPress: () => void; onDone: () => void }> = ({ looper, color, onPress, onDone }) => {
  const tr = useTr();
  useFrame();
  const [wanted, setLine] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [shape, setShape] = useState(false); // false: move the whole stroke; true: pull part of it
  const area = useRef<SVGSVGElement>(null);

  const line = Math.min(wanted, Math.max(0, looper.lineCount - 1));
  const bars = looper.getBars();
  const { clicks, accents } = looper.meter;
  const beats = bars * clicks;
  const length = beats * looper.click;

  // height on screen, 0 at the top: the top is always the higher note
  const height = (e: LoopEvent, a: 'x' | 'y') => (a === 'x' ? 1 - e.x : e.y);
  const paths = (index: number, events = looper.getEvents(index)) => {
    const found = new Map<number, string>();
    const a = looper.axisOf(index);
    events.forEach((e) => {
      const point = `${((e.t / length) * 100).toFixed(2)} ${(5 + height(e, a) * 90).toFixed(2)}`;
      const d = found.get(e.id);
      found.set(e.id, d ? `${d} L${point}` : `M${point} l0.3 0`);
    });
    return [...found];
  };

  useEffect(() => () => looper.quiet(), [looper]);

  // how far up or down the finger went, in pad units
  const rise = (dy: number) => -(dy / area.current!.getBoundingClientRect().height) / 0.9;

  const press = (id: number, e: React.PointerEvent) => {
    const box = area.current!.getBoundingClientRect();
    const time = ((e.clientX - box.left) / box.width) * length;
    const points = looper.getEvents(line).filter((p) => p.id === id);
    const inside = Math.max(points[0].t, Math.min(points[points.length - 1].t, time));
    // Shape hears the position at that moment; Move hears the nearest recorded point
    const grip = shape
      ? points.filter((p) => p.t <= inside).pop()!
      : points.reduce((a, b) => (Math.abs(b.t - time) < Math.abs(a.t - time) ? b : a));
    looper.quiet();
    area.current!.setPointerCapture(e.pointerId);
    setSelected(id);
    setDrag({ id, fromX: e.clientX, fromY: e.clientY, dx: 0, dy: 0, grip, time: inside, moved: false, note: null });
  };

  const move = (e: React.PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.fromX;
    const dy = e.clientY - drag.fromY;
    const moved = drag.moved || Math.hypot(dx, dy) > TAP;
    let { note } = drag;
    if (moved) {
      const clamp = (v: number) => Math.max(0, Math.min(1, v));
      const { x, y } = drag.grip;
      note = looper.axisOf(line) === 'x'
        ? looper.audition(line, clamp(x + rise(dy)), y)
        : looper.audition(line, x, clamp(y - rise(dy)));
    }
    setDrag({ ...drag, dx, dy, moved, note });
  };

  // after a tap or a drag, the stroke is played alone, as it is now
  const release = () => {
    if (!drag) return;
    looper.endAudition();
    if (drag.moved) {
      const box = area.current!.getBoundingClientRect();
      if (shape) looper.bendStroke(line, drag.id, drag.time, rise(drag.dy));
      else looper.moveStroke(line, drag.id, (drag.dx / box.width) * length, rise(drag.dy));
    }
    looper.preview(line, drag.id);
    setDrag(null);
  };

  const stroke = (index: number) => lineColor(index, `hsl(${color.h} ${color.s}% ${color.l}%)`);
  const box = area.current?.getBoundingClientRect();
  // while pulling a stroke, show it already pulled
  const pulled = shape && drag?.moved && box ? paths(line, looper.bent(line, drag.id, drag.time, rise(drag.dy)))[0]?.[1] : undefined;
  const { position } = looper.progress();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <LoopButton looper={looper} onPress={onPress} />
        {looper.lineCount > 1 && Array.from({ length: looper.lineCount }, (_, i) => (
          <button key={i} type="button" className={button} aria-pressed={line === i}
            style={line === i ? { ...plain, borderColor: stroke(i), color: stroke(i) } : plain}
            onClick={() => { setLine(i); setSelected(null); }}>
            {tr('Line {n}', { n: i + 1 })}
          </button>
        ))}
        <div className="flex gap-1" role="group" aria-label={tr('What dragging does')}>
          {([['Move', false], ['Shape', true]] as const).map(([name, value]) => (
            <button key={name} type="button" className={button} aria-pressed={shape === value}
              style={shape === value ? { ...plain, borderColor: stroke(line), color: stroke(line) } : plain}
              onClick={() => setShape(value)}>
              {tr(name)}
            </button>
          ))}
        </div>
        <button type="button" className={button} style={plain} disabled={selected === null}
          onClick={() => { looper.deleteStroke(line, selected!); setSelected(null); }}>
          <Trash2 size={14} /> {tr('Delete')}
        </button>
        {looper.lineCount > 1 && (
          <button type="button" className={button} style={plain} onClick={() => { looper.deleteLine(line); setSelected(null); setLine(0); }}>
            <Trash2 size={14} /> {tr('Delete line {n}', { n: line + 1 })}
          </button>
        )}
        <button type="button" className={button} style={plain} disabled={!looper.canUndoEdit} onClick={() => looper.undoEdit()}>
          <Undo2 size={14} /> {tr('Undo')}
        </button>
        <button type="button" className={`${button} ml-auto`} style={plain} onClick={onDone}>
          <Check size={14} /> {tr('Done')}
        </button>
      </div>
      <p className="h-5 text-center text-sm font-medium text-foreground" aria-live="polite">{drag?.note ?? ''}</p>
      <svg ref={area} viewBox="0 0 100 100" preserveAspectRatio="none" aria-label={tr('Loop editor')}
        className="w-full rounded-md touch-none select-none" style={{ height: '55svh', minHeight: 260, background: 'hsl(220 18% 9%)' }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={() => { looper.endAudition(); setDrag(null); }}
        onPointerDown={() => setSelected(null)}>
        {Array.from({ length: beats - 1 }, (_, i) => (
          <line key={i} x1={((i + 1) / beats) * 100} x2={((i + 1) / beats) * 100} y1="0" y2="100" vectorEffect="non-scaling-stroke"
            stroke="hsl(220 15% 40%)" strokeOpacity={(i + 1) % clicks === 0 ? 0.9 : accents.includes((i + 1) % clicks) ? 0.55 : 0.2} />
        ))}
        {Array.from({ length: looper.lineCount }, (_, other) => other).filter((other) => other !== line).map((other) =>
          paths(other).map(([id, d]) => (
            <path key={`${other}-${id}`} d={d} fill="none" stroke={stroke(other)} strokeOpacity="0.2" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          )))}
        {paths(line).map(([id, original]) => {
          const d = pulled && drag?.id === id ? pulled : original;
          const moving = !shape && drag?.id === id && box ? `translate(${(drag.dx / box.width) * 100} ${(drag.dy / box.height) * 100})` : undefined;
          return (
            <g key={id} transform={moving} style={{ cursor: 'grab' }}
              onPointerDown={(e) => { e.stopPropagation(); press(id, e); }}>
              <path d={d} fill="none" stroke="transparent" strokeWidth="32" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              {selected === id && <path d={d} fill="none" stroke="white" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
              <path d={d} fill="none" stroke={stroke(line)} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
        {looper.state === 'playing' && (
          <line x1={position * 100} x2={position * 100} y1="0" y2="100" stroke="white" strokeOpacity="0.6" vectorEffect="non-scaling-stroke" />
        )}
      </svg>
      <p className="text-xs text-muted-foreground">
        {tr('Tap a stroke to hear it alone.')} {tr(shape
          ? 'Shape: pull a point of it up or down; one beat around it follows.'
          : 'Move: drag it sideways in time, up and down in pitch.')}
        {looper.grid !== 0 && tr(' Quantize is on: the start snaps to the grid.')}
      </p>
    </div>
  );
};
