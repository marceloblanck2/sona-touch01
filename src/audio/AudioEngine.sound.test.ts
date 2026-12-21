// What the ear should be able to tell apart: three fields on the same tonic
// played in scale steps, a lockable note, a timbre that follows gesture speed.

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
  createConvolver = node;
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

function makeEngine(fieldId: string | null): AudioEngine {
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  const engine = new AudioEngine();
  engine.initialize();
  engine.setMappings({ x: 'pan', y: 'frequency' });
  engine.setTonalField(MUSICAL_PRESETS.find((preset) => preset.id === fieldId) ?? null);
  return engine;
}

const fields = MUSICAL_PRESETS.filter((p) => p.scaleKey !== 'chromatic');

describe('tonal fields', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('share the same tonic', () => {
    expect(fields).toHaveLength(3);
    expect(new Set(fields.map((p) => p.rootMidi)).size).toBe(1);
  });

  it.each(fields)('$id: a fast sweep plays only scale steps, and all of them', async (field) => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const engine = makeEngine(field.id);
    const scale = (engine as unknown as { scaleNotes: { freq: number }[] }).scaleNotes
      .map((note) => note.freq);
    const voice = await engine.createVoice(1, 0.5, 1);
    const heard = new Set<number>([voice!.currentFrequency]);

    for (let step = 1; step <= 2000; step++) {
      now += 0.1; // 5 pad heights per second
      engine.updateVoice(1, 0.5, 1 - step / 2000);
      heard.add(voice!.currentFrequency);
    }

    expect([...heard].sort((a, b) => a - b)).toEqual(scale);
    engine.releaseVoice(1);
  });
});

describe('note lock', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('locks the last note played and releases it', async () => {
    const engine = makeEngine('tonal-d-major');
    expect(engine.toggleNoteLock()).toBeNull(); // nothing played yet

    await engine.createVoice(1, 0.5, 1);
    engine.releaseVoice(1);
    expect(engine.toggleNoteLock()).toBe('D4');
    expect(engine.toggleNoteLock()).toBeNull();
  });

  it('is released by Stop', async () => {
    const engine = makeEngine('tonal-d-major');
    await engine.createVoice(1, 0.5, 1);
    engine.toggleNoteLock();
    engine.stopAllSound();
    expect(engine.toggleNoteLock()).toBeNull();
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

describe('pure timbre', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('is a single sine that keeps its level while moving', async () => {
    const engine = makeEngine('tonal-d-major');
    engine.setTimbre('pure');
    const voice = await engine.createVoice(1, 0.5, 1);
    const level = voice!.gains[0].gain.value;

    engine.updateVoice(1, 0.5, 0.2);

    expect(voice!.oscillators).toHaveLength(1);
    expect(voice!.gains).toHaveLength(1);
    expect(voice!.gains[0].gain.value).toBe(level);
    expect(voice!.currentFrequency).toBeGreaterThan(288);
    engine.releaseVoice(1);
  });
});
