// One-line loop station: records gestures (not audio) and plays them back with the sound they had.
import type { SoundContext } from '../audio/AudioEngine';

export const BEATS_PER_BAR = 4;
export const MAX_BARS = 4;
export const BPM = { MIN: 50, MAX: 180, DEFAULT: 90, STEP: 5 };
const EARLY = 0.15; // a touch this close before the first beat still counts
const LATE_OK = 0.15; // OK pressed just after a bar line closes on that line
const TAP_RESET = 2; // seconds
const TAP_KEEP = 5; // taps averaged (4 gaps)
const VOICE_BASE = 1000; // loop voices never share an id with a finger

export type LoopState = 'empty' | 'countIn' | 'recording' | 'closing' | 'playing' | 'stopped';

export interface LoopEvent {
  t: number; // seconds from the start of the loop
  type: 'down' | 'move' | 'up';
  id: number;
  x: number;
  y: number;
}

export interface LoopEngine {
  now(): number;
  captureSound(): SoundContext;
  pinSound(id: number, sound: SoundContext): void;
  createVoice(id: number, x: number, y: number): unknown;
  updateVoice(id: number, x: number, y: number): void;
  releaseVoice(id: number): unknown;
  playClick(time: number, accent: boolean): () => void;
}

/** Grid choices, in parts of a beat: off, quarter, eighth and sixteenth notes. */
export const GRIDS = [0, 1, 2, 4] as const;
export type Grid = (typeof GRIDS)[number];

/**
 * Moves the start of each stroke to the nearest line of the grid. The whole stroke moves with it,
 * so the gesture and its duration stay as played. Each stroke gets its own id.
 */
export function quantize(events: LoopEvent[], step: number, length: number): LoopEvent[] {
  if (!step) return events;
  const open = new Map<number, { id: number; shift: number }>();
  let strokes = 0;
  const moved: LoopEvent[] = [];
  events.forEach((e) => {
    if (e.type === 'down') {
      let start = Math.round(e.t / step) * step;
      if (start >= length - 1e-6) start = 0; // rounded past the end: that is the first beat
      open.set(e.id, { id: ++strokes, shift: start - e.t });
    }
    const stroke = open.get(e.id);
    if (!stroke) return;
    moved.push({ ...e, id: stroke.id, t: Math.max(0, Math.min(length, e.t + stroke.shift)) });
    if (e.type === 'up') open.delete(e.id);
  });
  return moved.sort((a, b) => a.t - b.t);
}

/** Bars that repeat, first and last included, counted from 0. */
export interface Region {
  from: number;
  to: number;
}

/** The strokes that start inside [start, start + length), moved to begin at 0 and ended by the end. */
export function cut(events: LoopEvent[], start: number, length: number): LoopEvent[] {
  const inside = new Set<number>();
  const out: LoopEvent[] = [];
  events.forEach((e) => {
    if (e.type === 'down' && e.t >= start - 1e-6 && e.t < start + length - 1e-6) inside.add(e.id);
    if (!inside.has(e.id)) return;
    out.push({ ...e, t: Math.max(0, Math.min(length, e.t - start)) });
    if (e.type === 'up') inside.delete(e.id);
  });
  return out;
}

interface Take {
  events: LoopEvent[];
  length: number;
  bars: number;
  sound: SoundContext;
}

export class Looper {
  state: LoopState = 'empty';
  bpm = BPM.DEFAULT;
  grid: Grid = 0;
  private region: Region | null = null; // null = the whole loop
  private pending: { region: Region | null; at: number } | null = null; // waits for the bar line
  private segment: { from: LoopEvent[]; key: string; events: LoopEvent[] } | null = null;
  private events: LoopEvent[] = [];
  private cache: { take: Take; grid: Grid; events: LoopEvent[] } | null = null;
  private sound: SoundContext | null = null;
  private take: Take | null = null;
  private cleared: Take | null = null;
  private startAt = 0; // first beat of the recording
  private loopStart = 0;
  private length = 0;
  private bars = 0;
  private cursor = 0;
  private held = new Set<number>(); // fingers being recorded
  private sounding = new Set<number>(); // loop voices now on
  private clicks: Array<() => void> = [];
  private taps: number[] = []; // times of the last TAP presses, in seconds

  constructor(private engine: LoopEngine) {}

  get beat(): number { return 60 / this.bpm; }
  private get bar(): number { return this.beat * BEATS_PER_BAR; }
  get canUndo(): boolean { return this.state === 'empty' && !!this.cleared; }
  getEvents(): LoopEvent[] { return this.take ? this.playedEvents() : this.events; }

  // the take as it sounds: as played, or on the grid. The recording itself is never changed
  private playedEvents(): LoopEvent[] {
    const take = this.take!;
    if (this.cache?.take !== take || this.cache.grid !== this.grid) {
      const step = this.grid ? take.length / (take.bars * BEATS_PER_BAR) / this.grid : 0;
      this.cache = { take, grid: this.grid, events: quantize(take.events, step, take.length) };
    }
    return this.cache.events;
  }

  /** The bars chosen (also while they wait for the bar line), or null for the whole loop. */
  getRegion(): Region | null {
    return this.pending ? this.pending.region : this.region;
  }

  /**
   * Touching a bar number: from the whole loop, only that bar; a second bar makes a range from the
   * first to it; touching the only chosen bar, or passing null, goes back to the whole loop.
   */
  selectBar(bar: number | null): void {
    if (!this.take || (this.state !== 'playing' && this.state !== 'stopped')) return;
    const current = this.getRegion();
    let next: Region | null;
    if (bar === null) next = null;
    else if (!current || current.from !== current.to) next = { from: bar, to: bar };
    else if (current.from === bar) next = null;
    else next = { from: Math.min(current.from, bar), to: Math.max(current.from, bar) };
    if (next && next.from === 0 && next.to === this.take.bars - 1) next = null;

    if (this.state === 'stopped') {
      this.region = next;
      return;
    }
    // while playing, the change waits for the next bar line, so the beat is not broken
    const barLength = this.take.length / this.take.bars;
    const passed = Math.max(0, this.engine.now() - this.loopStart);
    this.pending = { region: next, at: this.loopStart + (Math.floor(passed / barLength) + 1) * barLength };
  }

  // where the chosen bars start inside the take, and how long they are
  private span(): { start: number; length: number } {
    const take = this.take!;
    const barLength = take.length / take.bars;
    const { from, to } = this.region ?? { from: 0, to: take.bars - 1 };
    return { start: from * barLength, length: (to - from + 1) * barLength };
  }

  private segmentEvents(): LoopEvent[] {
    const all = this.playedEvents();
    const { start, length } = this.span();
    const key = `${start}:${length}`;
    if (this.segment?.from !== all || this.segment.key !== key) {
      this.segment = { from: all, key, events: this.region ? cut(all, start, length) : all };
    }
    return this.segment.events;
  }

  /** Next grid choice. It works while the loop plays, from the next stroke on. */
  cycleGrid(): void {
    this.grid = GRIDS[(GRIDS.indexOf(this.grid) + 1) % GRIDS.length];
    if (this.state !== 'playing') return;
    this.silence();
    const position = this.engine.now() - this.loopStart;
    const events = this.segmentEvents();
    const next = events.findIndex((e) => e.t > position);
    this.cursor = next === -1 ? events.length : next;
  }
  getBars(): number { return this.take ? this.take.bars : MAX_BARS; }

  setBpm(bpm: number): void {
    if (this.state !== 'empty') return; // the tempo is fixed once something is recorded
    this.bpm = Math.max(BPM.MIN, Math.min(BPM.MAX, bpm));
  }

  /** Tap tempo: the BPM is the average gap of the last taps. A long pause starts a new count. */
  tap(seconds: number): void {
    if (this.state !== 'empty') return;
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && seconds - last > TAP_RESET) this.taps = [];
    this.taps = [...this.taps, seconds].slice(-TAP_KEEP);
    if (this.taps.length < 2) return;
    const gap = (seconds - this.taps[0]) / (this.taps.length - 1);
    this.setBpm(Math.round(60 / gap));
  }

  /** The one button: record, OK, stop, play. */
  press(): void {
    const now = this.engine.now();
    if (this.state === 'empty') this.startCountIn(now);
    else if (this.state === 'countIn') this.abort();
    else if (this.state === 'recording') this.close(now);
    else if (this.state === 'playing') this.stop();
    else if (this.state === 'stopped') this.play(now);
  }

  record(type: LoopEvent['type'], id: number, x = 0, y = 0): void {
    if (this.state !== 'recording' && this.state !== 'closing' && this.state !== 'countIn') return;
    const now = this.engine.now();
    if (now < this.startAt - EARLY) return;
    if (type === 'down') {
      this.held.add(id);
      this.sound ??= this.engine.captureSound();
    } else if (!this.held.has(id)) return;
    const last = this.events.filter((e) => e.id === id).pop();
    const at = type === 'up' && last ? { x: last.x, y: last.y } : { x, y };
    this.events.push({ t: Math.max(0, now - this.startAt), type, id, ...at });
    if (type === 'up') this.held.delete(id);
  }

  /** To be called often (every few milliseconds) while the state is not empty or stopped. */
  tick(): void {
    const now = this.engine.now();
    if (this.state === 'countIn' && now >= this.startAt) this.state = 'recording';
    if (this.state === 'recording' && now >= this.startAt + MAX_BARS * this.bar) {
      this.bars = MAX_BARS;
      this.finish();
    }
    if (this.state === 'closing' && now >= this.startAt + this.length) this.finish();
    if (this.state === 'playing') this.playUpTo(now);
  }

  /** Where we are: beat of the count-in, and position in the loop from 0 to 1. */
  progress(): { countBeat: number; position: number } {
    const now = this.engine.now();
    const countBeat = this.state === 'countIn'
      ? Math.max(1, BEATS_PER_BAR - Math.floor((this.startAt - now - 1e-6) / this.beat))
      : 0;
    let position = 0;
    if (this.state === 'recording' || this.state === 'closing') {
      position = (now - this.startAt) / (this.getBars() * this.bar);
    } else if (this.state === 'playing' && this.take) {
      position = (this.span().start + now - this.loopStart) / this.take.length;
    }
    return { countBeat, position: Math.max(0, Math.min(1, position)) };
  }

  stop(): void {
    if (this.state === 'countIn' || this.state === 'recording' || this.state === 'closing') this.abort();
    else if (this.state === 'playing') {
      this.silence();
      if (this.pending) this.region = this.pending.region;
      this.pending = null;
      this.state = 'stopped';
    }
  }

  clear(): void {
    this.silence();
    this.cancelClicks();
    this.cleared = this.take ?? this.cleared;
    this.take = null;
    this.region = null;
    this.pending = null;
    this.events = [];
    this.held.clear();
    this.sound = null;
    this.state = 'empty';
  }

  undo(): void {
    if (!this.canUndo) return;
    this.take = this.cleared;
    this.cleared = null;
    this.bpm = Math.round((60 * BEATS_PER_BAR * this.take!.bars) / this.take!.length);
    this.state = 'stopped';
  }

  private startCountIn(now: number): void {
    this.events = [];
    this.held.clear();
    this.sound = null;
    this.startAt = now + 0.05 + this.bar;
    for (let i = -BEATS_PER_BAR; i < MAX_BARS * BEATS_PER_BAR; i++) {
      this.clicks.push(this.engine.playClick(this.startAt + i * this.beat, (i + BEATS_PER_BAR) % BEATS_PER_BAR === 0));
    }
    this.state = 'countIn';
  }

  private close(now: number): void {
    this.bars = Math.max(1, Math.min(MAX_BARS, Math.ceil((now - this.startAt - LATE_OK) / this.bar)));
    this.length = this.bars * this.bar;
    if (now >= this.startAt + this.length) this.finish();
    else this.state = 'closing'; // plays on to the end of the bar
  }

  private finish(): void {
    const length = this.bars * this.bar;
    this.cancelClicks();
    const events = this.events.filter((e) => e.t < length);
    // a finger still down at the end is lifted there
    const open = new Map<number, LoopEvent>();
    events.forEach((e) => (e.type === 'up' ? open.delete(e.id) : open.set(e.id, e)));
    open.forEach((e) => events.push({ ...e, t: length, type: 'up' }));
    if (!events.some((e) => e.type === 'down') || !this.sound) {
      this.events = [];
      this.state = 'empty';
      return;
    }
    this.take = { events, length, bars: this.bars, sound: this.sound };
    this.cleared = null;
    this.held.clear();
    this.loopStart = this.startAt + length;
    this.cursor = 0;
    this.state = 'playing';
    this.playUpTo(this.engine.now());
  }

  private abort(): void {
    this.cancelClicks();
    this.events = [];
    this.held.clear();
    this.sound = null;
    this.state = 'empty';
  }

  private play(now: number): void {
    this.loopStart = now;
    this.cursor = 0;
    this.state = 'playing';
    this.playUpTo(now);
  }

  private playUpTo(now: number): void {
    const take = this.take!;
    if (this.pending && now >= this.pending.at) {
      this.dispatch(this.pending.at - this.loopStart - 1e-6);
      this.silence();
      this.loopStart = this.pending.at;
      this.region = this.pending.region;
      this.pending = null;
      this.cursor = 0;
    }
    let { length } = this.span();
    // after a long freeze (tab in the background) start over instead of firing everything at once
    if (now - this.loopStart > take.length * 2) {
      if (this.pending) this.region = this.pending.region;
      this.pending = null;
      ({ length } = this.span());
      this.silence();
      this.loopStart = now;
      this.cursor = 0;
    }
    if (now - this.loopStart >= length) {
      this.dispatch(length);
      this.silence();
      this.loopStart += length;
      this.cursor = 0;
    }
    this.dispatch(now - this.loopStart);
  }

  private dispatch(upTo: number): void {
    const events = this.segmentEvents();
    const { sound } = this.take!;
    while (this.cursor < events.length && events[this.cursor].t <= upTo) {
      const e = events[this.cursor++];
      const id = VOICE_BASE + e.id;
      if (e.type === 'down') {
        this.engine.pinSound(id, sound);
        this.engine.createVoice(id, e.x, e.y);
        this.sounding.add(id);
      } else if (this.sounding.has(id)) {
        if (e.type === 'move') this.engine.updateVoice(id, e.x, e.y);
        else {
          this.engine.releaseVoice(id);
          this.sounding.delete(id);
        }
      }
    }
  }

  private silence(): void {
    this.sounding.forEach((id) => this.engine.releaseVoice(id));
    this.sounding.clear();
  }

  private cancelClicks(): void {
    this.clicks.forEach((cancel) => cancel());
    this.clicks = [];
  }
}
