// What the ear should be able to tell apart: three fields on the same tonic
// played in scale steps, a lockable note, a timbre that follows gesture speed.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AudioEngine } from './AudioEngine';
import { MUSICAL_PRESETS } from './scales/MUSICAL_PRESETS';
import { ECHO, FINGER_DUCK_DB, FLOW, OUTPUT_DRIVE, REVERB, SIZE, TRAIL } from '../utils/constants';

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
  onended: null,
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
  createConvolver = node;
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

describe('space around the sound', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  const inside = (engine: AudioEngine) =>
    engine as unknown as {
      masterGain: { gain: Param };
      reverb: { wet: { gain: { value: number } } };
      ringing: Set<unknown>;
    };

  it('size sets the level and Volume stays the ceiling', () => {
    const engine = makeEngine('tonal-d-major');
    engine.setMasterVolume(0.8);
    engine.setSize(SIZE.MIN);
    const small = inside(engine).masterGain.gain.last;
    engine.setSize(SIZE.MAX);
    const large = inside(engine).masterGain.gain.last;

    expect(small).toBeCloseTo(0.8 * SIZE.FLOOR * OUTPUT_DRIVE);
    expect(large).toBeCloseTo(0.8 * OUTPUT_DRIVE);
  });

  it('each extra finger lowers the output, and lifting restores it', async () => {
    const engine = makeEngine('tonal-d-major');
    engine.stopAllSound();
    await engine.createVoice(1, 0.5, 0.5);
    const one = inside(engine).masterGain.gain.last;

    await engine.createVoice(2, 0.3, 0.3);
    expect(inside(engine).masterGain.gain.last).toBeCloseTo(one * 10 ** (-FINGER_DUCK_DB[1] / 20));

    engine.releaseVoice(2);
    expect(inside(engine).masterGain.gain.last).toBeCloseTo(one);
    engine.stopAllSound();
  });

  it('a longer trail gives more reverb, within the limit', () => {
    const engine = makeEngine('tonal-d-major');
    engine.setTrail(TRAIL.MIN);
    const short = inside(engine).reverb.wet.gain.value;
    engine.setTrail(TRAIL.MAX);
    const long = inside(engine).reverb.wet.gain.value;

    expect(short).toBeCloseTo(REVERB.WET_MIN);
    expect(long).toBeCloseTo(REVERB.WET_MAX);
  });

  it.each(['pure', 'current'] as const)(
    '%s: a tap repeats the voice three times; held or dragged touches do not',
    async (timbre) => {
      let now = 1000;
      vi.spyOn(performance, 'now').mockImplementation(() => now);
      const engine = makeEngine('tonal-d-major');
      engine.setTimbre(timbre);

      await engine.createVoice(1, 0.5, 0.5);
      now += 100;
      expect(engine.releaseVoice(1)!.map((pulse) => pulse.delay)).toEqual(
        [1, 2, 3].map((n) => expect.closeTo(n * ECHO.TIME_MIN))
      );
      expect(inside(engine).ringing.size).toBe(ECHO.REPEATS.length);

      await engine.createVoice(2, 0.5, 0.5);
      now += ECHO.TAP_MS + 50;
      expect(engine.releaseVoice(2)).toBeNull();

      await engine.createVoice(3, 0.2, 0.5);
      now += 100;
      engine.updateVoice(3, 0.6, 0.5);
      expect(engine.releaseVoice(3)).toBeNull();

      engine.stopAllSound();
      expect(inside(engine).ringing.size).toBe(0);

      engine.setEchoTime(0);
      await engine.createVoice(4, 0.5, 0.5);
      expect(engine.releaseVoice(4)).toBeNull();
  });
});
