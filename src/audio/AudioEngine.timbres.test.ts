// The low-cost timbres: Leve and Pesado (one wave + one filter) and Percussivo (one hit per touch).
// What matters here: few nodes per voice, the right octave, a hit that is not struck again while
// moving, and an echo that follows the timbre.

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AudioEngine, Timbre } from './AudioEngine';
import { ECHO } from '../utils/constants';

const counts: Record<string, number> = {};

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

const makeNode = (kind: string) => () => {
  counts[kind] = (counts[kind] ?? 0) + 1;
  return {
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
    setPeriodicWave: () => { counts.setPeriodicWave = (counts.setPeriodicWave ?? 0) + 1; },
    getFloatTimeDomainData: () => {},
  };
};

class FakeAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 100;
  destination = {};
  createOscillator = makeNode('oscillator');
  createGain = makeNode('gain');
  createDynamicsCompressor = makeNode('compressor');
  createConvolver = makeNode('convolver');
  createAnalyser = makeNode('analyser');
  createBiquadFilter = makeNode('biquad');
  createStereoPanner = makeNode('panner');
  createBufferSource = makeNode('bufferSource');
  createDelay = makeNode('delay');
  createPeriodicWave = () => ({});
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
}

function makeEngine(timbre: Timbre): AudioEngine {
  (window as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext;
  const engine = new AudioEngine();
  engine.initialize();
  engine.setMappings({ x: 'frequency', y: 'filter' });
  engine.setTimbre(timbre);
  engine.setEchoTime(0.3);
  return engine;
}

const nodesNow = () => Object.values(counts).reduce((sum, n) => sum + n, 0);

beforeEach(() => {
  for (const key of Object.keys(counts)) delete counts[key];
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(performance, 'now').mockReturnValue(1000);
});

describe('tone timbres (Leve, Pesado)', () => {
  it.each([
    ['light', 0.5],
    ['heavy', 0.25],
  ] as const)('%s: one wave, runs at the note x %s, and stays light', async (timbre, octave) => {
    const engine = makeEngine(timbre);
    const before = nodesNow();
    const voice = await engine.createVoice(1, 0.5, 0.5);
    const created = nodesNow() - before;

    expect(voice!.oscillators).toHaveLength(1);
    expect(voice!.oscillators[0].frequency.value).toBeDefined();
    expect((voice!.oscillators[0].frequency as unknown as { last: number }).last)
      .toBeCloseTo(voice!.currentFrequency * octave);
    expect(created).toBeLessThanOrEqual(8); // 'current' needs about 30
    expect(counts.setPeriodicWave).toBeGreaterThanOrEqual(1);
    engine.releaseVoice(1);
  });

  it('keep a slower release than the other timbres, and a precise attack window', async () => {
    const engine = makeEngine('light');
    const voice = await engine.createVoice(1, 0.5, 0.5);
    expect(voice!.releaseTime).toBeGreaterThan(0.09);
    expect(voice!.attackUntil).toBeGreaterThan(performance.now());
    engine.releaseVoice(1);
  });

  it('the pitch follows the finger', async () => {
    const engine = makeEngine('heavy');
    const voice = await engine.createVoice(1, 0.2, 0.5);
    const low = voice!.currentFrequency;
    engine.updateVoice(1, 0.8, 0.5);
    expect(voice!.currentFrequency).toBeGreaterThan(low);
    engine.releaseVoice(1);
  });
});

describe('percussive timbre', () => {
  it('strikes one hit per touch: a body and a noise source, and nothing new while moving', async () => {
    const engine = makeEngine('perc');
    const voice = await engine.createVoice(1, 0.5, 0.5);
    expect(voice!.oscillators).toHaveLength(2);

    const before = nodesNow();
    engine.updateVoice(1, 0.7, 0.4);
    engine.updateVoice(1, 0.9, 0.3);
    expect(nodesNow()).toBe(before);
    expect(voice!.x).toBeCloseTo(0.9);
    engine.releaseVoice(1);
  });

  it('the hit is tuned by the note, so a higher position gives a higher body', async () => {
    const engine = makeEngine('perc');
    const low = await engine.createVoice(1, 0.1, 0.5);
    const high = await engine.createVoice(2, 0.9, 0.5);
    expect(high!.currentFrequency).toBeGreaterThan(low!.currentFrequency);
    engine.releaseVoice(1);
    engine.releaseVoice(2);
  });

  it('lets the hit ring out after a quick lift', async () => {
    const engine = makeEngine('perc');
    const voice = await engine.createVoice(1, 0.5, 0.5);
    expect(voice!.releaseTime).toBeGreaterThanOrEqual(0.5);
    engine.releaseVoice(1);
  });
});

describe('tap echo follows the timbre', () => {
  it.each(['pure', 'light', 'heavy'] as const)(
    '%s: a short, still tap repeats %s times',
    async (timbre) => {
      const engine = makeEngine(timbre);
      await engine.createVoice(1, 0.5, 0.5);
      const pulses = engine.releaseVoice(1);
      expect(pulses).toHaveLength(ECHO.REPEATS.length);
    }
  );

  it('perc: no echo, a hit is already a rhythm', async () => {
    const engine = makeEngine('perc');
    await engine.createVoice(1, 0.5, 0.5);
    const before = counts.bufferSource ?? 0;
    expect(engine.releaseVoice(1)).toBeNull();
    expect(counts.bufferSource ?? 0).toBe(before);
  });

  it('a held touch leaves no echo, and the echo can be turned off', async () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const engine = makeEngine('light');

    await engine.createVoice(1, 0.5, 0.5);
    now += ECHO.TAP_MS + 100;
    expect(engine.releaseVoice(1)).toBeNull();

    engine.setEchoTime(0);
    await engine.createVoice(2, 0.5, 0.5);
    expect(engine.releaseVoice(2)).toBeNull();
  });
});

describe('note lock keeps the timbre', () => {
  const lockedFrequency = async (timbre: Timbre) => {
    const engine = makeEngine(timbre);
    const freqs: number[] = [];
    const ctx = (engine as unknown as { audioContext: FakeAudioContext }).audioContext;
    const make = ctx.createOscillator;
    ctx.createOscillator = () => {
      const node = make() as ReturnType<typeof make> & { frequency: { setValueAtTime: (v: number) => void } };
      const set = node.frequency.setValueAtTime;
      node.frequency.setValueAtTime = (v: number) => { freqs.push(v); set(v); };
      return node;
    };
    const voice = await engine.createVoice(1, 0.5, 0.5);
    freqs.length = 0;
    engine.toggleNoteLock();
    return { locked: freqs[0], note: voice!.currentFrequency };
  };

  it.each([['pure', 1], ['light', 0.5], ['heavy', 0.25]] as const)('%s locks at the note x %s', async (timbre, ratio) => {
    const { locked, note } = await lockedFrequency(timbre);
    expect(locked).toBeCloseTo(note * ratio);
    expect(counts.setPeriodicWave ?? 0).toBe(timbre === 'pure' ? 0 : 2); // voice + lock use the wave
  });
});

describe('Livre: the pan mapping owns the pan', () => {
  const panAfterMove = async (mappings: { x: string; y: string }) => {
    const engine = makeEngine('light');
    engine.setMappings(mappings as never);
    const voice = await engine.createVoice(1, 0.5, 0.5);
    const calls: number[] = [];
    const pan = voice!.panner!.pan as unknown as { setTargetAtTime: (v: number) => void };
    pan.setTargetAtTime = (v: number) => { calls.push(v); };
    engine.updateVoice(1, 0.9, 0.2);
    return calls;
  };

  it('with no pan mapping the pan follows X', async () => {
    const calls = await panAfterMove({ x: 'frequency', y: 'filter' });
    expect(calls.at(-1)).toBeCloseTo(0.8);
  });

  it('with pan mapped on Y it follows Y, not X', async () => {
    const calls = await panAfterMove({ x: 'frequency', y: 'pan' });
    expect(calls.at(-1)).toBeCloseTo((1 - 0.2 - 0.5) * 2);
  });
});

describe('zones: one timbre per vertical rectangle', () => {
  const zoned = (...timbres: Timbre[]) => {
    const engine = makeEngine(timbres[0]);
    engine.setZones(timbres);
    return engine;
  };
  const panOf = (voice: { panner?: unknown }) => (voice.panner as { pan: { last: number } }).pan.last;

  it('a touch gets the timbre of the zone it starts in', async () => {
    const engine = zoned('light', 'heavy', 'perc');
    const left = await engine.createVoice(1, 0.1, 0.5);
    const middle = await engine.createVoice(2, 0.5, 0.5);
    const right = await engine.createVoice(3, 0.9, 0.5);
    expect([left!.timbre, middle!.timbre, right!.timbre]).toEqual(['light', 'heavy', 'perc']);
  });

  it.each([
    [['pure', 'light'], [0.2, 0.8], [-1, 1]],
    [['pure', 'light', 'heavy'], [0.1, 0.5, 0.9], [-1, 0, 1]],
    [['pure', 'light', 'heavy', 'perc'], [0.1, 0.4, 0.6, 0.9], [-1, -0.5, 0.5, 1]],
  ] as const)('%j locks the pans %j to %j', async (timbres, xs, pans) => {
    const engine = zoned(...(timbres as unknown as Timbre[]));
    for (let i = 0; i < xs.length; i++) {
      const voice = await engine.createVoice(i + 1, xs[i], 0.5);
      expect(voice!.zonePan).toBe(pans[i]);
      expect(panOf(voice!)).toBe(pans[i]);
    }
  });

  it('dragging into another zone keeps the timbre and the pan of the zone it started in', async () => {
    const engine = zoned('light', 'heavy');
    const voice = await engine.createVoice(1, 0.2, 0.5);
    engine.updateVoice(1, 0.9, 0.3);
    expect(voice!.timbre).toBe('light');
    expect(voice!.zonePan).toBe(-1);
    expect(panOf(voice!)).toBe(-1);
  });

  it('with one timbre there is no zone pan, and the pad behaves as before', async () => {
    const engine = zoned('light');
    const voice = await engine.createVoice(1, 0.9, 0.5);
    expect(voice!.zonePan).toBeUndefined();
    expect(engine.getZones()).toEqual(['light']);
  });

  it('in zones the pitch is on Y: higher on the pad is a higher note, X does not change it', async () => {
    const engine = zoned('pure', 'light');
    const low = await engine.createVoice(1, 0.1, 0.9);
    const high = await engine.createVoice(2, 0.1, 0.1);
    expect(high!.currentFrequency).toBeGreaterThan(low!.currentFrequency);
    const before = low!.currentFrequency;
    engine.updateVoice(1, 0.4, 0.9);
    expect(low!.currentFrequency).toBeCloseTo(before);
  });

  it('keeps at most 4 different timbres, in order', () => {
    const engine = makeEngine('pure');
    engine.setZones(['pure', 'pure', 'light', 'heavy', 'perc', 'current']);
    expect(engine.getZones()).toEqual(['pure', 'light', 'heavy', 'perc']);
  });
});
