// The recorded loop as blocks, a line per row and a block per bar: tap to choose, drag to copy.
import React, { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useTr } from '../../i18n';
import type { Looper, LoopEvent } from '../../loop/looper';

const PAGE = 4; // bars in a row
const DRAG = 8; // pixels a finger moves before a tap turns into a drag

/** `line` is null on the bar numbers, which stand for all lines. */
interface Cell { line: number | null; bar: number }

interface Props {
  looper: Looper;
  strokes: (events: LoopEvent[], length: number) => string[];
  colorOf: (line: number) => string;
  /** The colour a chosen block is marked with. */
  ink: string;
}

export const LoopGrid: React.FC<Props> = ({ looper, strokes, colorOf, ink }) => {
  const tr = useTr();
  const bars = looper.getBars();
  const { clicks, accents } = looper.meter;
  const beats = bars * clicks;
  const region = looper.getRegion();
  const { position } = looper.progress();
  const locked = looper.dub !== 'off';
  const lines = looper.lineCount + (locked ? 1 : 0);
  const [chosen, setChosen] = useState<{ line: number; bar: number } | null>(null);
  const [drag, setDrag] = useState<{ from: Cell; to: number | null } | null>(null);
  const press = useRef<{ cell: Cell; x: number; y: number } | null>(null);
  const picked = chosen && chosen.line < looper.lineCount && chosen.bar < bars && !locked ? chosen : null;

  const tap = ({ line, bar }: Cell) => {
    if (line === null) looper.selectBar(bar);
    else setChosen((c) => (c?.line === line && c.bar === bar ? null : { line, bar }));
  };
  const barUnder = (x: number, y: number): number | null => {
    const found = document.elementFromPoint(x, y)?.closest('[data-bar]');
    return found ? Number(found.getAttribute('data-bar')) : null;
  };
  const handlers = (cell: Cell) => ({
    'data-bar': cell.bar,
    onPointerDown: (e: React.PointerEvent) => {
      if (locked) return;
      e.preventDefault();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      press.current = { cell, x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const start = press.current;
      if (!start || (!drag && Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG)) return;
      setDrag({ from: start.cell, to: barUnder(e.clientX, e.clientY) });
    },
    onPointerUp: (e: React.PointerEvent) => {
      const start = press.current;
      press.current = null;
      if (!start) return;
      if (!drag) return tap(start.cell);
      setDrag(null);
      const to = barUnder(e.clientX, e.clientY);
      if (to === null || to === start.cell.bar) return;
      looper.copyBar(start.cell.bar, to, start.cell.line);
      setChosen(start.cell.line === null ? null : { line: start.cell.line, bar: to });
    },
    onPointerCancel: () => { press.current = null; setDrag(null); },
    onClick: (e: React.MouseEvent) => { if (e.detail === 0 && !locked) tap(cell); }, // keyboard
  });

  const mark = (cell: Cell): React.CSSProperties => {
    const source = drag && drag.from.bar === cell.bar && drag.from.line === cell.line;
    const target = drag && drag.to === cell.bar && drag.from.bar !== cell.bar && (drag.from.line === null || drag.from.line === cell.line);
    const on = picked && picked.line === cell.line && picked.bar === cell.bar;
    return {
      touchAction: 'none',
      borderColor: target ? 'white' : on || source ? ink : 'hsl(220 15% 18%)',
      borderStyle: target ? 'dashed' : 'solid',
      background: 'hsl(220 18% 9%)',
      opacity: region && (cell.bar < region.from || cell.bar > region.to) ? 0.4 : 1,
    };
  };

  const pages = Array.from({ length: Math.ceil(bars / PAGE) }, (_, p) => p * PAGE);
  return (
    <div className="space-y-3 select-none">
      <p className="text-xs text-muted-foreground">
        {tr('Tap a block to choose it. Drag it onto another to copy. Drag a bar number to copy every line.')}
      </p>
      {pages.map((first) => (
        <div key={first} className="grid items-center gap-1" style={{ gridTemplateColumns: '1rem repeat(4, minmax(0, 1fr)) 3.5rem' }}>
          <span />
          {Array.from({ length: PAGE }, (_, i) => {
            const bar = first + i;
            if (bar >= bars) return <span key={i} />;
            const looping = !!region && bar >= region.from && bar <= region.to;
            return (
              <button key={i} type="button" {...handlers({ line: null, bar })} disabled={locked}
                aria-label={tr('Bar {n}', { n: bar + 1 })} aria-pressed={looping}
                className="min-h-9 rounded-md border text-sm font-medium text-muted-foreground disabled:opacity-40"
                style={{ ...mark({ line: null, bar }), background: looping ? 'hsl(220 15% 24%)' : 'hsl(220 15% 12%)' }}>
                {bar + 1}
              </button>
            );
          })}
          <span />
          {Array.from({ length: lines }, (_, line) => (
            <React.Fragment key={line}>
              <span className="text-center text-xs font-semibold" style={{ color: colorOf(line) }}>{line + 1}</span>
              {Array.from({ length: PAGE }, (_, i) => {
                const bar = first + i;
                if (bar >= bars) return <span key={i} />;
                const head = position * bars - bar; // where the playhead is, in this block
                return (
                  <button key={i} type="button" {...handlers({ line, bar })} data-line={line} disabled={locked}
                    aria-label={tr('Line {n}, bar {bar}', { n: line + 1, bar: bar + 1 })}
                    aria-pressed={!!picked && picked.line === line && picked.bar === bar}
                    className="h-12 overflow-hidden rounded-md border-2" style={mark({ line, bar })}>
                    <svg viewBox={`${(bar * 100) / bars} 0 ${100 / bars} 60`} preserveAspectRatio="none" className="h-full w-full pointer-events-none">
                      {Array.from({ length: clicks - 1 }, (_, n) => {
                        const x = ((bar * clicks + n + 1) / beats) * 100;
                        return <line key={n} x1={x} x2={x} y1="0" y2="60" vectorEffect="non-scaling-stroke"
                          stroke="hsl(220 15% 40%)" strokeOpacity={accents.includes(n + 1) ? 0.55 : 0.2} />;
                      })}
                      {strokes(looper.getEvents(line), beats * looper.click).map((d, n) => (
                        <path key={n} d={d} fill="none" stroke={colorOf(line)} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                      ))}
                      {looper.state === 'playing' && head >= 0 && head < 1 && (
                        <line x1={position * 100} x2={position * 100} y1="0" y2="60" stroke="white" vectorEffect="non-scaling-stroke" />
                      )}
                    </svg>
                  </button>
                );
              })}
              {first === 0 ? (
                <input type="range" min="0" max="100" step="5" aria-label={tr('Volume of line {n}', { n: line + 1 })} className="w-full h-8"
                  style={{ accentColor: colorOf(line) }} disabled={line >= looper.lineCount}
                  value={Math.round(looper.getVolume(line) * 100)} onChange={(e) => looper.setVolume(line, Number(e.target.value) / 100)} />
              ) : <span />}
            </React.Fragment>
          ))}
        </div>
      ))}
      {picked && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{tr('Line {n}, bar {bar}', { n: picked.line + 1, bar: picked.bar + 1 })}</span>
          <button type="button" className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm" onClick={() => looper.clearBar(picked.bar, picked.line)}>
            <Trash2 size={14} /> {tr('Empty bar')}
          </button>
          <button type="button" className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm disabled:opacity-40" disabled={looper.lineCount < 2}
            onClick={() => { looper.deleteLine(picked.line); setChosen(null); }}>
            <Trash2 size={14} /> {tr('Delete line {n}', { n: picked.line + 1 })}
          </button>
        </div>
      )}
      {region && (
        <button type="button" className="min-h-11 rounded-lg border border-border px-3 text-sm" onClick={() => looper.selectBar(null)}>
          {tr('Play all bars')}
        </button>
      )}
    </div>
  );
};
