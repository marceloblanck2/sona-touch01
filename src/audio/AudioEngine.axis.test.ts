// Regression tests for the pitch axis and the resolved base hue.
// Background: with a tonal field active, main resolved the note from X
// (mapped to pan in the UI) instead of Y (mapped to frequency).
// These tests fail on main at 649fd7c and pass once the tonal axis is configurable,
// with Y as the default.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AudioEngine } from './AudioEngine';
import { colorToAudioParams } from '../utils/colorUtils';
import { MUSICAL_PRESETS } from './scales/MUSICAL_PRESETS';

// Minimal Web Audio stand-in: records the last value set on each parameter.
const param = () => {
  const p: Record<string, unknown> & { value: number; last: number } = {
    value: 0,
    last: 0,
    setValueAtTime: (v: number) => { p.last = v; },
    setTargetAtTime: (v: number) => { p.last = v; },
    linearRampToValueAtTime: (v: number) => { p.last = v; },
    exponentialRampToValueAtTime: (v: number) => { p.last = v; },
    cancelScheduledValues: () => {},
  };
  return p;
};

const node = () => ({
  type: '',
  gain: param(),
  frequency: param(),
  Q: param(),
  pan: param(),
  delayTime: param(),
  threshold: param(),
  knee: param(),
  ratio: param(),
  attack: param(),
  release: param(),
  buffer: null,
  loop: false,
  connect: () => {},
  disconnect: () => {},
  start: () => {},
  stop: () => {},
  getFloatTimeDomainData: () => {},
});

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  createOscillator = node;
  createGain = node;
  createDynamicsCompressor = node;
  createAnalyser = node;
  createBiquadFilter = node;
  createStereoPanner = node;
  createBufferSource = node;
  createDelay = node;
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

// Same starting point as the app: X -> pan, Y -> frequency, default color.
function makeEngine(withField: boolean): AudioEngine {
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  const engine = new AudioEngine();
  engine.initialize();
  engine.setSynestheticParams(colorToAudioParams({ h: 210, s: 60, l: 55 }));
  engine.setMappings({ x: 'pan', y: 'frequency' });
  const cMajor = MUSICAL_PRESETS.find((preset) => preset.id === 'tonal-c-major') ?? null;
  engine.setTonalField(withField ? cMajor : null);
  return engine;
}

async function touch(engine: AudioEngine, x: number, y: number) {
  const voice = await engine.createVoice(1, x, y);
  const state = engine.getResolvedState(1);
  const result = {
    frequency: voice?.currentFrequency ?? NaN,
    note: state ? `${state.note}${state.octave}` : null,
    hue: state ? state.hue : null,
  };
  engine.releaseVoice(1);
  return result;
}

// A Y position whose raw frequency lands exactly on a scale note,
// so gravity cannot pull it to a neighbour.
function yOnScaleNote(engine: AudioEngine, index: number): number {
  const notes = (engine as unknown as { scaleNotes: unknown[] }).scaleNotes;
  return 1 - index / (notes.length - 1);
}

describe('pitch axis with a tonal field', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('moving up (Y) raises the pitch', async () => {
    const engine = makeEngine(true);
    const low = await touch(engine, 0.5, 0.9);
    const high = await touch(engine, 0.5, 0.1);
    expect(high.frequency).toBeGreaterThan(low.frequency);
    expect(high.note).not.toBe(low.note);
  });

  it('moving sideways (X) keeps the note', async () => {
    const engine = makeEngine(true);
    const y = yOnScaleNote(engine, 2);
    const left = await touch(engine, 0.1, y);
    const right = await touch(engine, 0.9, y);
    expect(left.note).not.toBeNull();
    expect(right.note).toBe(left.note);
  });

  it('the same note in the same field and setup gives the same base hue', async () => {
    const engine = makeEngine(true);
    const y = yOnScaleNote(engine, 3);
    const first = await touch(engine, 0.1, y);
    const second = await touch(engine, 0.9, y);
    const again = await touch(engine, 0.1, y);
    expect(first.hue).not.toBeNull();
    expect(second.hue).toBe(first.hue);
    expect(again.hue).toBe(first.hue);
  });
});

describe('pitch axis without a tonal field', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('moving up (Y) raises the pitch, as before', async () => {
    const engine = makeEngine(false);
    const low = await touch(engine, 0.5, 0.9);
    const high = await touch(engine, 0.5, 0.1);
    expect(high.frequency).toBeGreaterThan(low.frequency);
  });
});
