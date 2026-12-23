// A touch can carry its own sound (for loop tracks), untouched by later changes of the pad.
import { describe, it, expect } from 'vitest';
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
  setPeriodicWave: () => {},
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
  createPeriodicWave = () => ({});
  createBufferSource = node;
  createDelay = node;
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

const preset = (id: string) => MUSICAL_PRESETS.find((p) => p.id === id)!;
const tonal = MUSICAL_PRESETS.filter((p) => p.scaleKey !== 'chromatic');
const [fieldA, fieldB] = [tonal[0], tonal.find((p) => p.rootMidi !== tonal[0].rootMidi)!];

function makeEngine(): AudioEngine {
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  const engine = new AudioEngine();
  engine.initialize();
  engine.stopAllSound();
  engine.setSynestheticParams(colorToAudioParams({ h: 210, s: 60, l: 55 }));
  engine.setMappings({ x: 'pan', y: 'frequency' });
  engine.setTimbre('light');
  engine.setTonalField(fieldA);
  return engine;
}

describe('sound pinned to a touch', () => {
  it('keeps its timbre and notes after the pad changes, and leaves the pad as it was set', async () => {
    const engine = makeEngine();
    const sound = engine.captureSound();
    const before = (await engine.createVoice(1, 0.5, 0.3))!.currentFrequency;
    engine.releaseVoice(1);

    engine.setTimbre('pure');
    engine.setTonalField(fieldB);
    engine.pinSound(100, sound);
    const track = (await engine.createVoice(100, 0.5, 0.3))!;
    const live = (await engine.createVoice(2, 0.5, 0.3))!;

    expect(track.timbre).toBe('light');
    expect(track.currentFrequency).toBeCloseTo(before);
    expect(live.timbre).toBe('pure');
    expect(engine.getZones()).toEqual(['pure']);
    expect(engine.getCurrentTonalField()).toBe(fieldB);

    engine.updateVoice(100, 0.5, 0.3);
    engine.refreshResolvedStates();
    expect(track.currentFrequency).toBeCloseTo(before);
    expect(engine.getCurrentTonalField()).toBe(fieldB);
    engine.stopAllSound();
  });

  it('is not silenced by a change of timbre or zones, but Stop silences it', async () => {
    const engine = makeEngine();
    engine.pinSound(100, engine.captureSound());
    await engine.createVoice(100, 0.2, 0.5);
    await engine.createVoice(1, 0.8, 0.5);

    engine.setTimbre('heavy');
    expect(engine.isPointerActive(100)).toBe(true);
    expect(engine.isPointerActive(1)).toBe(false);
    engine.setScaleZones([preset(fieldA.id), preset(fieldB.id)]);
    expect(engine.isPointerActive(100)).toBe(true);
    expect(engine.getResolvedState(100)).not.toBeNull();

    engine.stopAllSound();
    expect(engine.getActiveVoiceCount()).toBe(0);
  });

  it('is forgotten on release, so the same id follows the pad again', async () => {
    const engine = makeEngine();
    engine.pinSound(100, engine.captureSound());
    await engine.createVoice(100, 0.5, 0.5);
    await engine.createVoice(100, 0.5, 0.5); // a replaced voice keeps the sound
    engine.releaseVoice(100);
    engine.setTimbre('pure');
    expect((await engine.createVoice(100, 0.5, 0.5))!.timbre).toBe('pure');
    engine.stopAllSound();
  });
});
