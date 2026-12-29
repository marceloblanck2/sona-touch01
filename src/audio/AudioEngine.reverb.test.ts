// The reverb is one shared bus whose size follows the trail length.
import { describe, it, expect } from 'vitest';
import { AudioEngine } from './AudioEngine';

describe('reverb size follows the trail', () => {
  it('a longer trail gives an equal or longer room', () => {
    let prev = 0;
    for (let t = 0.5; t <= 8; t += 0.35) {
      const size = AudioEngine.reverbSizeForTrail(t);
      expect(size).toBeGreaterThanOrEqual(prev);
      prev = size;
    }
  });

  it('stays between half a second and four seconds, in quarter-second steps', () => {
    expect(AudioEngine.reverbSizeForTrail(0.5)).toBe(0.5);
    expect(AudioEngine.reverbSizeForTrail(8)).toBe(4);
    for (const t of [0.5, 1.2, 3, 5.7, 8]) {
      const size = AudioEngine.reverbSizeForTrail(t);
      expect(size).toBeGreaterThanOrEqual(0.5);
      expect(size).toBeLessThanOrEqual(4);
      expect(size * 4).toBeCloseTo(Math.round(size * 4));
    }
  });

  it('the default trail (3 s) gives a room of about two seconds', () => {
    expect(AudioEngine.reverbSizeForTrail(3)).toBe(2);
  });
});

// Both ways of starting the sound must end with the reverb in place. forceRecreateContext (used by the
// pad whenever the browser starts the audio suspended, which is the normal case on iOS and Firefox)
// once built its own chain without it.
import { beforeEach } from 'vitest';

const param = () => ({
  value: 0,
  setValueAtTime() {},
  setTargetAtTime() {},
  linearRampToValueAtTime() {},
  cancelScheduledValues() {},
});
const node = () => ({
  connect() {},
  disconnect() {},
  start() {},
  stop() {},
  gain: param(),
  delayTime: param(),
  frequency: param(),
  Q: param(),
  pan: param(),
  threshold: param(),
  knee: param(),
  ratio: param(),
  attack: param(),
  release: param(),
  getFloatTimeDomainData() {},
});

class FakeAudioContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  createOscillator = node;
  createGain = node;
  createDynamicsCompressor = node;
  createAnalyser = node;
  createBiquadFilter = node;
  createStereoPanner = node;
  createBufferSource = node;
  createDelay = node;
  createBuffer(_c: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

describe('the reverb exists on every way of starting the sound', () => {
  type Inner = { reverbSend: unknown; reverbCombFeedback: unknown[]; analyser: unknown };
  let engine: AudioEngine;

  beforeEach(() => {
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
    engine = new AudioEngine();
  });

  it('initialize() builds it', () => {
    engine.initialize();
    const e = engine as unknown as Inner;
    expect(e.reverbSend).toBeTruthy();
    expect(e.reverbCombFeedback.length).toBe(8);
  });

  it('forceRecreateContext() builds it too, and keeps the analyser', () => {
    engine.forceRecreateContext();
    const e = engine as unknown as Inner;
    expect(e.reverbSend).toBeTruthy();
    expect(e.reverbCombFeedback.length).toBe(8);
    expect(e.analyser).toBeTruthy();
  });

  it('recreating the context twice does not pile up combs', () => {
    engine.forceRecreateContext();
    engine.forceRecreateContext();
    expect((engine as unknown as Inner).reverbCombFeedback.length).toBe(8);
  });
});

describe('pitch glide follows the gap between updates', () => {
  it('keeps the base glide when updates are frequent', () => {
    expect(AudioEngine.adaptiveGlide(0.03, 0.016)).toBe(0.03);
    expect(AudioEngine.adaptiveGlide(0.03, 0.033)).toBe(0.03);
  });

  it('stretches it when updates arrive slowly, up to a cap', () => {
    expect(AudioEngine.adaptiveGlide(0.03, 0.1)).toBeCloseTo(0.07);
    expect(AudioEngine.adaptiveGlide(0.03, 0.06)).toBeCloseTo(0.042);
    expect(AudioEngine.adaptiveGlide(0.03, 0.5)).toBe(0.09);
  });

  it('never goes below a longer glide the field asks for', () => {
    expect(AudioEngine.adaptiveGlide(0.08, 0.02)).toBe(0.08);
  });
});

describe('reverb on and off (Trail Off)', () => {
  type Inner = { reverbSend: unknown; reverbOut: unknown; reverbCombFeedback: unknown[] };
  beforeEach(() => {
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  });

  it('can be turned off and on again without errors, before or after the sound starts', () => {
    const engine = new AudioEngine();
    engine.setReverbEnabled(false); // before the audio exists
    expect(engine.isReverbEnabled()).toBe(false);
    engine.initialize();
    engine.setReverbEnabled(true);
    engine.setReverbEnabled(false);
    engine.setReverbEnabled(false); // twice in a row is fine
    engine.setReverbEnabled(true);
    expect(engine.isReverbEnabled()).toBe(true);
    expect((engine as unknown as Inner).reverbCombFeedback.length).toBe(8);
  });

  it('keeps being off when the context is recreated', () => {
    const engine = new AudioEngine();
    engine.initialize();
    engine.setReverbEnabled(false);
    engine.forceRecreateContext();
    expect(engine.isReverbEnabled()).toBe(false);
    expect((engine as unknown as Inner).reverbOut).toBeTruthy();
  });
});

describe('reverb on and off (Trail Off)', () => {
  type Inner = { reverbSend: unknown; reverbOut: unknown; reverbCombFeedback: unknown[] };
  beforeEach(() => {
    (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  });

  it('can be turned off and on again without errors, before or after the sound starts', () => {
    const engine = new AudioEngine();
    engine.setReverbEnabled(false); // before the audio exists
    expect(engine.isReverbEnabled()).toBe(false);
    engine.initialize();
    engine.setReverbEnabled(true);
    engine.setReverbEnabled(false);
    engine.setReverbEnabled(false); // twice in a row is fine
    engine.setReverbEnabled(true);
    expect(engine.isReverbEnabled()).toBe(true);
    expect((engine as unknown as Inner).reverbCombFeedback.length).toBe(8);
  });

  it('keeps being off when the context is recreated', () => {
    const engine = new AudioEngine();
    engine.initialize();
    engine.setReverbEnabled(false);
    engine.forceRecreateContext();
    expect(engine.isReverbEnabled()).toBe(false);
    expect((engine as unknown as Inner).reverbOut).toBeTruthy();
  });
});
