// Four-line loop station: records gestures (not audio) and plays them back with the sound they had.
import type { SoundContext } from '../audio/AudioEngine';

/**
 * A time signature: clicks in a bar and the clicks that start a group.
 * `perBeat` is how many clicks one BPM beat holds: in 6/8 the BPM counts the two big pulses.
 */
export interface Meter {
  name: '4/4' | '3/4' | '5/4' | '6/8' | '7/4';
  clicks: number;
  accents: number[];
  perBeat: number;
  clicksPerQuarter: number;
}

export const METERS: Meter[] = [
  { name: '4/4', clicks: 4, accents: [0], perBeat: 1, clicksPerQuarter: 1 },
  { name: '3/4', clicks: 3, accents: [0], perBeat: 1, clicksPerQuarter: 1 },
  { name: '5/4', clicks: 5, accents: [0, 3], perBeat: 1, clicksPerQuarter: 1 }, // 3+2
  { name: '6/8', clicks: 6, accents: [0, 3], perBeat: 3, clicksPerQuarter: 2 }, // 3+3
  { name: '7/4', clicks: 7, accents: [0, 4], perBeat: 1, clicksPerQuarter: 1 }, // 4+3
];
export const MAX_BARS = 8;
export const DEFAULT_BARS = 4; // a recording lasts this long unless OK closes it earlier
export const BPM = { MIN: 50, MAX: 180, DEFAULT: 90, STEP: 5 };
const EARLY = 0.15; // a touch this close before the first beat still counts
const LATE_OK = 0.15; // OK pressed just after a bar line closes on that line
const TAP_RESET = 2; // seconds
const TAP_KEEP = 5; // taps averaged (4 gaps)
const VOICE_BASE = 1000; // loop voices never share an id with a finger
const EDIT_VOICE = 9000; // what the editor lets you hear

export type LoopState = 'empty' | 'countIn' | 'recording' | 'closing' | 'playing' | 'stopped';

export interface LoopEvent {
  t: number; // seconds from the start of the loop
  type: 'down' | 'move' | 'up';
  id: number;
  x: number;
  y: number;
  echo?: number; // on 'down': the echo (seconds) this touch was played with
}

/** One ring of an echo, as the pad draws it. */
export interface Pulse { delay: number; level: number; length: number }

/** A loop touch, for the pad to draw. */
export interface LoopTouch { type: 'down' | 'move' | 'up'; id: number; x: number; y: number; echo?: ReadonlyArray<Pulse> | null }

export interface LoopEngine {
  now(): number;
  captureSound(): SoundContext;
  pinSound(id: number, sound: SoundContext): void;
  createVoice(id: number, x: number, y: number): unknown;
  updateVoice(id: number, x: number, y: number): void;
  releaseVoice(id: number): unknown;
  setLineLevel?(line: number, level: number): void;
  playClick(time: number, accent: number): () => void;
  getResolvedState?(id: number): { note: string; octave: number } | null;
}

/** Grid choices, in parts of a beat: off, quarter, eighth and sixteenth notes. */
export const GRIDS = [0, 1, 2, 4] as const;
export type Grid = (typeof GRIDS)[number];

/**
 * Moves the start of each stroke to the nearest line of the grid. The whole stroke moves with it,
 * so the gesture and its duration stay as played.
 */
export function quantize(events: LoopEvent[], step: number, length: number): LoopEvent[] {
  if (!step) return events;
  const open = new Map<number, number>(); // shift of each stroke being moved
  const moved: LoopEvent[] = [];
  events.forEach((e) => {
    if (e.type === 'down') {
      let start = Math.round(e.t / step) * step;
      if (start >= length - 1e-6) start = 0; // rounded past the end: that is the first beat
      open.set(e.id, start - e.t);
    }
    const shift = open.get(e.id);
    if (shift === undefined) return;
    moved.push({ ...e, t: Math.max(0, Math.min(length, e.t + shift)) });
    if (e.type === 'up') open.delete(e.id);
  });
  return moved.sort((a, b) => a.t - b.t);
}

/** Gives every stroke its own id (a finger reuses its id), so each one can be found and edited. */
function numbered(events: LoopEvent[]): LoopEvent[] {
  const open = new Map<number, number>();
  let strokes = 0;
  return events.map((e) => {
    if (e.type === 'down') open.set(e.id, ++strokes);
    return { ...e, id: open.get(e.id)! };
  });
}

/**
 * Pulls one stroke up or down around a moment of it (seconds from its start), like an elastic: the
 * point there goes the whole way, the pull fades out over `radius` and the rest stays.
 */
export function bend(stroke: LoopEvent[], center: number, radius: number, up: number, axis: 'x' | 'y'): LoopEvent[] {
  const start = stroke[0].t;
  const at = start + center;
  const end = stroke[stroke.length - 1].t;
  // a finger held still leaves no points behind: add some where the pull acts
  const points = [...stroke];
  const hold = (t: number) => {
    if (t <= start || t >= end) return;
    const before = stroke.filter((e) => e.t <= t).pop()!;
    const after = stroke.find((e) => e.t > t)!;
    // a moving finger is between two points; a long gap means it was holding still
    const gap = after.t - before.t;
    const k = gap < 0.12 ? (t - before.t) / gap : 0;
    points.push({ ...before, t, type: 'move', x: before.x + (after.x - before.x) * k, y: before.y + (after.y - before.y) * k });
  };
  for (let t = Math.max(start, at - radius) + 0.04; t < at + radius; t += 0.04) hold(t);
  hold(at + radius); // back to where it was after the pull
  const order = { down: 0, move: 1, up: 2 };
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return points.sort((a, b) => a.t - b.t || order[a.type] - order[b.type]).map((e) => {
    const distance = Math.abs(e.t - at) / radius;
    if (distance >= 1) return e;
    const move = up * 0.5 * (1 + Math.cos(Math.PI * distance));
    return axis === 'x' ? { ...e, x: clamp(e.x + move) } : { ...e, y: clamp(e.y - move) };
  });
}

/** Where the notes are on the pad for a line: across it or up and down. */
export function noteAxis(sound: SoundContext): 'x' | 'y' {
  if (sound.zones.length > 1 || sound.scaleSets.length > 1) return 'y'; // X chooses the zone
  if (sound.tonalField && sound.tonalField.id !== 'tonal-free') return sound.tonalAxis;
  return sound.mappings.x === 'frequency' ? 'x' : 'y';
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

/** One recorded line: its gestures and the sound they were played with. */
interface Line {
  events: LoopEvent[];
  sound: SoundContext;
  volume?: number; // 0 to 1, 1 when not set
}

export const MAX_LINES = 4;

/** A new line is recorded over the running loop: waiting for the loop to restart, or recording. */
export type Dub = 'off' | 'armed' | 'recording';

interface Take {
  lines: Line[];
  length: number;
  bars: number;
  meter: Meter;
  bpm: number;
}

export class Looper {
  state: LoopState = 'empty';
  bpm = BPM.DEFAULT;
  meter: Meter = METERS[0];
  grid: Grid = 0;
  private target = DEFAULT_BARS; // bars the next recording lasts
  private region: Region | null = null; // null = the whole loop
  private pending: { region: Region | null; at: number } | null = null; // waits for the bar line
  private events: LoopEvent[] = [];
  private cache = new Map<Line, { grid: Grid; events: LoopEvent[] }>();
  private segments = new Map<Line, { from: LoopEvent[]; key: string; events: LoopEvent[] }>();
  dub: Dub = 'off';
  private dubEvents: LoopEvent[] = [];
  private dubSound: SoundContext | null = null;
  private sound: SoundContext | null = null;
  private take: Take | null = null;
  private cleared: Take | null = null;
  private startAt = 0; // first beat of the recording
  private loopStart = 0;
  private length = 0;
  private bars = 0;
  private cursors = new Array<number>(MAX_LINES).fill(0); // next event of each line
  private held = new Set<number>(); // fingers being recorded
  private sounding = new Map<number, { x: number; y: number }>(); // loop voices now on
  private watchers = new Set<(touch: LoopTouch) => void>();
  onTempo: (bpm: number) => void = () => {};
  private clicks: Array<() => void> = [];
  private taps: number[] = []; // times of the last TAP presses, in seconds

  constructor(private engine: LoopEngine) {}

  /** Seconds between two clicks. */
  get click(): number { return 60 / this.bpm / this.meter.perBeat; }
  private get bar(): number { return this.click * this.meter.clicks; }
  get canUndo(): boolean { return this.state === 'empty' && !!this.cleared; }
  /** Calls `watch` for every touch the loop plays; returns how to stop. */
  watch(watch: (touch: LoopTouch) => void): () => void {
    this.watchers.add(watch);
    return () => { this.watchers.delete(watch); };
  }

  getVolume(line: number): number {
    return this.take?.lines[line]?.volume ?? 1;
  }

  setVolume(line: number, volume: number): void {
    const recorded = this.take?.lines[line];
    if (!recorded) return;
    recorded.volume = Math.max(0, Math.min(1, volume));
    this.applyLevels();
  }

  // the engine keeps one level per position: set again whenever the lines change place
  private applyLevels(): void {
    for (let i = 0; i < MAX_LINES; i++) this.engine.setLineLevel?.(i, this.getVolume(i));
  }

  /** The sound one touch of a line is played with: the line's sound, its own echo, the line's volume. */
  private soundOf(recorded: Line, index: number, down: LoopEvent): SoundContext {
    return { ...recorded.sound, echoTime: down.echo ?? recorded.sound.echoTime, bus: index };
  }

  private tell(touch: LoopTouch): void {
    this.watchers.forEach((watch) => watch(touch));
  }

  get lineCount(): number { return this.take ? this.take.lines.length : 0; }

  /** What a line shows: the take as it sounds, or what is being recorded into it. */
  getEvents(index = 0): LoopEvent[] {
    if (!this.take) return index === 0 ? this.events : [];
    const line = this.take.lines[index];
    if (line) return this.playedEvents(line);
    return index === this.take.lines.length ? this.dubEvents : [];
  }

  // a line as it sounds: as played, or on the grid. The recording itself is never changed
  private playedEvents(line: Line): LoopEvent[] {
    const take = this.take!;
    let cached = this.cache.get(line);
    if (cached?.grid !== this.grid) {
      const quarter = (take.length / (take.bars * take.meter.clicks)) * take.meter.clicksPerQuarter;
      const step = this.grid ? quarter / this.grid : 0;
      cached = { grid: this.grid, events: quantize(line.events, step, take.length) };
      this.cache.set(line, cached);
    }
    return cached.events;
  }

  private history: Take[] = [];

  get canUndoEdit(): boolean { return this.history.length > 0; }

  private heard: { sound: SoundContext; events: LoopEvent[]; next: number; start: number } | null = null;
  private auditioning = false;

  /** Holds the sound of a pad position, as a line plays it; returns the note's name, if it has one. */
  audition(line: number, x: number, y: number): string | null {
    const recorded = this.take?.lines[line];
    if (!recorded) return null;
    if (!this.auditioning) {
      this.endPreview();
      this.engine.pinSound(EDIT_VOICE, { ...recorded.sound, bus: line });
      this.engine.createVoice(EDIT_VOICE, x, y);
      this.auditioning = true;
    } else this.engine.updateVoice(EDIT_VOICE, x, y);
    const state = this.engine.getResolvedState?.(EDIT_VOICE);
    return state ? `${state.note}${state.octave}` : null;
  }

  endAudition(): void {
    if (this.auditioning) this.engine.releaseVoice(EDIT_VOICE);
    this.auditioning = false;
  }

  /** Plays one stroke alone, once. */
  preview(line: number, id: number): void {
    const recorded = this.take?.lines[line];
    const events = this.getEvents(line).filter((e) => e.id === id);
    this.endAudition();
    this.endPreview();
    if (!recorded || !events.length) return;
    this.heard = { sound: this.soundOf(recorded, line, events[0]), events, next: 0, start: this.engine.now() - events[0].t };
    this.playPreview(this.engine.now());
  }

  private playPreview(now: number): void {
    const heard = this.heard;
    if (!heard) return;
    while (heard.next < heard.events.length && heard.events[heard.next].t <= now - heard.start) {
      const e = heard.events[heard.next++];
      if (e.type === 'down') {
        this.engine.pinSound(EDIT_VOICE, heard.sound);
        this.engine.createVoice(EDIT_VOICE, e.x, e.y);
      } else if (e.type === 'move') this.engine.updateVoice(EDIT_VOICE, e.x, e.y);
      else this.engine.releaseVoice(EDIT_VOICE);
    }
    if (heard.next >= heard.events.length) this.heard = null;
  }

  private endPreview(): void {
    // the first event, its "down", has sounded as soon as the preview exists
    if (this.heard) this.engine.releaseVoice(EDIT_VOICE);
    this.heard = null;
  }

  /** Silences whatever the editor is playing. */
  quiet(): void {
    this.endAudition();
    this.endPreview();
  }

  /** Where the notes are for a line, so that up and down in the editor means higher and lower. */
  axisOf(line: number): 'x' | 'y' {
    const recorded = this.take?.lines[line];
    return recorded ? noteAxis(recorded.sound) : 'y';
  }

  /** Moves one stroke later or earlier (seconds) and higher or lower (0 to 1 of the pad). */
  moveStroke(line: number, id: number, seconds: number, up: number): void {
    if (!this.take) return;
    const shown = this.getEvents(line).filter((e) => e.id === id); // where it is heard now
    if (!shown.length) return;
    const length = this.take.length;
    const start = shown[0].t;
    const end = shown[shown.length - 1].t;
    const shift = Math.max(-start, Math.min(length - end, seconds));
    const axis = this.axisOf(line);
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    this.editLine(line, (events) => {
      const first = events.find((e) => e.id === id)!.t;
      return events.map((e) => e.id !== id ? e : {
        ...e,
        t: Math.max(0, Math.min(length, start + shift + (e.t - first))),
        x: axis === 'x' ? clamp(e.x + up) : e.x,
        y: axis === 'y' ? clamp(e.y - up) : e.y,
      }).sort((a, b) => a.t - b.t);
    });
  }

  /** A stroke as it would be if pulled at this moment of the loop. The pull reaches one beat each way. */
  bent(line: number, id: number, time: number, up: number): LoopEvent[] {
    const shown = this.getEvents(line).filter((e) => e.id === id);
    if (!shown.length) return [];
    return bend(shown, time - shown[0].t, 60 / this.bpm, up, this.axisOf(line));
  }

  /** Changes the shape of one stroke around a moment of the loop. */
  bendStroke(line: number, id: number, time: number, up: number): void {
    const shown = this.getEvents(line).filter((e) => e.id === id);
    if (!shown.length) return;
    const axis = this.axisOf(line);
    this.editLine(line, (events) => {
      const stroke = events.filter((e) => e.id === id);
      const pulled = bend(stroke, time - shown[0].t, 60 / this.bpm, up, axis);
      return [...events.filter((e) => e.id !== id), ...pulled].sort((a, b) => a.t - b.t);
    });
  }

  deleteStroke(line: number, id: number): void {
    this.editLine(line, (events) => events.filter((e) => e.id !== id));
  }

  undoEdit(): void {
    const before = this.history.pop();
    if (!before || !this.take) return;
    if (before.bars !== this.take.bars) { this.region = null; this.pending = null; }
    this.take = before;
    this.applyLevels();
    this.resync();
  }

  private editLine(line: number, change: (events: LoopEvent[]) => LoopEvent[]): void {
    const take = this.take;
    if (!take?.lines[line] || this.dub !== 'off') return;
    this.history.push(take);
    this.take = { ...take, lines: take.lines.map((l, i) => (i === line ? { ...l, events: change(l.events) } : l)) };
    this.resync();
  }

  // the strokes that sound starting inside a bar (on the grid, when Quantize is on)
  private strokesIn(line: Line, bar: number): Set<number> {
    const length = this.take!.length / this.take!.bars;
    return new Set(this.playedEvents(line)
      .filter((e) => e.type === 'down' && e.t >= bar * length - 1e-6 && e.t < (bar + 1) * length - 1e-6)
      .map((e) => e.id));
  }

  /** Writes one bar over another: in one line, or in all of them when `line` is null. */
  copyBar(from: number, to: number, line: number | null): void {
    const take = this.take;
    if (!take || this.dub !== 'off' || from === to || from < 0 || to < 0 || from >= take.bars || to >= take.bars) return;
    const shift = ((to - from) * take.length) / take.bars;
    this.changeLines(line, (l) => {
      const source = this.strokesIn(l, from);
      const old = this.strokesIn(l, to);
      const played = this.playedEvents(l);
      let id = Math.max(0, ...l.events.map((e) => e.id));
      const copies: LoopEvent[] = [];
      source.forEach((stroke) => {
        const raw = l.events.filter((e) => e.id === stroke);
        // a touch just before the first beat that the grid sent to the start of the loop
        const wrap = raw[0].t - played.find((e) => e.id === stroke)!.t > take.length / 2 ? take.length : 0;
        id++;
        raw.forEach((e) => copies.push({ ...e, id, t: Math.max(0, Math.min(take.length, e.t - wrap + shift)) }));
      });
      return [...l.events.filter((e) => !old.has(e.id)), ...copies].sort((a, b) => a.t - b.t);
    });
  }

  /** Empties one bar of a line. */
  clearBar(bar: number, line: number): void {
    if (!this.take || this.dub !== 'off') return;
    this.changeLines(line, (l) => {
      const gone = this.strokesIn(l, bar);
      return l.events.filter((e) => !gone.has(e.id));
    });
  }

  private changeLines(line: number | null, change: (l: Line) => LoopEvent[]): void {
    const take = this.take!;
    let changed = false;
    const lines = take.lines.map((l, i) => {
      if (line !== null && i !== line) return l;
      const events = change(l);
      if (events.length === l.events.length && events.every((e, n) => e === l.events[n])) return l;
      changed = true;
      return { ...l, events };
    });
    if (!changed) return;
    this.history.push(take);
    this.take = { ...take, lines };
    this.resync();
  }

  // after the notes changed under a running loop: carry on from the same place
  private resync(): void {
    if (this.state !== 'playing') return;
    this.silence();
    const position = this.engine.now() - this.loopStart;
    this.take!.lines.forEach((line, i) => {
      const events = this.segmentEvents(line);
      const next = events.findIndex((e) => e.t > position);
      this.cursors[i] = next === -1 ? events.length : next;
    });
  }

  /** Arms the next line: it records one whole pass of the loop, starting when the loop restarts. */
  addLine(): void {
    if (this.state !== 'playing' || this.dub !== 'off' || this.lineCount >= MAX_LINES || this.getRegion()) return;
    this.dubEvents = [];
    this.dubSound = null;
    this.held.clear();
    this.dub = 'armed';
    this.countDub();
  }

  // the metronome comes back: from the next beat, through the pass that records
  private countDub(): void {
    const { length, meter } = this.take!;
    const beats = Math.round(length / this.click);
    for (let k = Math.ceil((this.engine.now() + 0.02 - this.loopStart) / this.click); k < beats * 2; k++) {
      const inBar = k % meter.clicks;
      this.clicks.push(this.engine.playClick(this.loopStart + k * this.click, inBar === 0 ? 2 : meter.accents.includes(inBar) ? 1 : 0));
    }
  }

  /** Drops the line being recorded or, if none, the last one recorded. The first stays. */
  removeLine(): void {
    if (!this.take) return;
    if (this.dub !== 'off') this.cancelDub();
    else if (this.take.lines.length > 1) {
      this.silence(this.take.lines.length - 1);
      this.history.push(this.take);
      this.take = { ...this.take, lines: this.take.lines.slice(0, -1) };
      this.applyLevels();
    }
  }

  /** Deletes any line, as long as another stays. Undo brings it back. */
  deleteLine(index: number): void {
    const take = this.take;
    if (!take || this.dub !== 'off' || take.lines.length < 2 || !take.lines[index]) return;
    this.history.push(take);
    this.take = { ...take, lines: take.lines.filter((_, i) => i !== index) };
    this.applyLevels();
    this.resync();
  }

  /** Beats left before the loop restarts. */
  beatsToRestart(): number {
    if (!this.take) return 0;
    return Math.max(1, Math.ceil((this.loopStart + this.take.length - this.engine.now()) / this.click - 1e-6));
  }

  private cancelDub(): void {
    if (this.dub !== 'off') this.cancelClicks();
    this.dub = 'off';
    this.dubEvents = [];
    this.dubSound = null;
    this.held.clear();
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
    if (!this.take || this.dub !== 'off' || (this.state !== 'playing' && this.state !== 'stopped')) return;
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

  private segmentEvents(line: Line): LoopEvent[] {
    const all = this.playedEvents(line);
    const { start, length } = this.span();
    const key = `${start}:${length}`;
    let cached = this.segments.get(line);
    if (cached?.from !== all || cached.key !== key) {
      cached = { from: all, key, events: this.region ? cut(all, start, length) : all };
      this.segments.set(line, cached);
    }
    return cached.events;
  }

  /** Next grid choice. It works while the loop plays, from the next stroke on. */
  cycleGrid(): void {
    const grids = this.grids();
    this.grid = grids[(grids.indexOf(this.grid) + 1) % grids.length];
    this.resync();
  }
  getBars(): number { return this.take ? this.take.bars : this.target; }

  /** Bars can change before recording, and on a recorded loop that is not taking a new line. */
  get canChangeBars(): boolean {
    return this.state === 'empty' || ((this.state === 'playing' || this.state === 'stopped') && this.dub === 'off');
  }

  /** One bar more (empty, at the end) or one less (the last one, with the strokes that start in it). */
  changeBars(delta: 1 | -1): void {
    if (!this.canChangeBars) return;
    const bars = this.getBars() + delta;
    if (bars < 1 || bars > MAX_BARS) return;
    const take = this.take;
    if (!take) { this.target = bars; return; } // a recorded loop keeps the choice for the next one
    const length = (take.length / take.bars) * bars;
    this.history.push(take);
    this.take = { ...take, bars, length, lines: take.lines.map((l) => ({ ...l, events: cut(l.events, 0, length) })) };
    this.region = null;
    this.pending = null;
    this.resync();
  }

  setBpm(bpm: number): void {
    if (this.state !== 'empty') return; // the tempo is fixed once something is recorded
    this.bpm = Math.max(BPM.MIN, Math.min(BPM.MAX, bpm));
    this.onTempo(this.bpm);
  }

  setMeter(name: Meter['name']): void {
    if (this.state !== 'empty') return; // fixed once something is recorded, like the tempo
    this.meter = METERS.find((m) => m.name === name) ?? this.meter;
    if (!this.grids().includes(this.grid)) this.grid = 0;
  }

  // in 6/8 a quarter note would cut across the two groups: no 1/4 grid there
  private grids(): Grid[] {
    return GRIDS.filter((g) => !(g === 1 && this.meter.perBeat === 3));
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
    this.quiet();
    const now = this.engine.now();
    if (this.state === 'empty') this.startCountIn(now);
    else if (this.state === 'countIn') this.abort();
    else if (this.state === 'recording') this.close(now);
    else if (this.state === 'playing') this.stop();
    else if (this.state === 'stopped') this.play(now);
  }

  record(type: LoopEvent['type'], id: number, x = 0, y = 0): void {
    const now = this.engine.now();
    if (this.dub !== 'off') {
      // armed: only a touch just before the restart counts, as its first beat
      const start = this.dub === 'armed' ? this.loopStart + this.take!.length : this.loopStart;
      if (now >= start - EARLY) this.capture(this.dubEvents, now - start, type, id, x, y);
      return;
    }
    if (this.state !== 'recording' && this.state !== 'closing' && this.state !== 'countIn') return;
    if (now >= this.startAt - EARLY) this.capture(this.events, now - this.startAt, type, id, x, y);
  }

  private capture(into: LoopEvent[], t: number, type: LoopEvent['type'], id: number, x: number, y: number): void {
    let echo: number | undefined;
    if (type === 'down') {
      this.held.add(id);
      const now = this.engine.captureSound();
      echo = now.echoTime;
      if (this.dub !== 'off') this.dubSound ??= now;
      else this.sound ??= now;
    } else if (!this.held.has(id)) return;
    const last = into.filter((e) => e.id === id).pop();
    const at = type === 'up' && last ? { x: last.x, y: last.y } : { x, y };
    into.push({ t: Math.max(0, t), type, id, ...at, ...(echo === undefined ? {} : { echo }) });
    if (type === 'up') this.held.delete(id);
  }

  // keeps what starts inside the loop and lifts the fingers still down at its end
  private closeLine(recorded: LoopEvent[], length: number): LoopEvent[] | null {
    const events = recorded.filter((e) => e.t < length);
    const open = new Map<number, LoopEvent>();
    events.forEach((e) => (e.type === 'up' ? open.delete(e.id) : open.set(e.id, e)));
    open.forEach((e) => events.push({ ...e, t: length, type: 'up' }));
    return events.some((e) => e.type === 'down') ? numbered(events) : null;
  }

  /** To be called often (every few milliseconds) while the state is not empty or stopped. */
  tick(): void {
    const now = this.engine.now();
    if (this.state === 'countIn' && now >= this.startAt) this.state = 'recording';
    if (this.state === 'recording' && now >= this.startAt + this.target * this.bar) {
      this.bars = this.target;
      this.finish();
    }
    if (this.state === 'closing' && now >= this.startAt + this.length) this.finish();
    if (this.state === 'playing') this.playUpTo(now);
    this.playPreview(now);
  }

  /** Where we are: beat of the count-in, and position in the loop from 0 to 1. */
  progress(): { countBeat: number; position: number } {
    const now = this.engine.now();
    const countBeat = this.state === 'countIn'
      ? Math.max(1, this.meter.clicks - Math.floor((this.startAt - now - 1e-6) / this.click))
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
    this.quiet();
    if (this.state === 'countIn' || this.state === 'recording' || this.state === 'closing') this.abort();
    else if (this.state === 'playing') {
      this.cancelDub();
      this.silence();
      if (this.pending) this.region = this.pending.region;
      this.pending = null;
      this.state = 'stopped';
    }
  }

  clear(): void {
    this.quiet();
    this.silence();
    this.cancelClicks();
    this.cancelDub();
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
    this.bpm = this.take!.bpm;
    this.meter = this.take!.meter;
    this.onTempo(this.bpm);
    this.state = 'stopped';
  }

  private startCountIn(now: number): void {
    this.events = [];
    this.held.clear();
    this.sound = null;
    this.startAt = now + 0.05 + this.bar;
    const { clicks, accents } = this.meter;
    for (let i = -clicks; i < this.target * clicks; i++) {
      const inBar = (i + clicks) % clicks;
      this.clicks.push(this.engine.playClick(this.startAt + i * this.click, inBar === 0 ? 2 : accents.includes(inBar) ? 1 : 0));
    }
    this.state = 'countIn';
  }

  private close(now: number): void {
    this.bars = Math.max(1, Math.min(this.target, Math.ceil((now - this.startAt - LATE_OK) / this.bar)));
    this.length = this.bars * this.bar;
    if (now >= this.startAt + this.length) this.finish();
    else this.state = 'closing'; // plays on to the end of the bar
  }

  private finish(): void {
    const length = this.bars * this.bar;
    this.cancelClicks();
    const events = this.closeLine(this.events, length);
    if (!events || !this.sound) {
      this.events = [];
      this.state = 'empty';
      return;
    }
    this.cache.clear();
    this.segments.clear();
    this.history = [];
    this.take = { lines: [{ events, sound: this.sound }], length, bars: this.bars, meter: this.meter, bpm: this.bpm };
    this.cleared = null;
    this.held.clear();
    this.loopStart = this.startAt + length;
    this.cursors.fill(0);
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
    this.cursors.fill(0);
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
      this.cursors.fill(0);
    }
    let { length } = this.span();
    // after a long freeze (tab in the background) start over instead of firing everything at once
    if (now - this.loopStart > take.length * 2) {
      if (this.pending) this.region = this.pending.region;
      this.pending = null;
      ({ length } = this.span());
      this.silence();
      this.cancelDub();
      this.loopStart = now;
      this.cursors.fill(0);
    }
    if (now - this.loopStart >= length) {
      this.dispatch(length);
      this.silence();
      this.loopStart += length;
      this.cursors.fill(0);
      this.turnDub(length);
    }
    this.dispatch(now - this.loopStart);
  }

  // the loop restarted: an armed line starts recording, a recorded one joins the loop
  private turnDub(length: number): void {
    if (this.dub === 'armed') this.dub = 'recording';
    else if (this.dub === 'recording') {
      const events = this.closeLine(this.dubEvents, length);
      if (events && this.dubSound) {
        this.history.push(this.take!); // Undo takes the new line away
        this.take = { ...this.take!, lines: [...this.take!.lines, { events, sound: this.dubSound }] };
      }
      this.cancelDub();
    }
  }

  private dispatch(upTo: number): void {
    this.take!.lines.forEach((line, i) => {
      const events = this.segmentEvents(line);
      while (this.cursors[i] < events.length && events[this.cursors[i]].t <= upTo) {
        const e = events[this.cursors[i]++];
        const id = VOICE_BASE * (i + 1) + e.id;
        if (e.type === 'down') {
          this.engine.pinSound(id, this.soundOf(line, i, e));
          this.engine.createVoice(id, e.x, e.y);
          this.sounding.set(id, { x: e.x, y: e.y });
          this.tell({ type: 'down', id, x: e.x, y: e.y });
        } else if (this.sounding.has(id)) {
          if (e.type === 'move') {
            this.engine.updateVoice(id, e.x, e.y);
            this.sounding.set(id, { x: e.x, y: e.y });
            this.tell({ type: 'move', id, x: e.x, y: e.y });
          } else this.let(id);
        }
      }
    });
  }

  // releases one loop voice; a tap comes back with its echo, for the pad to draw
  private let(id: number): void {
    const at = this.sounding.get(id);
    if (!at) return;
    const echo = this.engine.releaseVoice(id) as ReadonlyArray<Pulse> | null | undefined;
    this.sounding.delete(id);
    this.tell({ type: 'up', id, ...at, echo: Array.isArray(echo) ? echo : null });
  }

  private silence(line?: number): void {
    [...this.sounding.keys()].forEach((id) => {
      if (line !== undefined && Math.floor(id / VOICE_BASE) !== line + 1) return;
      this.let(id);
    });
  }

  private cancelClicks(): void {
    this.clicks.forEach((cancel) => cancel());
    this.clicks = [];
  }
}
