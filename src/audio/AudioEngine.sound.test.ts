// What the ear should be able to tell apart: a tonic drone, three fields on the
// same tonic, and a timbre that follows gesture speed.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AudioEngine } from './AudioEngine';
import { MUSICAL_PRESETS } from './scales/MUSICAL_PRESETS';
import { FLOW } from '../utils/constants';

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

type Param = { last: number };
type Internals = {
  drone: { gain: { gain: Param } } | null;
};

function makeEngine(fieldId: string | null): AudioEngine {
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  const engine = new AudioEngine();
  engine.initialize();
  engine.setMappings({ x: 'pan', y: 'frequency' });
  engine.setTonalField(MUSICAL_PRESETS.find((preset) => preset.id === fieldId) ?? null);
  return engine;
}

const droneLevel = (engine: AudioEngine) =>
  (engine as unknown as Internals).drone?.gain.gain.last ?? 0;

describe('tonal fields', () => {
  it('share the same tonic', () => {
    const roots = MUSICAL_PRESETS.filter((p) => p.scaleKey !== 'chromatic').map((p) => p.rootMidi);
    expect(roots).toHaveLength(3);
    expect(new Set(roots).size).toBe(1);
  });
});

describe('tonic drone', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('sounds while there is a touch and stops on release', async () => {
    const engine = makeEngine('tonal-d-major');
    await engine.createVoice(1, 0.5, 0.5);
    const one = droneLevel(engine);
    expect(one).toBeGreaterThan(0);

    await engine.createVoice(2, 0.5, 0.2);
    expect(droneLevel(engine)).toBeLessThan(one);

    engine.releaseVoice(2);
    engine.releaseVoice(1);
    expect(droneLevel(engine)).toBe(0);
  });

  it('stays silent without a tonal field', async () => {
    const engine = makeEngine(null);
    await engine.createVoice(1, 0.5, 0.5);
    expect(droneLevel(engine)).toBe(0);
    engine.releaseVoice(1);
  });
});

describe('gesture speed', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('opens the harmonics when moving and closes them when still', async () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const engine = makeEngine('tonal-d-major');
    const voice = await engine.createVoice(1, 0.5, 0.9);
    const harmonics = voice!.gains[4].gain as unknown as Param;
    const still = harmonics.last;

    now += 100;
    engine.updateVoice(1, 0.5, 0.6); // 3 pad widths per second
    expect(harmonics.last).toBeGreaterThan(still);
    expect(harmonics.last).toBeCloseTo(FLOW.HARMONICS_MAX);

    now += FLOW.REST_AFTER_MS + 10;
    engine.refreshResolvedStates();
    expect(harmonics.last).toBeCloseTo(FLOW.HARMONICS_MIN);
    engine.releaseVoice(1);
  });
});
