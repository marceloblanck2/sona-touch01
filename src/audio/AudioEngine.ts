// SØNA Touch 01 - Core Audio Engine
// 432 Hz base, vocal synthesis with formants, per-voice control
// ResolvedState integration: single source of truth per touch.

import {
  PHI,
  BASE_FREQUENCY,
  MAX_VOICES,
  RHYTHM,
  PHI_HARMONICS,
  FLOW,
  LOCK,
  ECHO,
  ZONES
} from '../utils/constants';
import { SynestheticParams, audioToColor, frequencyToPitchHue, paletteHue, tonicHue, HSLColor } from '../utils/colorUtils';
import { VoiceManager, ManagedVoice } from './VoiceManager';
import { LoopManager } from './LoopManager';
import { SCALES } from './scales/SCALES';
import { buildScaleFrequencies, freqToNoteLabel, ScaleNote } from './scales/TUNING';
import { resolveStep, noteBands } from './scales/GRAVITY';
import { TonalField, MUSICAL_PRESETS } from './scales/MUSICAL_PRESETS';
import {
  ResolvedState,
  buildResolvedState,
  RESTING,
} from './scales/RESOLVED_STATE';

// Re-export types for compatibility
export type Voice = ManagedVoice;
export type { ResolvedState };

export interface AudioMappings {
  x: 'none' | 'frequency' | 'filter' | 'harmonics' | 'amplitude' | 'pan';
  y: 'none' | 'frequency' | 'filter' | 'harmonics' | 'amplitude' | 'pan';
}

export type TonalAxis = 'x' | 'y';
export type ExpressionMode = 'pan' | 'intensity' | 'delay';

export interface NoteMarker {
  position: number;
  role: string;
  weight: number;
  hue?: number;
  isTonic?: boolean;
  midi?: number;
  /** With scale zones: which zone this note belongs to, and how many zones there are. */
  zone?: number;
  zones?: number;
}
// 'pure' is a single sine with nothing else in the path: a reference to tell
// apart problems of the timbre from problems of the audio output.
// Low-cost timbres for weak devices, about 5 nodes per voice against about 30 of 'current':
//  'light' and 'heavy': ONE oscillator with a harmonic recipe (PeriodicWave) and ONE low-pass
//  filter that opens with gesture speed.
//  'perc': a short struck sound (noise burst + a tuned body), one hit per touch.
// 'current' stays in the engine but is not offered in the interface for now.
export type Timbre = 'pure' | 'current' | 'light' | 'heavy' | 'perc';

export interface EchoPulse {
  delay: number;
  level: number;
  length: number;
}

// One scheduled repeat of a tapped note.
interface Echo {
  oscillators: AudioScheduledSourceNode[];
  output: GainNode;
}

// Formant frequencies for vowel sounds (Hz)
const VOWEL_FORMANTS = {
  O: { f: [380, 750, 2400], q: [6, 5, 4], gain: [1, 0.35, 0.15] },
  U: { f: [320, 680, 2300], q: [7, 5, 4], gain: [1, 0.3, 0.12] },
  A: { f: [650, 1100, 2450], q: [5, 4, 3.5], gain: [1, 0.45, 0.2] },
  E: { f: [480, 1600, 2400], q: [5, 4, 3], gain: [1, 0.5, 0.22] },
  I: { f: [350, 1900, 2600], q: [5.5, 4, 3], gain: [1, 0.55, 0.25] },
};

const FORMANT_GAIN_BASE_DB = 2;
const FORMANT_GAIN_RANGE_DB = 4;
const VOICE_PEAK_GAIN = 0.22;
// Tonal voices follow the touch intensity; this lifts the floor so Tonal sits near the Free level.
const TONAL_GAIN_FLOOR = 0.7;
const TONAL_GAIN_SLOPE = 0.5;
const TONAL_GAIN_MAX = 1.1;
const tonalGainScale = (intensity: number) =>
  Math.min(TONAL_GAIN_MAX, TONAL_GAIN_FLOOR + TONAL_GAIN_SLOPE * intensity);
const PURE_LEVEL = 0.6; // below the RMS match: by ear it covered the hit
// Tone timbres ('light', 'heavy'): one PeriodicWave oscillator + one low-pass.
// The oscillator runs BELOW the note (octave), so the harmonics of the wave map to the note
// like this ('light', octave 0.5): harmonic 2 of the wave is the note, 6 is its 3rd, 10 its 5th.
interface ToneSpec {
  harmonics: number[]; // amplitude of harmonic 1, 2, 3... of the oscillator
  octave: number; // oscillator frequency = note x octave
  level: number; // sits near the level of the other timbres
  // low-pass cutoff = note x ratio, from still (MIN) to fast (MAX); low Q = no resonant peak
  cutoff: { MIN_RATIO: number; MAX_RATIO: number; Q: number };
  // precise attack (s), how long that attack rules the gain (ms), slower release (s)
  timing: { ATTACK: number; ATTACK_WINDOW_MS: number; RELEASE: number };
}

const TONE_SPECS: Partial<Record<Timbre, ToneSpec>> = {
  // Wood (clarinet-like): ODD harmonics of the note only, with a body one octave below.
  // Kept low and flat so it never turns metallic.
  light: {
    harmonics: [0.5, 1, 0, 0, 0, 0.22, 0, 0, 0, 0.05],
    octave: 0.5,
    level: 0.85,
    cutoff: { MIN_RATIO: 1.4, MAX_RATIO: 3.2, Q: 0.5 },
    timing: { ATTACK: 0.004, ATTACK_WINDOW_MS: 80, RELEASE: 0.3 },
  },
  // Bass: the pitch is the note one octave DOWN and the body two octaves down. Real low
  // energy for good speakers, plus strong harmonics 2 and 4 of the wave (the pitch and its
  // octave) so small speakers, which cannot play below ~150 Hz, still suggest the bass.
  heavy: {
    harmonics: [0.6, 1, 0, 0.5, 0, 0.28, 0, 0.14],
    octave: 0.25,
    level: 1.0,
    cutoff: { MIN_RATIO: 1.5, MAX_RATIO: 3.0, Q: 0.7 },
    timing: { ATTACK: 0.006, ATTACK_WINDOW_MS: 80, RELEASE: 0.25 },
  },
};

// 'perc': one hit per touch. Noise through a band-pass (a short train of bursts, like a
// clap, then a tail) plus a tuned body with a quick pitch drop (like a snare).
const PERC = {
  BODY_MIN: 110,
  BODY_MAX: 420,
  NOISE_MIN: 1200,
  NOISE_MAX: 4500,
  NOISE_LEVEL: 1.6,
  BODY_LEVEL: 1.25,
  LENGTH: 0.45, // seconds before the sources are stopped
  RELEASE: 0.6, // seconds the voice fades after lifting the finger (the hit rings out)
  BURSTS: [
    { at: 0, level: 1, tc: 0.003 },
    { at: 0.009, level: 0.9, tc: 0.003 },
    { at: 0.018, level: 0.8, tc: 0.045 },
  ],
} as const;

const easeIntensity = (t: number): number => {
  return t < 0.5
    ? 2 * t * t
    : 1 - Math.pow(-2 * t + 2, 2) / 2;
};

/**
 * Everything that decides how a touch sounds, as it was at one moment.
 * A recorded track keeps one, so it goes on sounding the same while the player changes the pad.
 */
export interface SoundContext {
  synestheticParams: SynestheticParams;
  mappings: AudioMappings;
  tonalAxis: TonalAxis;
  expressionMode: ExpressionMode;
  timbre: Timbre;
  zones: Timbre[];
  tonalField: TonalField | null;
  scaleNotes: ScaleNote[];
  scaleSets: { field: TonalField; notes: ScaleNote[] }[];
  echoTime: number;
  bus?: number; // loop line whose volume this touch goes through
}

export class AudioEngine {
  private audioContext: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private analyser: AnalyserNode | null = null;

  // One shared reverb on the master bus (never one per voice): its size follows the trail length.
  // Built only from delays, gains and filters (the same node types the echo uses), because the
  // ConvolverNode can stay silent on iOS Safari. Four feedback combs per side plus two allpass stages.
  private pitchUpdateAt = new Map<number, number>();

  /** Glide time that follows the gap between position updates (never shorter than the base glide). */
  static adaptiveGlide(baseGlide: number, gapSeconds: number): number {
    return Math.min(0.09, Math.max(baseGlide, gapSeconds * 0.7));
  }

  private reverbSend: GainNode | null = null;
  private reverbOut: GainNode | null = null;
  private reverbEnabled = true;
  private reverbOffTimer: ReturnType<typeof setTimeout> | null = null;
  private reverbCombFeedback: GainNode[] = [];
  private reverbCombInput: GainNode[] = [];
  private reverbCombDelays: number[] = [];
  private reverbSizeSeconds = 1.5;
  private reverbDamps: BiquadFilterNode[] = [];
  private reverbTrailSeconds = 0;
  private reverbHolding = false;
  private reverbTailTimer: ReturnType<typeof setTimeout> | null = null;
  private static readonly REVERB_DAMP_HZ = 3500;
  // Only trails longer than HOLD_FROM are held (up to there the natural decay already sounds right).
  // The longer the trail, the less the held tail loses, then it fades out in FADE seconds.
  private static readonly REVERB_HOLD_FROM = 4;
  private static readonly REVERB_HOLD_DAMP_HZ = 9000;
  private static readonly REVERB_HOLD_DROP_DB = 24; // lost by the longest held tail before its fade
  private static readonly REVERB_FADE = 2;
  private static readonly REVERB_END_EARLY = 0.5; // the ear hears the tail a bit past its end
  private static readonly REVERB_WET = 1.3;
  private static readonly REVERB_MIN_SIZE = 0.5;
  private static readonly REVERB_MAX_SIZE = 4;
  private static readonly REVERB_STEP = 0.25;
  // Delay times (s) of the combs; the right side is a little longer so the two sides differ
  private static readonly REVERB_COMBS_L = [0.0297, 0.0371, 0.0411, 0.0437];
  private static readonly REVERB_COMBS_R = [0.0313, 0.0389, 0.0429, 0.0457];

  /** Trail length in seconds -> reverb size. A short trail gives a short room, a long trail a long one. */
  static reverbSizeForTrail(trailSeconds: number): number {
    const raw = 0.3 + trailSeconds * 0.55;
    const clamped = Math.min(AudioEngine.REVERB_MAX_SIZE, Math.max(AudioEngine.REVERB_MIN_SIZE, raw));
    return Math.round(clamped / AudioEngine.REVERB_STEP) * AudioEngine.REVERB_STEP;
  }

  /** Feedback that makes a comb of `delay` seconds fall by 60 dB in `size` seconds. */
  static reverbFeedbackFor(delay: number, size: number): number {
    return Math.pow(10, (-3 * delay) / Math.max(size, 0.1));
  }

  /**
   * How much goes into a comb. (1 - g) would keep every size equally loud at its peak, which makes
   * a long tail too quiet to notice; the softer exponent lets long reverbs be heard.
   */
  static reverbInputFor(feedback: number): number {
    return Math.pow(1 - feedback, 0.75);
  }

  /**
   * Reverb on or off. Off cuts the tail at once (a short fade on the output) and then unplugs the
   * whole reverb, so a slow machine does not keep computing it. Trail Off in the panel calls this.
   */
  setReverbEnabled(on: boolean): void {
    this.reverbEnabled = on;
    const ctx = this.audioContext;
    if (!on) this.dropReverbHold();
    if (!ctx || !this.reverbSend || !this.reverbOut || !this.masterGain || !this.masterLimiter) return;
    if (this.reverbOffTimer) {
      clearTimeout(this.reverbOffTimer);
      this.reverbOffTimer = null;
    }
    const out = this.reverbOut;
    if (on) {
      try {
        out.connect(this.masterLimiter);
        this.masterGain.connect(this.reverbSend);
      } catch { /* already connected */ }
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(1, ctx.currentTime, 0.02);
    } else {
      try {
        this.masterGain.disconnect(this.reverbSend);
      } catch { /* not connected */ }
      out.gain.cancelScheduledValues(ctx.currentTime);
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      this.reverbOffTimer = setTimeout(() => {
        try {
          out.disconnect();
        } catch { /* already disconnected */ }
      }, 150);
    }
  }

  isReverbEnabled(): boolean {
    return this.reverbEnabled;
  }

  setReverbSize(seconds: number): void {
    this.reverbSizeSeconds = seconds;
    const ctx = this.audioContext;
    if (!ctx || this.reverbCombFeedback.length === 0 || this.reverbHolding) return;
    // Only a gain changes: no new buffer, no click. It glides to the new value.
    this.reverbCombFeedback.forEach((fb, i) => {
      const g = AudioEngine.reverbFeedbackFor(this.reverbCombDelays[i], seconds);
      fb.gain.setTargetAtTime(g, ctx.currentTime, 0.12);
      // A comb boosts a note that lands on its peak by 1/(1-g): scale the input so the peak stays at 1
      this.reverbCombInput[i].gain.setTargetAtTime(AudioEngine.reverbInputFor(g), ctx.currentTime, 0.12);
    });
  }

  /** The trail length the player set: how long the tail lasts after the last finger is lifted. */
  setReverbTrail(seconds: number): void {
    this.reverbTrailSeconds = seconds;
  }

  private clearReverbTimer(): void {
    if (this.reverbTailTimer) clearTimeout(this.reverbTailTimer);
    this.reverbTailTimer = null;
  }

  private dropReverbHold(): void {
    this.clearReverbTimer();
    if (!this.reverbHolding) return;
    this.reverbHolding = false;
    this.restoreReverbDamping();
    this.setReverbSize(this.reverbSizeSeconds);
  }

  private restoreReverbDamping(): void {
    const now = this.audioContext!.currentTime;
    this.reverbDamps.forEach((d) => d.frequency.setTargetAtTime(AudioEngine.REVERB_DAMP_HZ, now, 0.02));
  }

  private setReverbOut(value: number): void {
    const out = this.reverbOut!.gain;
    const now = this.audioContext!.currentTime;
    const current = out.value;
    out.cancelScheduledValues(now);
    out.setValueAtTime(current, now);
    out.setTargetAtTime(value, now, 0.02);
  }

  /**
   * Nothing is sounding any more: keep the tail up for the length of the trail, fading only in
   * the last seconds, instead of letting it die away from the start.
   */
  private holdReverbTail(): void {
    const ctx = this.audioContext;
    const trail = this.reverbTrailSeconds;
    const fade = AudioEngine.REVERB_FADE;
    if (!ctx || !this.reverbOut || !this.reverbEnabled || trail <= AudioEngine.REVERB_HOLD_FROM) return;
    if (this.activePointers.size > 0 || this.locks.some(Boolean)) return;

    this.clearReverbTimer();
    this.reverbHolding = true;
    const now = ctx.currentTime;
    const end = trail - AudioEngine.REVERB_END_EARLY;
    // The hold comes in gradually: just above HOLD_FROM it is almost the natural tail, and only the
    // longest trails get the whole of it, so one step of the control never jumps in loudness.
    const amount = Math.min(1, (trail - AudioEngine.REVERB_HOLD_FROM) / 4);
    const natural = AudioEngine.reverbSizeForTrail(trail);
    const held = ((end - fade) * 60) / AudioEngine.REVERB_HOLD_DROP_DB;
    const size = natural * Math.pow(held / natural, amount);
    const damp = AudioEngine.REVERB_DAMP_HZ * Math.pow(AudioEngine.REVERB_HOLD_DAMP_HZ / AudioEngine.REVERB_DAMP_HZ, amount);
    this.reverbCombFeedback.forEach((fb, i) => {
      fb.gain.setTargetAtTime(AudioEngine.reverbFeedbackFor(this.reverbCombDelays[i], size), now, 0.02);
    });
    this.reverbDamps.forEach((d) => d.frequency.setTargetAtTime(damp, now, 0.02));

    const out = this.reverbOut.gain;
    out.cancelScheduledValues(now);
    out.setValueAtTime(1, now);
    out.setValueAtTime(1, now + end - fade);
    out.linearRampToValueAtTime(0, now + end);
    this.reverbTailTimer = setTimeout(() => this.endReverbTail(), end * 1000);
  }

  /** Silences the tail and empties the combs, ready for the next note. */
  private endReverbTail(): void {
    const ctx = this.audioContext;
    this.clearReverbTimer();
    if (!ctx || !this.reverbOut || !this.reverbEnabled) return;
    this.reverbHolding = false;
    this.setReverbOut(0);
    this.reverbCombFeedback.forEach((fb) => fb.gain.setTargetAtTime(0, ctx.currentTime, 0.01));
    this.restoreReverbDamping();
    this.reverbTailTimer = setTimeout(() => {
      this.reverbTailTimer = null;
      this.setReverbSize(this.reverbSizeSeconds);
      this.setReverbOut(1);
    }, 150);
  }

  /** A new note: the old tail steps back quickly, then the room is normal again. */
  private yieldReverbTail(): void {
    const ctx = this.audioContext;
    if (!ctx || !this.reverbOut || !this.reverbEnabled) return;
    const emptying = !this.reverbHolding && this.reverbTailTimer !== null;
    if (!this.reverbHolding && !emptying) return;
    this.clearReverbTimer();
    this.reverbHolding = false;
    this.setReverbOut(1);
    this.restoreReverbDamping();
    this.reverbCombFeedback.forEach((fb, i) => {
      fb.gain.setTargetAtTime(AudioEngine.reverbFeedbackFor(this.reverbCombDelays[i], 0.8), ctx.currentTime, 0.02);
    });
    this.reverbTailTimer = setTimeout(() => {
      this.reverbTailTimer = null;
      this.setReverbSize(this.reverbSizeSeconds);
    }, 300);
  }

  private buildReverb(): void {
    const ctx = this.audioContext!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(this.reverbEnabled ? 1 : 0, ctx.currentTime);
    this.reverbOut = out;

    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.setValueAtTime(AudioEngine.REVERB_WET, ctx.currentTime);
    if (this.reverbEnabled) {
      out.connect(this.masterLimiter!);
      this.masterGain!.connect(this.reverbSend);
    }

    this.reverbCombFeedback = [];
    this.reverbCombInput = [];
    this.reverbCombDelays = [];
    this.reverbDamps = [];
    this.reverbHolding = false;

    const buildSide = (delays: number[], pan: number, allpassHz: [number, number]) => {
      const sideSum = ctx.createGain();
      sideSum.gain.setValueAtTime(1, ctx.currentTime);
      delays.forEach((d) => {
        const delay = ctx.createDelay(0.2);
        delay.delayTime.setValueAtTime(d, ctx.currentTime);
        delay.channelCount = 1;                       // each comb listens to the mono sum
        delay.channelCountMode = 'explicit';
        const damp = ctx.createBiquadFilter();        // highs die first, like a real room
        damp.type = 'lowpass';
        damp.frequency.setValueAtTime(AudioEngine.REVERB_DAMP_HZ, ctx.currentTime);
        this.reverbDamps.push(damp);
        // Q of a lowpass is in dB: 0 dB still has a +1.2 dB peak, which pushes the loop gain above 1.
        // -6 dB is over-damped: no peak at all, so the loop can only fade.
        damp.Q.setValueAtTime(-6, ctx.currentTime);
        const g0 = AudioEngine.reverbFeedbackFor(d, this.reverbSizeSeconds);
        const fb = ctx.createGain();
        fb.gain.setValueAtTime(g0, ctx.currentTime);
        const cin = ctx.createGain();
        cin.gain.setValueAtTime(AudioEngine.reverbInputFor(g0), ctx.currentTime);
        this.reverbSend!.connect(cin);
        cin.connect(delay);
        delay.connect(damp);
        damp.connect(fb);
        fb.connect(delay);                            // the loop
        delay.connect(sideSum);
        this.reverbCombFeedback.push(fb);
        this.reverbCombInput.push(cin);
        this.reverbCombDelays.push(d);
      });
      // Two allpass stages smear the comb pattern so it does not ring
      const ap1 = ctx.createBiquadFilter();
      ap1.type = 'allpass';
      ap1.frequency.setValueAtTime(allpassHz[0], ctx.currentTime);
      const ap2 = ctx.createBiquadFilter();
      ap2.type = 'allpass';
      ap2.frequency.setValueAtTime(allpassHz[1], ctx.currentTime);
      sideSum.connect(ap1);
      ap1.connect(ap2);
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(pan, ctx.currentTime);
      ap2.connect(panner);
      panner.connect(out);
    };

    buildSide(AudioEngine.REVERB_COMBS_L, -1, [560, 1900]);
    buildSide(AudioEngine.REVERB_COMBS_R, 1, [610, 2100]);
  }
  private synestheticParams: SynestheticParams = {
    frequency: BASE_FREQUENCY,
    harmonicDensity: 0.5,
    filterBrightness: 0.5,
    warmth: 0.5,
  };
  private mappings: AudioMappings = { x: 'frequency', y: 'filter' };
  private tonalAxis: TonalAxis = 'y';
  private expressionMode: ExpressionMode = 'pan';
  private isInitialized = false;
  private activePointers: Set<number> = new Set();
  private locks: ({ oscillators: OscillatorNode[]; gain: GainNode; key: string } | null)[] =
    Array(LOCK.SLOTS).fill(null);
  private lastPlayedFrequency: number | null = null;
  private masterVolume = 0.5;
  private timbre: Timbre = 'current';
  // Zones: the pad is split in vertical rectangles, one timbre each (1 to 4), left to right.
  private zones: Timbre[] = ['current'];
  // Timbre and locked pan of the voice being created (read by the voice builders)
  private spawn: { timbre: Timbre; zonePan?: number } = { timbre: 'current' };

  // Tonal field
  private tonalField: TonalField | null = null;
  // Free mode: the colour the player picked is the centre of the palette
  private paletteCenter = 38;

  setPaletteCenter(hue: number): void {
    this.paletteCenter = hue;
  }

  private scaleNotes: ScaleNote[] = [];
  // Scale zones: the pad is split in vertical rectangles, one scale each, all on the same tonic.
  // The attack decides the scale of a touch; dragging into another zone does not change it.
  private scaleSets: { field: TonalField; notes: ScaleNote[] }[] = [];
  private touchScaleZone: Map<number, number> = new Map();

  // Touches that carry their own sound (loop playback). Every other touch follows the pad.
  private pinned: Map<number, SoundContext> = new Map();

  // ResolvedState — single source of truth per touch
  private resolvedStates: Map<number, ResolvedState> = new Map();
  private lastMoveTimestamps: Map<number, number> = new Map();

  // Noise bed shared by every voice of the same AudioContext.
  // Filling 2 s of samples on every touch blocked the main thread on weak devices.
  private delayFed = new WeakSet<AudioNode>();
  private tapStarts: Map<number, { x: number; y: number; time: number; audioTime: number }> = new Map();
  private echoTime: number = ECHO.TIME_DEFAULT;
  private ringing: Set<Echo> = new Set(); // repeats scheduled or sounding
  private toneWaves: Map<Timbre, PeriodicWave> = new Map();
  private toneWaveContext: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private noiseBufferContext: AudioContext | null = null;

  /**
   * The one place where the output chain is built: master -> limiter -> analyser -> speakers, with the
   * reverb send beside it. Both initialize() and forceRecreateContext() use it, so no path can end up
   * without the reverb (forceRecreateContext once built its own chain and left it out).
   */
  private buildMasterChain(): void {
    const ctx = this.audioContext!;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.masterVolume, ctx.currentTime);

    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.setValueAtTime(-6, ctx.currentTime);
    this.masterLimiter.knee.setValueAtTime(6, ctx.currentTime);
    this.masterLimiter.ratio.setValueAtTime(20, ctx.currentTime);
    this.masterLimiter.attack.setValueAtTime(0.003, ctx.currentTime);
    this.masterLimiter.release.setValueAtTime(0.1, ctx.currentTime);

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.analyser.smoothingTimeConstant = 0.8;

    this.masterGain.connect(this.masterLimiter);
    this.buildReverb();
    this.masterLimiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);
  }

  initialize(): void {
    if (this.isInitialized) {
      if (
        this.audioContext &&
        (this.audioContext.state === 'suspended' ||
          this.audioContext.state === 'interrupted')
      ) {
        this.audioContext.resume().catch((e) =>
          console.warn('[AudioEngine] resume on re-init failed:', String(e))
        );
      }
      return;
    }

    const AudioContextClass =
      window.AudioContext || (window as any).webkitAudioContext;

    if (!AudioContextClass) {
      console.error('[AudioEngine] Web Audio API not supported');
      return;
    }

    this.audioContext = new AudioContextClass();

    try {
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(this.audioContext.destination);
      osc.start();
      osc.stop(this.audioContext.currentTime + 0.01);
      console.log('[AudioEngine] silent unlock fired');
    } catch (e) {
      console.warn('[AudioEngine] silent unlock failed:', String(e));
    }

    VoiceManager.setAudioContext(this.audioContext);

    this.buildMasterChain();

    if (
      this.audioContext.state === 'suspended' ||
      this.audioContext.state === 'interrupted'
    ) {
      this.audioContext.resume().catch((e) =>
        console.warn('[AudioEngine] resume rejected:', String(e))
      );
    }

    this.isInitialized = true;
  }

  /** Seconds between echo repeats; 0 turns the echo off. */
  setEchoTime(seconds: number): void {
    this.echoTime = seconds > 0 ? Math.max(ECHO.TIME_MIN, Math.min(ECHO.TIME_MAX, seconds)) : 0;
  }

  // Each repeat is the tapped voice played again, with its own waves, levels and
  // filters, so it has whatever timbre the voice has.
  // Repeats are counted from the start of the tap, so the gap before the first
  // one is the same as between the others.
  private ringEcho(voice: Voice, touchedAt: number): EchoPulse[] | null {
    if (!this.echoTime) return null;
    const context = this.audioContext!;
    // a hit is already a rhythm of its own: no echo for it, so taps stay clean
    if (this.timbreOf(voice) === 'perc') return null;

    // as loud as the tap itself was
    const loudness = voice.masterGain.gain.value;

    return ECHO.REPEATS.map(({ level, length }, i) => {
      const start = Math.max(context.currentTime, touchedAt + this.echoTime * (i + 1));
      const delay = start - context.currentTime; // for the ring on screen

      const output = context.createGain();
      output.gain.setValueAtTime(0, context.currentTime);
      output.gain.setTargetAtTime(loudness * level, start, 0.012);
      output.gain.setTargetAtTime(0, start + length, length / 4);

      if (voice.panner) {
        const panner = context.createStereoPanner();
        panner.pan.setValueAtTime(voice.panner.pan.value, context.currentTime);
        output.connect(panner);
        panner.connect(this.masterGain!);
      } else {
        output.connect(this.masterGain!);
      }

      const input = this.copyTone(voice, output);
      // the noise source, when a voice has one, is last and is left out
      const waves = voice.oscillators.filter((osc) => !('buffer' in osc && osc.buffer));
      const echo: Echo = { oscillators: [], output };
      echo.oscillators = waves.map((wave, n) => {
        const osc = context.createOscillator();
        const mix = context.createGain();
        // the tone timbres use a custom wave, which `type` cannot copy
        if (wave.type === 'custom') osc.setPeriodicWave(this.getToneWave(this.timbreOf(voice)));
        else osc.type = wave.type;
        osc.frequency.setValueAtTime(wave.frequency.value, context.currentTime);
        mix.gain.value = voice.gains[n].gain.value;
        osc.connect(mix);
        mix.connect(input);
        osc.start(start);
        osc.stop(start + length * 3);
        return osc;
      });
      echo.oscillators[0].onended = () => {
        output.disconnect();
        this.ringing.delete(echo);
      };
      this.ringing.add(echo);

      return { delay, level, length };
    });
  }

  // The voice's filtering rebuilt in front of `output`.
  private copyTone(voice: Voice, output: AudioNode): AudioNode {
    const context = this.audioContext!;
    const copy = (source: BiquadFilterNode) => {
      const filter = context.createBiquadFilter();
      filter.type = source.type;
      filter.frequency.value = source.frequency.value;
      filter.Q.value = source.Q.value;
      filter.gain.value = source.gain.value;
      return filter;
    };

    // the tone timbres have no formants, only their low-pass: keep it so the repeat is not brighter
    if (!voice.formantFilters || !voice.formantGains) {
      if (!this.tone(this.timbreOf(voice))) return output;
      const lowpass = copy(voice.filter);
      lowpass.connect(output);
      return lowpass;
    }

    const input = context.createGain();
    const lowpass = copy(voice.filter);
    lowpass.connect(output);

    const dry = context.createGain();
    dry.gain.value = 0.45;
    input.connect(dry);
    dry.connect(lowpass);

    const formantMix = context.createGain();
    formantMix.gain.value = 0.55;
    formantMix.connect(lowpass);
    voice.formantFilters.forEach((source, i) => {
      const formant = copy(source);
      const level = context.createGain();
      level.gain.value = voice.formantGains![i].gain.value;
      input.connect(formant);
      formant.connect(level);
      level.connect(formantMix);
    });

    return input;
  }

  private stopEchoes(): void {
    this.ringing.forEach(({ oscillators, output }) => {
      output.disconnect();
      oscillators.forEach((osc) => {
        try { osc.stop(); } catch (e) { /* already stopped */ }
      });
    });
    this.ringing.clear();
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  /** The audio clock, in seconds. */
  now(): number {
    return this.audioContext?.currentTime ?? 0;
  }

  /** A metronome tick at `time`: 2 = first of the bar, 1 = start of a group, 0 = the others. */
  playClick(time: number, accent: number): () => void {
    const context = this.audioContext;
    if (!context || !this.masterGain) return () => {};
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = [1100, 1350, 1600][accent] ?? 1100;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.setValueAtTime([0.2, 0.28, 0.35][accent] ?? 0.2, time);
    gain.gain.setTargetAtTime(0, time + 0.005, 0.012);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.08);
    return () => gain.disconnect();
  }

  /** The sound of the pad as it is now. */
  captureSound(): SoundContext {
    return {
      synestheticParams: { ...this.synestheticParams },
      mappings: { ...this.mappings },
      tonalAxis: this.tonalAxis,
      expressionMode: this.expressionMode,
      timbre: this.timbre,
      zones: [...this.zones],
      tonalField: this.tonalField,
      scaleNotes: this.scaleNotes,
      scaleSets: [...this.scaleSets],
      echoTime: this.echoTime,
    };
  }

  /** From now until its release, this touch sounds as in `sound`, whatever the pad is set to. */
  pinSound(touchId: number, sound: SoundContext): void {
    this.pinned.set(touchId, sound);
  }

  // Runs `run` with the sound of this touch in place, then puts the pad's sound back.
  private lineBuses: GainNode[] = [];
  private lineLevels: number[] = [];

  /** Volume of one loop line, 0 to 1; what is already sounding follows. */
  setLineLevel(line: number, level: number): void {
    this.lineLevels[line] = level;
    const bus = this.lineBuses[line];
    if (bus && this.audioContext) bus.gain.setTargetAtTime(level, this.audioContext.currentTime, 0.02);
  }

  private lineBus(line: number): GainNode | null {
    if (!this.audioContext || !this.masterGain) return this.masterGain;
    let bus = this.lineBuses[line];
    if (!bus || bus.context !== this.audioContext) {
      bus = this.audioContext.createGain();
      bus.gain.value = this.lineLevels[line] ?? 1;
      bus.connect(this.masterGain);
      this.lineBuses[line] = bus;
    }
    return bus;
  }

  private withSound<T>(touchId: number, run: () => T): T {
    const sound = this.pinned.get(touchId);
    if (!sound) return run();
    const live = this.captureSound();
    const master = this.masterGain;
    const bus = sound.bus === undefined ? master : this.lineBus(sound.bus);
    Object.assign(this, sound);
    this.masterGain = bus; // voices and echoes of a line go out through its volume
    try {
      return run();
    } finally {
      Object.assign(this, live);
      this.masterGain = master;
    }
  }

  // A change of sound silences the pad, but not the touches that carry their own sound.
  private stopLiveSound(): void {
    if (this.pinned.size === 0) {
      this.stopAllSound();
      return;
    }
    this.releaseNoteLock();
    this.lastPlayedFrequency = null;
    VoiceManager.getAllVoiceIds()
      .filter((id) => !this.pinned.has(id))
      .forEach((id) => {
        this.tapStarts.delete(id);
        this.activePointers.delete(id);
        LoopManager.clearLoop(id);
        VoiceManager.removeVoice(id);
      });
    this.clearLiveTouchState();
  }

  private clearLiveTouchState(): void {
    [this.resolvedStates, this.lastMoveTimestamps, this.touchScaleZone].forEach((map) => {
      [...map.keys()].filter((id) => !this.pinned.has(id)).forEach((id) => map.delete(id));
    });
  }

  setSynestheticParams(params: SynestheticParams): void {
    this.synestheticParams = params;
    VoiceManager.getAllVoiceIds().forEach(id => {
      const voice = VoiceManager.getVoice(id);
      if (voice && voice.isActive && !this.pinned.has(id)) {
        this.updateVoiceFromParams(voice);
      }
    });
  }

  setMappings(mappings: AudioMappings): void {
    this.mappings = mappings;
  }

  setTonalAxis(axis: TonalAxis): void {
    this.tonalAxis = axis;
  }

  getTonalAxis(): TonalAxis {
    return this.tonalAxis;
  }

  setExpressionMode(mode: ExpressionMode): void {
    this.expressionMode = mode;
  }

  getExpressionMode(): ExpressionMode {
    return this.expressionMode;
  }

  private getTonalAndExpressionValues(x: number, y: number): {
    tonalValue: number;
    expressionValue: number;
  } {
    // With zones X chooses the timbre: the notes go on Y, and X no longer shapes the sound
    if (this.isZoned()) {
      return { tonalValue: 1 - y, expressionValue: ZONES.EXPRESSION };
    }

    if (this.tonalAxis === 'x') {
      return {
        tonalValue: x,
        expressionValue: 1 - y,
      };
    }

    return {
      tonalValue: 1 - y,
      expressionValue: x,
    };
  }

  private notesFor(field: TonalField | null): ScaleNote[] {
    if (!field || field.scaleKey === 'chromatic') return [];
    const scaleDef = SCALES[field.scaleKey];
    if (!scaleDef) return [];
    const minFreq = BASE_FREQUENCY * 0.25;
    const maxFreq = BASE_FREQUENCY * 4.0;
    return buildScaleFrequencies(field.rootMidi, scaleDef, field.octaves, minFreq, maxFreq);
  }

  setTonalField(field: TonalField | null): void {
    this.tonalField = field;
    // one scale for the whole pad: the scale zones are off
    this.scaleSets = [];

    // Tonal field changed: previous resolved notes/colors are no longer valid.
    this.clearLiveTouchState();

    this.scaleNotes = this.notesFor(field);
  }

  /**
   * Two to four scales = that many zones, left to right, each with its own scale (same tonic).
   * Scale zones and timbre zones exclude each other: the pad then has a single timbre.
   * Fewer than two fields turns the scale zones off.
   */
  setScaleZones(fields: TonalField[]): void {
    const list = fields.slice(0, ZONES.MAX);
    if (list.length < 2) {
      this.scaleSets = [];
      [...this.touchScaleZone.keys()]
        .filter((id) => !this.pinned.has(id))
        .forEach((id) => this.touchScaleZone.delete(id));
      return;
    }
    this.stopLiveSound();
    this.zones = [this.zones[0] ?? this.timbre];
    this.timbre = this.zones[0];
    this.scaleSets = list.map((field) => ({ field, notes: this.notesFor(field) }));
    this.clearLiveTouchState();
    this.tonalField = this.scaleSets[0].field;
    this.scaleNotes = this.scaleSets[0].notes;
  }

  getScaleZones(): TonalField[] {
    return this.scaleSets.map((set) => set.field);
  }

  /** Makes the scale of this touch the current one (only matters with scale zones). */
  private activateScaleOf(touchId: number): void {
    if (this.scaleSets.length < 2) return;
    const set = this.scaleSets[this.touchScaleZone.get(touchId) ?? 0] ?? this.scaleSets[0];
    this.tonalField = set.field;
    this.scaleNotes = set.notes;
  }

  setTimbre(timbre: Timbre): void {
    this.setZones([timbre]);
  }

  /** One timbre = the whole pad. Two to four = that many zones, left to right, in this order. */
  setZones(timbres: Timbre[]): void {
    const unique = timbres.filter((t, i) => timbres.indexOf(t) === i).slice(0, ZONES.MAX);
    if (unique.length === 0) return;
    this.stopLiveSound();
    if (unique.length > 1) {
      // timbre zones take over: the first scale zone becomes the scale of the whole pad
      if (this.scaleSets.length > 1) {
        this.tonalField = this.scaleSets[0].field;
        this.scaleNotes = this.scaleSets[0].notes;
      }
      this.scaleSets = [];
      this.clearLiveTouchState();
    }
    this.zones = unique;
    this.timbre = unique[0];
  }

  getZones(): Timbre[] {
    return [...this.zones];
  }

  // timbre zones and scale zones both split the pad left to right
  private zoneCount(): number {
    return Math.max(this.zones.length, this.scaleSets.length);
  }

  private isZoned(): boolean {
    return this.zoneCount() > 1;
  }

  private zoneIndexAt(x: number): number {
    const n = this.zoneCount();
    return Math.max(0, Math.min(n - 1, Math.floor(x * n)));
  }

  /** The timbre of a voice: the one of its zone, or the engine's when it has none. */
  private timbreOf(voice?: { timbre?: Timbre } | null): Timbre {
    return voice?.timbre ?? this.timbre;
  }

  /** Free mode with zones: the pitch is on Y, since X chooses the zone. */
  private activeMappings(): AudioMappings {
    const tonalOn = this.scaleNotes.length > 0 && !!this.tonalField;
    if (this.isZoned() && !tonalOn) return { x: 'none', y: 'frequency' };
    return this.mappings;
  }

  getTonalPresets(): TonalField[] {
    return MUSICAL_PRESETS;
  }

  getCurrentTonalField(): TonalField | null {
    return this.tonalField;
  }

  getHueRange(): [number, number] {
    if (!this.tonalField) return [0, 270];
    return [this.tonalField.hueStart, this.tonalField.hueEnd];
  }

  private markersOf(notes: ScaleNote[], field: TonalField | null, zone?: number, zones?: number): NoteMarker[] {
    if (notes.length === 0) return [];
    // With zones the expression axis is fixed, so the bands drawn are the bands that sound
    const bands = noteBands(notes, this.isZoned() ? ZONES.EXPRESSION : 0.5);
    const root = field?.rootMidi;
    return notes.map((note, i) => ({
      position: (bands[i].start + bands[i].end) / 2,
      role: note.role,
      weight: note.weight,
      // the same colour the note has on the trail: the palette of the tonality
      hue: root === undefined ? undefined : paletteHue(note.midi, root, tonicHue(root)),
      // the tonic, and the tonic again in every octave above it
      isTonic: note.scaleDegree === 1,
      midi: note.midi,
      zone,
      zones,
    }));
  }

  /**
   * The band of the note a touch is on, in the space of the tonal axis (0 = lowest note, 1 = highest),
   * as it is at this moment (the bands move with the expression axis). Null if there is none.
   */
  getTouchBand(touchId: number): { start: number; end: number } | null {
    return this.withSound(touchId, () => this.touchBandNow(touchId));
  }

  private touchBandNow(touchId: number): { start: number; end: number } | null {
    const voice = VoiceManager.getVoice(touchId);
    const state = this.resolvedStates.get(touchId);
    if (!voice || !state) return null;
    this.activateScaleOf(touchId);
    if (this.scaleNotes.length === 0) return null;
    const { expressionValue } = this.getTonalAndExpressionValues(voice.x, voice.y);
    const bands = noteBands(this.scaleNotes, expressionValue);
    const index = this.scaleNotes.findIndex((note) => note.midi === state.midi);
    return index === -1 ? null : bands[index];
  }

  getNoteMarkers(): NoteMarker[] {
    if (this.scaleSets.length > 1) {
      const n = this.scaleSets.length;
      return this.scaleSets.flatMap((set, i) => this.markersOf(set.notes, set.field, i, n));
    }
    return this.markersOf(this.scaleNotes, this.tonalField);
  }

  // ============================================================================
  // RESOLVED STATE — single source of truth per touch
  // ============================================================================

  /**
   * Get current ResolvedState for a specific touch.
   */
  getResolvedState(touchId: number): ResolvedState | null {
    return this.resolvedStates.get(touchId) ?? null;
  }

  /**
   * Get a snapshot of all current ResolvedStates.
   */
  getAllResolvedStates(): Map<number, ResolvedState> {
    return new Map(this.resolvedStates);
  }

  /**
   * Compute and store ResolvedState for a touch.
   * Called from createVoice and updateVoice — keeps state in sync with audio.
   * Returns null if no tonal field is active (chromatic mode has no resolved note).
   */
  private updateResolvedState(
    touchId: number,
    x: number,
    y: number,
    velocity: number
  ): ResolvedState | null {
    this.activateScaleOf(touchId);
    if (this.scaleNotes.length === 0 || !this.tonalField) {
      // Chromatic mode — no resolved state for now
      this.resolvedStates.delete(touchId);
      return null;
    }

    // 1. Compute raw frequency from the tonal axis via note index.
    //    The tonal axis is configurable (default Y); the other axis carries expression.
    const { tonalValue, expressionValue } = this.getTonalAndExpressionValues(x, y);

    // 2. The note whose band holds this position (the expression axis shapes the bands)
    const resolved = resolveStep(tonalValue, this.scaleNotes, expressionValue);
    if (!resolved) {
      this.resolvedStates.delete(touchId);
      return null;
    }

    // 3. Compute resting duration
    // Velocity arrives from pad-space delta/time and can exceed 1. Normalize it
    // before sending it to ResolvedState and before using the resting threshold.
    const normalizedVelocity = Math.min(Math.max(velocity / 2.0, 0), 1);

    const now = performance.now();
    const lastMove = this.lastMoveTimestamps.get(touchId);
    const previousState = this.resolvedStates.get(touchId);
    const noteChanged = previousState ? previousState.midi !== resolved.midi : true;

    let restingDuration = 0;

    // Reset resting when:
    // - the touch is new;
    // - the gesture is moving;
    // - gravity resolves to a different note.
    // Without noteChanged here, glow/scale could keep accumulating after a note jump.
    if (lastMove === undefined || normalizedVelocity > RESTING.velocityThreshold || noteChanged) {
      this.lastMoveTimestamps.set(touchId, now);
      restingDuration = 0;
    } else {
      restingDuration = now - lastMove;
    }

    // 4. Compute scaleDegreeNormalized (position of resolved note within field)
    const noteIndex = this.scaleNotes.indexOf(resolved);
    const totalSpan = Math.max(this.scaleNotes.length - 1, 1);
    const scaleDegreeNormalized = noteIndex / totalSpan;

    // 5. Energy follows the expression axis (X when the tonal axis is Y)
    const yEnergy = expressionValue;

    // 6. Build ResolvedState
    const state = buildResolvedState({
      note: resolved,
      velocity: normalizedVelocity,
      yEnergy,
      restingDuration,
      scaleDegreeNormalized,
      hueStart: this.tonalField.hueStart,
      hueEnd: this.tonalField.hueEnd,
      rootMidi: this.tonalField.rootMidi,
    });

    this.resolvedStates.set(touchId, state);
    return state;
  }

  /**
   * Refresh dynamic ResolvedState values while touches are held still.
   * Pointer events do not fire when a finger stops moving, but restingDuration,
   * glow, scale and saturation still need to evolve. Called from the hook RAF.
   */
  refreshResolvedStates(): void {
    VoiceManager.getAllVoiceIds().forEach((id) => this.withSound(id, () => {
      if (this.scaleNotes.length === 0 || !this.tonalField) return;
      const voice = VoiceManager.getVoice(id);
      if (voice && voice.isActive) {
        // velocity 0 means: no new movement this frame, allow restingDuration to grow.
        this.updateResolvedState(id, voice.x, voice.y, 0);

        // No pointer events arrive while the finger is still: close the timbre here.
        if (voice.velocity > 0 && performance.now() - voice.lastUpdate > FLOW.REST_AFTER_MS) {
          voice.velocity = 0;
          this.applyFlowBehaviors(voice);
        }
      }
    }));
  }

  // ============================================================================

  private interpolateFormants(
    vowel1: typeof VOWEL_FORMANTS.A,
    vowel2: typeof VOWEL_FORMANTS.A,
    t: number
  ): typeof VOWEL_FORMANTS.A {
    return {
      f: vowel1.f.map((f, i) => f + (vowel2.f[i] - f) * t) as [number, number, number],
      q: vowel1.q.map((q, i) => q + (vowel2.q[i] - q) * t) as [number, number, number],
      gain: vowel1.gain.map((g, i) => g + (vowel2.gain[i] - g) * t) as [number, number, number],
    };
  }

  private getVowelFormants(intensity: number): typeof VOWEL_FORMANTS.A {
    const easedIntensity = easeIntensity(intensity);

    if (easedIntensity < 0.4) {
      const t = easedIntensity / 0.4;
      const dark = this.interpolateFormants(VOWEL_FORMANTS.U, VOWEL_FORMANTS.O, 0.4);
      return this.interpolateFormants(dark, VOWEL_FORMANTS.A, t * 0.7);
    } else if (easedIntensity < 0.75) {
      const t = (easedIntensity - 0.4) / 0.35;
      return this.interpolateFormants(VOWEL_FORMANTS.A, VOWEL_FORMANTS.E, t * 0.8);
    } else {
      const t = (easedIntensity - 0.75) / 0.25;
      return this.interpolateFormants(VOWEL_FORMANTS.E, VOWEL_FORMANTS.I, t * 0.6);
    }
  }

  async createVoice(touchId: number, x: number, y: number): Promise<Voice | null> {
    return this.withSound(touchId, () => this.createVoiceNow(touchId, x, y));
  }

  private createVoiceNow(touchId: number, x: number, y: number): Voice | null {
    this.yieldReverbTail();
    if (!this.audioContext || !this.masterGain) {
      console.error('[createVoice] missing context or masterGain');
      return null;
    }

    if (
      this.audioContext.state === 'suspended' ||
      this.audioContext.state === 'interrupted'
    ) {
      this.audioContext.resume().catch((e) =>
        console.warn('[createVoice] resume failed:', String(e))
      );
    }

    if (this.activePointers.has(touchId)) {
      this.tapStarts.delete(touchId); // a replaced voice is not a tap
      this.releaseVoiceNow(touchId); // keeps the pinned sound for the new voice
    }

    this.activePointers.add(touchId);
    this.tapStarts.set(touchId, {
      x, y,
      time: performance.now(),
      audioTime: this.audioContext.currentTime,
    });

    const zoneIndex = this.zoneIndexAt(x);
    const timbre = this.zones[Math.min(zoneIndex, this.zones.length - 1)];
    if (this.scaleSets.length > 1) {
      // the attack picks the scale; the touch keeps it while it is dragged around
      this.touchScaleZone.set(touchId, zoneIndex);
      this.activateScaleOf(touchId);
    }
    this.spawn = {
      timbre,
      zonePan: this.isZoned() ? ZONES.PANS[this.zoneCount()][zoneIndex] : undefined,
    };

    const created = this.startVoiceOf(timbre, touchId, x, y);
    // the zone's pan is in place from the first sample, not glided to
    if (created && created.zonePan !== undefined && created.panner) {
      created.panner.pan.setValueAtTime(created.zonePan, this.audioContext.currentTime);
    }
    return created;
  }

  private startVoiceOf(timbre: Timbre, touchId: number, x: number, y: number): Voice {
    if (timbre === 'pure') return this.startPureVoice(touchId, x, y);
    if (timbre === 'perc') return this.startPercVoice(touchId, x, y);
    const spec = this.tone(timbre);
    if (spec) return this.startToneVoice(touchId, x, y, spec, timbre);

    const oscillators: OscillatorNode[] = [];
    const gains: GainNode[] = [];
    const baseFreq = this.synestheticParams.frequency;

    const osc1 = this.audioContext.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = baseFreq;
    const gain1 = this.audioContext.createGain();
    gain1.gain.value = 0.45;
    osc1.connect(gain1);
    oscillators.push(osc1);
    gains.push(gain1);

    const osc2 = this.audioContext.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = baseFreq * 1.0017;
    const gain2 = this.audioContext.createGain();
    gain2.gain.value = 0.28;
    osc2.connect(gain2);
    oscillators.push(osc2);
    gains.push(gain2);

    const osc3 = this.audioContext.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.value = baseFreq * 0.5;
    const gain3 = this.audioContext.createGain();
    gain3.gain.value = 0.18;
    osc3.connect(gain3);
    oscillators.push(osc3);
    gains.push(gain3);

    const osc4 = this.audioContext.createOscillator();
    osc4.type = 'triangle';
    osc4.frequency.value = baseFreq * 0.9983;
    const gain4 = this.audioContext.createGain();
    gain4.gain.value = 0.12;
    osc4.connect(gain4);
    oscillators.push(osc4);
    gains.push(gain4);

    // Harmonics layer: opened by gesture speed (see applyFlowBehaviors)
    const osc5 = this.audioContext.createOscillator();
    osc5.type = 'sawtooth';
    osc5.frequency.value = baseFreq;
    const gain5 = this.audioContext.createGain();
    gain5.gain.value = FLOW.HARMONICS_MIN;
    osc5.connect(gain5);
    oscillators.push(osc5);
    gains.push(gain5);

    const noiseBuffer = this.getSharedNoiseBuffer();
    const noiseSource = this.audioContext.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const noiseFilter = this.audioContext.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1800;
    noiseFilter.Q.value = 0.7;

    const noiseGain = this.audioContext.createGain();
    noiseGain.gain.value = 0;

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);

    const formantFilters: BiquadFilterNode[] = [];
    const formantGains: GainNode[] = [];
    const initialFormants = this.getVowelFormants(0.25);

    for (let i = 0; i < 3; i++) {
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'peaking';
      filter.frequency.value = initialFormants.f[i];
      filter.Q.value = initialFormants.q[i];
      filter.gain.value = FORMANT_GAIN_BASE_DB + initialFormants.gain[i] * FORMANT_GAIN_RANGE_DB;
      formantFilters.push(filter);

      const fGain = this.audioContext.createGain();
      fGain.gain.value = initialFormants.gain[i] * 0.85;
      formantGains.push(fGain);
    }

    const vibratoLFO = this.audioContext.createOscillator();
    vibratoLFO.type = 'sine';
    vibratoLFO.frequency.value = 5.2;

    const vibratoGain = this.audioContext.createGain();
    vibratoGain.gain.value = 0;

    vibratoLFO.connect(vibratoGain);
    vibratoGain.connect(osc1.frequency);
    vibratoGain.connect(osc2.frequency);
    vibratoGain.connect(osc4.frequency);
    vibratoGain.connect(osc5.frequency);

    const tremoloLFO = this.audioContext.createOscillator();
    tremoloLFO.type = 'sine';
    tremoloLFO.frequency.value = 3.2;

    const tremoloGain = this.audioContext.createGain();
    tremoloGain.gain.value = 0;

    tremoloLFO.connect(tremoloGain);

    const filter = this.audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800 * this.synestheticParams.filterBrightness;
    filter.Q.value = 0.7 + this.synestheticParams.harmonicDensity * 1.5;

    const oscillatorMix = this.audioContext.createGain();
    oscillatorMix.gain.value = 1;
    gains.forEach(g => g.connect(oscillatorMix));

    const formantMix = this.audioContext.createGain();
    formantMix.gain.value = 0.55;

    formantFilters.forEach((ff, i) => {
      oscillatorMix.connect(ff);
      ff.connect(formantGains[i]);
      formantGains[i].connect(formantMix);
    });

    const dryGain = this.audioContext.createGain();
    dryGain.gain.value = 0.45;
    oscillatorMix.connect(dryGain);
    dryGain.connect(filter);
    formantMix.connect(filter);

    noiseGain.connect(filter);

    tremoloGain.connect(filter.frequency);

    const voiceGain = this.audioContext.createGain();
    voiceGain.gain.setValueAtTime(0, this.audioContext.currentTime);

    const panner =
      typeof this.audioContext.createStereoPanner === 'function'
        ? this.audioContext.createStereoPanner()
        : null;

    if (panner) {
      panner.pan.setValueAtTime((x - 0.5) * 2, this.audioContext.currentTime);
    }

    const delayNode = this.audioContext.createDelay(1.0);
    delayNode.delayTime.setValueAtTime(0.18, this.audioContext.currentTime);

    const delayGain = this.audioContext.createGain();
    delayGain.gain.setValueAtTime(0, this.audioContext.currentTime);

    filter.connect(voiceGain);

    if (panner) {
      voiceGain.connect(panner);
      delayGain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      voiceGain.connect(this.masterGain);
      delayGain.connect(this.masterGain);
    }

    // Delay line only receives signal when the delay expression is in use (same sound, fewer nodes running)
    if (this.expressionMode === 'delay') {
      voiceGain.connect(delayNode);
      this.delayFed.add(voiceGain);
    }
    delayNode.connect(delayGain);

    oscillators.forEach(osc => osc.start());
    // Random offset: voices share one buffer but must not play identical noise.
    noiseSource.start(0, Math.random() * (noiseBuffer.duration || 2));
    vibratoLFO.start();
    tremoloLFO.start();
    (window as any).__lastOscStart = performance.now();

    voiceGain.gain.setTargetAtTime(VOICE_PEAK_GAIN, this.audioContext.currentTime, RHYTHM.ATTACK);

    const voice: Voice = {
      id: touchId,
      timbre: this.spawn.timbre,
      zonePan: this.spawn.zonePan,
      oscillators: [...oscillators, noiseSource as unknown as OscillatorNode],
      gains: [...gains, noiseGain],
      masterGain: voiceGain,
      filter,
      panner,
      isActive: true,
      x,
      y,
      velocity: 0,
      lastUpdate: performance.now(),
      createdAt: performance.now(),
      releaseTimers: [],
      formantFilters,
      formantGains,
      vibratoLFO,
      vibratoGain,
      tremoloLFO,
      tremoloGain,
      intensity: 0.25,
      currentFrequency: this.synestheticParams.frequency,
      currentAmplitude: 0.25,
    };

    voice.delayNode = delayNode;
    voice.delayGain = delayGain;

    VoiceManager.addVoice(touchId, voice);

    // Initialize resolvedState for this touch
    this.lastMoveTimestamps.set(touchId, performance.now());
    this.updateResolvedState(touchId, x, y, 0);

    this.applyFlowBehaviors(voice);
    this.updateVoiceFromXY(voice, x, y);

    return voice;
  }

  /** The recipe of the current tone timbre, or null for the other timbres. */
  private tone(timbre: Timbre = this.timbre): ToneSpec | null {
    return TONE_SPECS[timbre] ?? null;
  }

  /** How far below the note the oscillator of the current timbre runs. */
  private oscOctave(timbre: Timbre = this.timbre): number {
    return this.tone(timbre)?.octave ?? 1;
  }

  private getToneWave(timbre: Timbre): PeriodicWave {
    const ctx = this.audioContext!;
    if (this.toneWaveContext !== ctx) {
      this.toneWaves.clear();
      this.toneWaveContext = ctx;
    }
    let wave = this.toneWaves.get(timbre);
    if (wave) return wave;
    const harmonics = TONE_SPECS[timbre]!.harmonics;
    const real = new Float32Array(harmonics.length + 1);
    const imag = new Float32Array(harmonics.length + 1);
    harmonics.forEach((amp, i) => {
      imag[i + 1] = amp;
    });
    wave = ctx.createPeriodicWave(real, imag);
    this.toneWaves.set(timbre, wave);
    return wave;
  }

  // One PeriodicWave oscillator -> level -> low-pass -> voice gain -> (pan / delay) -> master.
  // The low-pass opens with gesture speed (applyFlowBehaviors), which gives the
  // "still = round, fast = bright" behaviour with a single filter.
  private startToneVoice(touchId: number, x: number, y: number, spec: ToneSpec, timbre: Timbre): Voice {
    const context = this.audioContext!;
    const time = context.currentTime;

    const osc = context.createOscillator();
    osc.setPeriodicWave(this.getToneWave(timbre));
    osc.frequency.value = this.synestheticParams.frequency * spec.octave;
    const level = context.createGain();
    level.gain.value = spec.level;

    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.synestheticParams.frequency * spec.cutoff.MIN_RATIO;
    filter.Q.value = spec.cutoff.Q;

    const voiceGain = context.createGain();
    voiceGain.gain.setValueAtTime(0, time);
    const panner =
      typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;
    const output = panner ?? this.masterGain!;

    osc.connect(level);
    level.connect(filter);
    filter.connect(voiceGain);
    voiceGain.connect(output);
    panner?.connect(this.masterGain!);

    // The delay line exists only when the delay expression is in use
    let delayNode: DelayNode | undefined;
    let delayGain: GainNode | undefined;
    if (this.expressionMode === 'delay') {
      delayNode = context.createDelay(1.0);
      delayNode.delayTime.setValueAtTime(0.18, time);
      delayGain = context.createGain();
      delayGain.gain.setValueAtTime(0, time);
      voiceGain.connect(delayNode);
      delayNode.connect(delayGain);
      delayGain.connect(output);
      this.delayFed.add(voiceGain);
    }

    osc.start();
    voiceGain.gain.setTargetAtTime(VOICE_PEAK_GAIN, time, spec.timing.ATTACK);

    const voice: Voice = {
      id: touchId,
      timbre: this.spawn.timbre,
      zonePan: this.spawn.zonePan,
      oscillators: [osc],
      gains: [level],
      masterGain: voiceGain,
      filter,
      panner,
      isActive: true,
      x,
      y,
      velocity: 0,
      lastUpdate: performance.now(),
      createdAt: performance.now(),
      releaseTimers: [],
      delayNode,
      delayGain,
      releaseTime: spec.timing.RELEASE,
      attackUntil: performance.now() + spec.timing.ATTACK_WINDOW_MS,
      intensity: 0.25,
      currentFrequency: this.synestheticParams.frequency,
      currentAmplitude: 0.25,
    };

    VoiceManager.addVoice(touchId, voice);
    this.lastMoveTimestamps.set(touchId, performance.now());
    this.updateResolvedState(touchId, x, y, 0);
    this.applyFlowBehaviors(voice);
    this.updateVoiceFromXY(voice, x, y);

    return voice;
  }

  // The note frequency for a position, as the other timbres resolve it.
  private noteFrequencyAt(touchId: number, x: number, y: number): number {
    this.activateScaleOf(touchId);
    const { tonalValue } = this.getTonalAndExpressionValues(x, y);
    if (this.scaleNotes.length > 0 && this.tonalField) {
      const resolved = this.resolvedStates.get(touchId);
      return resolved ? resolved.frequency : resolveStep(tonalValue, this.scaleNotes, 0.5)!.freq;
    }
    const value = this.activeMappings().x === 'frequency' ? x : this.activeMappings().y === 'frequency' ? 1 - y : 0.5;
    return this.synestheticParams.frequency * (0.5 + value * 1.5);
  }

  // One hit, from `start`: a band-passed noise burst train and a tuned body that drops in
  // pitch. The tuning follows the note. Returns the sources so they can be stopped.
  private scheduleHit(
    start: number,
    level: number,
    freq: number,
    dest: AudioNode
  ): AudioScheduledSourceNode[] {
    const context = this.audioContext!;
    const bodyFreq = Math.max(PERC.BODY_MIN, Math.min(PERC.BODY_MAX, freq * 0.5));
    const noiseFreq = Math.max(PERC.NOISE_MIN, Math.min(PERC.NOISE_MAX, freq * 4));

    const noiseBuffer = this.getSharedNoiseBuffer();
    const noise = context.createBufferSource();
    noise.buffer = noiseBuffer;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = noiseFreq;
    band.Q.value = 0.9;
    const noiseGain = context.createGain();
    noiseGain.gain.setValueAtTime(0, start);
    PERC.BURSTS.forEach(({ at, level: burst, tc }) => {
      noiseGain.gain.setValueAtTime(level * PERC.NOISE_LEVEL * burst, start + at);
      noiseGain.gain.setTargetAtTime(0, start + at + 0.0005, tc);
    });
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(dest);

    const body = context.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(bodyFreq * 1.6, start);
    body.frequency.exponentialRampToValueAtTime(bodyFreq, start + 0.035);
    const bodyGain = context.createGain();
    bodyGain.gain.setValueAtTime(level * PERC.BODY_LEVEL, start);
    bodyGain.gain.setTargetAtTime(0, start + 0.002, 0.05);
    body.connect(bodyGain);
    bodyGain.connect(dest);

    const room = Math.max(0, (noiseBuffer.duration || 2) - PERC.LENGTH - 0.1);
    noise.start(start, Math.random() * room);
    body.start(start);
    noise.stop(start + PERC.LENGTH);
    body.stop(start + PERC.LENGTH);

    return [body, noise];
  }

  // One hit per touch. Moving the finger does not strike again; lifting it lets the hit ring out.
  private startPercVoice(touchId: number, x: number, y: number): Voice {
    const context = this.audioContext!;
    const time = context.currentTime;

    const voiceGain = context.createGain();
    // A hit cannot be shaped while it sounds, so position and mappings act at the touch:
    // intensity (expression, or free amplitude mapping) sets how hard it is struck.
    const tonalOn = this.scaleNotes.length > 0 && !!this.tonalField;
    const axisValue = (axis: 'x' | 'y') => (axis === 'x' ? x : 1 - y);
    let strength = 1;
    if (tonalOn) {
      if (this.expressionMode === 'intensity') {
        strength = 0.2 + 0.8 * this.getTonalAndExpressionValues(x, y).expressionValue;
      }
    } else if (this.activeMappings().x === 'amplitude' || this.activeMappings().y === 'amplitude') {
      strength = 0.2 + 0.8 * axisValue(this.activeMappings().x === 'amplitude' ? 'x' : 'y');
    }
    voiceGain.gain.setValueAtTime(VOICE_PEAK_GAIN * strength, time);
    const filter = context.createBiquadFilter(); // not connected (the Voice shape needs one)
    const panner =
      typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;
    if (panner) {
      const tonalActive = this.scaleNotes.length > 0 && !!this.tonalField;
      const { expressionValue } = this.getTonalAndExpressionValues(x, y);
      const pan = tonalActive
        ? (this.expressionMode === 'pan' ? (expressionValue - 0.5) * 2 : 0)
        : (x - 0.5) * 2;
      panner.pan.setValueAtTime(pan, time);
      voiceGain.connect(panner);
      panner.connect(this.masterGain!);
    } else {
      voiceGain.connect(this.masterGain!);
    }

    const voice: Voice = {
      id: touchId,
      timbre: this.spawn.timbre,
      zonePan: this.spawn.zonePan,
      oscillators: [],
      gains: [],
      masterGain: voiceGain,
      filter,
      panner,
      isActive: true,
      x,
      y,
      velocity: 0,
      lastUpdate: performance.now(),
      createdAt: performance.now(),
      releaseTimers: [],
      releaseTime: PERC.RELEASE,
      intensity: 1,
      currentFrequency: this.synestheticParams.frequency,
      currentAmplitude: 1,
    };

    VoiceManager.addVoice(touchId, voice);
    this.lastMoveTimestamps.set(touchId, performance.now());
    this.updateResolvedState(touchId, x, y, 0);

    const freq = this.noteFrequencyAt(touchId, x, y);
    voice.currentFrequency = freq;
    this.lastPlayedFrequency = freq;
    // like the 'current' voice, the noise source rides in the same list so a release stops it
    voice.oscillators = this.scheduleHit(time, 1, freq, voiceGain) as unknown as OscillatorNode[];

    return voice;
  }

  // One sine -> voice gain -> (pan / delay) -> master. No filter, noise or modulation.
  private startPureVoice(touchId: number, x: number, y: number): Voice {
    const context = this.audioContext!;
    const time = context.currentTime;

    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = this.synestheticParams.frequency;
    const level = context.createGain();
    level.gain.value = PURE_LEVEL;

    const filter = context.createBiquadFilter(); // not connected
    const voiceGain = context.createGain();
    voiceGain.gain.setValueAtTime(0, time);
    const panner =
      typeof context.createStereoPanner === 'function' ? context.createStereoPanner() : null;
    const delayNode = context.createDelay(1.0);
    delayNode.delayTime.setValueAtTime(0.18, time);
    const delayGain = context.createGain();
    delayGain.gain.setValueAtTime(0, time);

    osc.connect(level);
    level.connect(voiceGain);
    const output = panner ?? this.masterGain!;
    voiceGain.connect(output);
    // Delay line only receives signal when the delay expression is in use (same sound, fewer nodes running)
    if (this.expressionMode === 'delay') {
      voiceGain.connect(delayNode);
      this.delayFed.add(voiceGain);
    }
    delayNode.connect(delayGain);
    delayGain.connect(output);
    panner?.connect(this.masterGain!);

    osc.start();
    voiceGain.gain.setTargetAtTime(VOICE_PEAK_GAIN, time, RHYTHM.ATTACK);

    const voice: Voice = {
      id: touchId,
      timbre: this.spawn.timbre,
      zonePan: this.spawn.zonePan,
      oscillators: [osc],
      gains: [level],
      masterGain: voiceGain,
      filter,
      panner,
      isActive: true,
      x,
      y,
      velocity: 0,
      lastUpdate: performance.now(),
      createdAt: performance.now(),
      releaseTimers: [],
      delayNode,
      delayGain,
      intensity: 0.25,
      currentFrequency: this.synestheticParams.frequency,
      currentAmplitude: 0.25,
    };

    VoiceManager.addVoice(touchId, voice);
    this.lastMoveTimestamps.set(touchId, performance.now());
    this.updateResolvedState(touchId, x, y, 0);
    this.updateVoiceFromXY(voice, x, y);

    return voice;
  }

  updateVoice(touchId: number, x: number, y: number): void {
    this.withSound(touchId, () => this.updateVoiceNow(touchId, x, y));
  }

  private updateVoiceNow(touchId: number, x: number, y: number): void {
    const voice = VoiceManager.getVoice(touchId);
    if (!voice || !voice.isActive || !this.audioContext) return;

    const now = performance.now();
    const dt = (now - voice.lastUpdate) / 1000;

    const dx = x - voice.x;
    const dy = y - voice.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    voice.velocity = dt > 0 ? distance / dt : 0;

    if (this.timbreOf(voice) === 'perc') {
      // one hit per touch: moving only keeps the position (and the visuals) up to date
      VoiceManager.updateVoice(touchId, { x, y, velocity: voice.velocity, lastUpdate: now });
      this.updateResolvedState(touchId, x, y, voice.velocity);
      return;
    }

    this.applyFlowBehaviors(voice);

    VoiceManager.updateVoice(touchId, {
      x,
      y,
      velocity: voice.velocity,
      lastUpdate: now,
    });

    // Update resolvedState BEFORE updateVoiceFromXY so audio reads from it
    this.updateResolvedState(touchId, x, y, voice.velocity);

    this.updateVoiceFromXY(voice, x, y);
  }

  /** Ends a touch. A short, still tap leaves an echo; its pulses are returned. */
  releaseVoice(touchId: number): EchoPulse[] | null {
    const echo = this.withSound(touchId, () => this.releaseVoiceNow(touchId));
    this.pinned.delete(touchId);
    return echo;
  }

  private releaseVoiceNow(touchId: number): EchoPulse[] | null {
    const voice = VoiceManager.getVoice(touchId);
    const start = this.tapStarts.get(touchId);
    this.tapStarts.delete(touchId);
    const tapped =
      !!voice && voice.isActive && !!start &&
      performance.now() - start.time <= ECHO.TAP_MS &&
      Math.hypot(voice.x - start.x, voice.y - start.y) <= ECHO.TAP_DISTANCE;
    const echo = tapped && this.audioContext && this.masterGain
      ? this.ringEcho(voice!, start!.audioTime)
      : null;

    this.activePointers.delete(touchId);
    LoopManager.clearLoop(touchId);
    VoiceManager.removeVoice(touchId);
    this.resolvedStates.delete(touchId);
    this.lastMoveTimestamps.delete(touchId);
    this.holdReverbTail();
    return echo;
  }

  /**
   * Lock the note that is sounding (or the last one played) as a soft
   * background note, in one of the hold slots. Calling it again on that slot releases it.
   * Returns the note now held in the slot, or null when the slot is empty.
   */
  toggleNoteLock(slot = 0): string | null {
    if (this.locks[slot]) {
      this.releaseNoteLock(slot);
      return null;
    }
    if (!this.audioContext || !this.masterGain) return null;

    // With several touches, take the most recent one.
    const sounding = VoiceManager.getAllVoiceIds()
      .filter((id) => !this.pinned.has(id)) // Hold takes the player's note, not a track's
      .map((id) => VoiceManager.getVoice(id))
      .filter((voice): voice is Voice => !!voice && voice.isActive)
      .sort((a, b) => b.createdAt - a.createdAt)[0];
    const frequency = sounding?.currentFrequency ?? this.lastPlayedFrequency;
    if (!frequency) return null;

    const time = this.audioContext.currentTime;
    const gain = this.audioContext.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(LOCK.LEVEL, time, LOCK.ATTACK);
    gain.connect(this.masterGain);

    // The lock keeps the timbre of the voice it holds: Leve and Pesado hold their own wave,
    // at the same octave and with the same low-pass, so only the volume changes.
    const lockTimbre = this.timbreOf(sounding);
    // the same note held twice would only make it louder
    const key = `${lockTimbre}:${frequency.toFixed(1)}`;
    if (this.locks.some((l) => l?.key === key)) {
      gain.disconnect();
      return null;
    }
    const spec = this.tone(lockTimbre);
    let oscillators: OscillatorNode[];
    if (spec) {
      const osc = this.audioContext.createOscillator();
      osc.setPeriodicWave(this.getToneWave(lockTimbre));
      osc.frequency.setValueAtTime(frequency * spec.octave, time);
      const level = this.audioContext.createGain();
      level.gain.value = spec.level;
      const filter = this.audioContext.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = frequency * spec.cutoff.MIN_RATIO;
      filter.Q.value = spec.cutoff.Q;
      osc.connect(level);
      level.connect(filter);
      filter.connect(gain);
      osc.start();
      oscillators = [osc];
    } else {
      const waves: OscillatorType[] = lockTimbre === 'pure' ? ['sine'] : ['sine', 'triangle'];
      oscillators = waves.map((type, i) => {
        const osc = this.audioContext!.createOscillator();
        const level = this.audioContext!.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(frequency, time);
        level.gain.value = i === 0 ? 1 : 0.3;
        osc.connect(level);
        level.connect(gain);
        osc.start();
        return osc;
      });
    }

    this.locks[slot] = { oscillators, gain, key };
    return freqToNoteLabel(frequency);
  }

  /** Releases one hold slot, or all of them. */
  releaseNoteLock(slot?: number): void {
    if (!this.audioContext) return;

    const time = this.audioContext.currentTime;
    this.locks.forEach((lock, i) => {
      if (!lock || (slot !== undefined && i !== slot)) return;
      lock.gain.gain.setTargetAtTime(0, time, LOCK.RELEASE);
      lock.oscillators.forEach((osc) => osc.stop(time + LOCK.RELEASE * 6));
      this.locks[i] = null;
    });
    this.holdReverbTail();
  }

  stopAllSound(): void {
    this.releaseNoteLock();
    this.stopEchoes();
    this.tapStarts.clear();
    this.lastPlayedFrequency = null;
    this.activePointers.clear();
    this.resolvedStates.clear();
    this.lastMoveTimestamps.clear();
    this.touchScaleZone.clear();
    this.pinned.clear();
    LoopManager.clearAllLoops();
    VoiceManager.removeAllVoices();

    if (this.masterGain && this.audioContext) {
      const currentTime = this.audioContext.currentTime;
      this.masterGain.gain.cancelScheduledValues(currentTime);
      this.masterGain.gain.setValueAtTime(0, currentTime);
      this.masterGain.gain.setValueAtTime(this.masterVolume, currentTime + 0.05);
    }

    console.log('SØNA Touch 01 — All audio stopped successfully.');
    if (this.reverbEnabled && this.reverbCombFeedback.length) this.endReverbTail(); // Stop means silence
  }

  resetAudioState(): void {
    this.stopAllSound();
  }

  isPointerActive(pointerId: number): boolean {
    return this.activePointers.has(pointerId);
  }

  getState(): { ctxState: string; sampleRate: number; isInitialized: boolean } {
    return {
      ctxState: this.audioContext?.state ?? 'none',
      sampleRate: this.audioContext?.sampleRate ?? 0,
      isInitialized: this.isInitialized,
    };
  }

  private updateVoiceFromXY(voice: Voice, x: number, y: number): void {
    this.shapeVoiceFromXY(voice, x, y);

    // Zones: the pan belongs to the zone and nothing moves it (written last, so it always wins)
    if (voice.zonePan !== undefined && voice.panner && this.audioContext && voice.isActive) {
      voice.panner.pan.setTargetAtTime(voice.zonePan, this.audioContext.currentTime, RHYTHM.FAST);
    }
  }

  private shapeVoiceFromXY(voice: Voice, x: number, y: number): void {
    if (!this.audioContext || !voice.isActive) return;
    this.activateScaleOf(voice.id);
    this.lastPlayedFrequency = voice.currentFrequency;

    const tonalModeActive = this.scaleNotes.length > 0 && !!this.tonalField;
    const { tonalValue, expressionValue } = this.getTonalAndExpressionValues(x, y);

    // In Livre the pan follows X, unless an axis is mapped to pan (that mapping owns it then)
    const panIsMapped = this.activeMappings().x === 'pan' || this.activeMappings().y === 'pan';
    if (voice.panner && !tonalModeActive && !panIsMapped) {
      voice.panner.pan.setTargetAtTime(
        (x - 0.5) * 2,
        this.audioContext.currentTime,
        RHYTHM.FAST
      );
    }

    const expressiveIntensity =
      tonalModeActive && this.expressionMode === 'intensity'
        ? expressionValue
        : 1 - y;

    const velocityBoost = Math.min(voice.velocity * 0.35, 0.2);
    const newIntensity = Math.max(0, Math.min(1, expressiveIntensity * 0.65 + velocityBoost + 0.1));

    voice.intensity = voice.intensity + (newIntensity - voice.intensity) * 0.08;

    voice.currentAmplitude = voice.intensity;
    if (this.activeMappings().x !== 'frequency' && this.activeMappings().y !== 'frequency') {
      voice.currentFrequency = this.synestheticParams.frequency;
    }

    this.updateFormants(voice);
    this.updateVibrato(voice);
    this.updateBreath(voice);

    const applyMapping = (param: string, value: number) => {
      switch (param) {
        case 'frequency': {
          const baseFreq = this.synestheticParams.frequency;

          // Read from resolvedState when tonal field is active (single source of truth)
          // Fallback to inline computation when chromatic
          let freq: number;

          if (this.scaleNotes.length > 0) {
            // With a tonal field the pitch moves only in scale steps, at any speed.
            const resolvedState = this.resolvedStates.get(voice.id);
            freq = resolvedState
              ? resolvedState.frequency
              : resolveStep(value, this.scaleNotes, 0.5)!.freq;
          } else {
            freq = baseFreq * (0.5 + value * 1.5);
          }

          // On a slow machine the position arrives in rare, large steps. A fixed short glide would then
          // reach each target and wait for the next (a staircase you can hear), so the glide stretches
          // to the time between updates and the pitch keeps moving until the next one lands.
          const nowMs = performance.now();
          const gapSeconds = (nowMs - (this.pitchUpdateAt.get(voice.id) ?? nowMs)) / 1000;
          this.pitchUpdateAt.set(voice.id, nowMs);
          const glideTime = AudioEngine.adaptiveGlide(this.tonalField?.glideTime ?? RHYTHM.FAST, gapSeconds);
          voice.currentFrequency = freq;
          this.lastPlayedFrequency = freq;

          if (voice.oscillators[0]) {
            const oscFreq = freq * this.oscOctave(this.timbreOf(voice));
            voice.oscillators[0].frequency.setTargetAtTime(oscFreq, this.audioContext!.currentTime, glideTime);
          }
          if (voice.oscillators[1]) {
            voice.oscillators[1].frequency.setTargetAtTime(freq * 1.002, this.audioContext!.currentTime, glideTime);
          }
          if (voice.oscillators[2]) {
            voice.oscillators[2].frequency.setTargetAtTime(freq * 0.5, this.audioContext!.currentTime, glideTime);
          }
          if (voice.oscillators[3]) {
            voice.oscillators[3].frequency.setTargetAtTime(freq * 0.998, this.audioContext!.currentTime, glideTime);
          }
          if (voice.oscillators[4]) {
            voice.oscillators[4].frequency.setTargetAtTime(freq, this.audioContext!.currentTime, glideTime);
          }
          break;
        }

        case 'filter': {
          const filterFreq = 300 + value * 6000 * this.synestheticParams.filterBrightness;
          voice.filter.frequency.setTargetAtTime(
            filterFreq,
            this.audioContext!.currentTime,
            RHYTHM.FAST
          );
          break;
        }

        case 'harmonics': {
          if (voice.formantGains) {
            voice.formantGains.forEach((gain, i) => {
              const baseGain = [1, 0.6, 0.35][i] || 0.5;
              const boost = 1 + value * 1.5;
              gain.gain.setTargetAtTime(
                baseGain * boost,
                this.audioContext!.currentTime,
                RHYTHM.MEDIUM
              );
            });
          }
          break;
        }

        case 'amplitude': {
          voice.currentAmplitude = value;
          voice.masterGain.gain.setTargetAtTime(
            value * VOICE_PEAK_GAIN * 1.6,
            this.audioContext!.currentTime,
            RHYTHM.FAST
          );
          break;
        }

        case 'pan': {
          if (voice.panner) {
            voice.panner.pan.setTargetAtTime(
              (value - 0.5) * 2,
              this.audioContext!.currentTime,
              RHYTHM.FAST
            );
          }
          break;
        }
      }
    };

    if (tonalModeActive) {
      applyMapping('frequency', tonalValue);

      const delayGain = voice.delayGain;

      if (voice.panner) {
        const panValue = this.expressionMode === 'pan'
          ? (expressionValue - 0.5) * 2
          : 0;

        voice.panner.pan.setTargetAtTime(
          panValue,
          this.audioContext.currentTime,
          RHYTHM.FAST
        );
      }

      // right after the touch a voice with a precise attack follows it; then the usual smoothing
      const gainTc =
        voice.attackUntil && performance.now() < voice.attackUntil
          ? (this.tone(this.timbreOf(voice))?.timing.ATTACK ?? RHYTHM.FAST)
          : RHYTHM.FAST;

      if (this.expressionMode === 'intensity') {
        voice.masterGain.gain.setTargetAtTime(
          expressionValue * VOICE_PEAK_GAIN * 1.6,
          this.audioContext.currentTime,
          gainTc
        );
      } else {
        voice.masterGain.gain.setTargetAtTime(
          tonalGainScale(voice.intensity) * VOICE_PEAK_GAIN,
          this.audioContext.currentTime,
          gainTc
        );
      }

      if (delayGain) {
        if (this.expressionMode === 'delay' && voice.delayNode && !this.delayFed.has(voice.masterGain)) {
          voice.masterGain.connect(voice.delayNode);
          this.delayFed.add(voice.masterGain);
        }
        const delayMix = this.expressionMode === 'delay'
          ? expressionValue * 0.45
          : 0;

        delayGain.gain.setTargetAtTime(
          delayMix,
          this.audioContext.currentTime,
          RHYTHM.FAST
        );
      }

      return;
    }

    if (this.activeMappings().x !== 'none') applyMapping(this.activeMappings().x, x);
    if (this.activeMappings().y !== 'none') applyMapping(this.activeMappings().y, 1 - y);
  }

  private updateFormants(voice: Voice): void {
    if (!this.audioContext || !voice.formantFilters || !voice.formantGains) return;

    const formants = this.getVowelFormants(voice.intensity);
    const time = this.audioContext.currentTime;
    const smoothTime = RHYTHM.SLOW;

    voice.formantFilters.forEach((filter, i) => {
      filter.frequency.setTargetAtTime(formants.f[i], time, smoothTime);
      filter.Q.setTargetAtTime(formants.q[i], time, smoothTime);
      filter.gain.setTargetAtTime(
        FORMANT_GAIN_BASE_DB + formants.gain[i] * FORMANT_GAIN_RANGE_DB,
        time,
        smoothTime
      );
    });

    voice.formantGains.forEach((gain, i) => {
      gain.gain.setTargetAtTime(formants.gain[i] * 0.85, time, smoothTime);
    });
  }

  private updateVibrato(voice: Voice): void {
    if (!this.audioContext || !voice.vibratoGain || !voice.tremoloGain) return;

    const time = this.audioContext.currentTime;
    const baseFreq = this.synestheticParams.frequency;

    const easedIntensity = easeIntensity(voice.intensity);

    const vibratoDepth = easedIntensity * easedIntensity * baseFreq * 0.0025;
    voice.vibratoGain.gain.setTargetAtTime(vibratoDepth, time, RHYTHM.SLOW);

    const tremoloDepth = easedIntensity * 80;
    voice.tremoloGain.gain.setTargetAtTime(tremoloDepth, time, RHYTHM.SLOW);

    if (voice.vibratoLFO) {
      const vibratoRate = 5.0 + easedIntensity * 0.8;
      voice.vibratoLFO.frequency.setTargetAtTime(vibratoRate, time, RHYTHM.SLOW);
    }
  }

  private updateBreath(voice: Voice): void {
    // The last gain is the breath noise; the pure voice has none.
    const timbre = this.timbreOf(voice);
    if (!this.audioContext || !voice.gains || timbre === 'pure' || timbre === 'perc' || this.tone(timbre)) return;

    const time = this.audioContext.currentTime;

    const noiseGain = voice.gains[voice.gains.length - 1];
    if (!noiseGain) return;

    const easedIntensity = easeIntensity(voice.intensity);

    const breathLevel = easedIntensity * easedIntensity * 0.025;
    noiseGain.gain.setTargetAtTime(breathLevel, time, RHYTHM.MEDIUM);
  }

  private updateVoiceFromParams(voice: Voice): void {
    if (!this.audioContext || !voice.isActive) return;

    const baseFreq = this.synestheticParams.frequency;

    if (voice.oscillators[0]) {
      const oscFreq = baseFreq * this.oscOctave(this.timbreOf(voice));
      voice.oscillators[0].frequency.setTargetAtTime(oscFreq, this.audioContext.currentTime, RHYTHM.MEDIUM);
    }
    if (voice.oscillators[1]) {
      voice.oscillators[1].frequency.setTargetAtTime(baseFreq * 1.002, this.audioContext.currentTime, RHYTHM.MEDIUM);
    }
    if (voice.oscillators[2]) {
      voice.oscillators[2].frequency.setTargetAtTime(baseFreq * 0.5, this.audioContext.currentTime, RHYTHM.MEDIUM);
    }
    if (voice.oscillators[3]) {
      voice.oscillators[3].frequency.setTargetAtTime(baseFreq * 0.998, this.audioContext.currentTime, RHYTHM.MEDIUM);
    }
    if (voice.oscillators[4]) {
      voice.oscillators[4].frequency.setTargetAtTime(baseFreq, this.audioContext.currentTime, RHYTHM.MEDIUM);
    }

    // the tone timbres keep their own low, flat filter (see TONE_SPECS)
    if (!this.tone(this.timbreOf(voice)) && this.timbreOf(voice) !== 'perc') {
      const brightness = this.synestheticParams.filterBrightness;
      const warmth = this.synestheticParams.warmth;
      voice.filter.frequency.setTargetAtTime(
        600 + brightness * 5000,
        this.audioContext.currentTime,
        RHYTHM.MEDIUM
      );
      voice.filter.Q.setTargetAtTime(
        0.5 + warmth * 3,
        this.audioContext.currentTime,
        RHYTHM.MEDIUM
      );
    }

    this.updateFormants(voice);
    this.updateVibrato(voice);
  }

  // Gesture speed shapes the timbre: still = round and soft, fast = bright and rich.
  private applyFlowBehaviors(voice: Voice): void {
    const timbre = this.timbreOf(voice);
    if (!this.audioContext || !voice.isActive || timbre === 'pure' || timbre === 'perc') return;

    const speed = Math.min(voice.velocity / FLOW.SPEED_FULL, 1);
    const time = this.audioContext.currentTime;
    const smoothing = speed > 0.15 ? FLOW.ATTACK : FLOW.RELEASE;

    voice.intensity = voice.intensity + (speed * 0.85 - voice.intensity) * 0.06;

    voice.gains[4]?.gain.setTargetAtTime(
      FLOW.HARMONICS_MIN + speed * (FLOW.HARMONICS_MAX - FLOW.HARMONICS_MIN),
      time,
      smoothing
    );

    // When the user maps an axis to the filter, that mapping owns the cutoff.
    const tonalModeActive = this.scaleNotes.length > 0 && !!this.tonalField;
    const filterIsMapped = this.activeMappings().x === 'filter' || this.activeMappings().y === 'filter';
    if (tonalModeActive || !filterIsMapped) {
      const spec = this.tone(timbre);
      const minRatio = spec ? spec.cutoff.MIN_RATIO : FLOW.CUTOFF_MIN_RATIO;
      const maxRatio = spec ? spec.cutoff.MAX_RATIO : FLOW.CUTOFF_MAX_RATIO;
      const ratio = minRatio + speed * (maxRatio - minRatio);
      voice.filter.frequency.setTargetAtTime(
        Math.min(voice.currentFrequency * ratio, 8000),
        time,
        smoothing
      );
      voice.filter.Q.setTargetAtTime(spec ? spec.cutoff.Q : 0.8 + speed * 1.2, time, smoothing);
    }

    this.updateFormants(voice);
    this.updateVibrato(voice);
    this.updateBreath(voice);
  }

  /**
   * Time-domain samples from the master analyser.
   * Pass a reusable array as `target` to avoid allocating on every frame.
   */
  getWaveformData(target?: Float32Array): Float32Array {
    if (!this.analyser) return target ? target.subarray(0, 0) : new Float32Array(0);

    const size = this.analyser.frequencyBinCount;
    const dataArray = target && target.length === size ? target : new Float32Array(size);
    this.analyser.getFloatTimeDomainData(dataArray);
    return dataArray;
  }

  private getSharedNoiseBuffer(): AudioBuffer {
    const ctx = this.audioContext!;
    if (this.noiseBuffer && this.noiseBufferContext === ctx) return this.noiseBuffer;

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    this.noiseBufferContext = ctx;
    return buffer;
  }

  getFrequencyData(): Uint8Array {
    if (!this.analyser) return new Uint8Array(0);

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(dataArray);
    return dataArray;
  }

  setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.audioContext) {
      this.masterGain.gain.setTargetAtTime(
        this.masterVolume,
        this.audioContext.currentTime,
        0.05
      );
    }
  }

  getActiveVoiceCount(): number {
    return VoiceManager.getActiveVoiceCount();
  }

  getVoiceColor(touchId: number): HSLColor | null {
    return this.withSound(touchId, () => this.voiceColorNow(touchId));
  }

  private voiceColorNow(touchId: number): HSLColor | null {
    const voice = VoiceManager.getVoice(touchId);
    if (!voice || !voice.isActive) return null;

    // Prefer ResolvedState color if available (single source of truth)
    const resolved = this.resolvedStates.get(touchId);
    if (resolved) {
      return { h: resolved.hue, s: resolved.saturation, l: resolved.lightness };
    }

    // Fallback to legacy frequency-based color
    const [hs, he] = this.getHueRange();
    return {
      ...audioToColor(voice.currentFrequency, voice.currentAmplitude, voice.intensity, hs, he),
      h: frequencyToPitchHue(voice.currentFrequency, this.paletteCenter),
    };
  }

  getAverageColor(): HSLColor | null {
    const ids = VoiceManager.getAllVoiceIds();
    if (ids.length === 0) return null;

    // hue is an angle: average it on the circle (350 and 10 give 0, not 180)
    let hueSin = 0, hueCos = 0, satSum = 0, lightSum = 0;
    const addHue = (h: number) => {
      hueSin += Math.sin((h * Math.PI) / 180);
      hueCos += Math.cos((h * Math.PI) / 180);
    };
    let count = 0;

    ids.forEach(id => {
      const voice = VoiceManager.getVoice(id);
      if (voice && voice.isActive) {
        const resolved = this.resolvedStates.get(id);
        if (resolved) {
          addHue(resolved.hue);
          satSum += resolved.saturation;
          lightSum += resolved.lightness;
        } else {
          const [hs2, he2] = this.getHueRange();
          const c = audioToColor(voice.currentFrequency, voice.currentAmplitude, voice.intensity, hs2, he2);
          addHue(frequencyToPitchHue(voice.currentFrequency, this.paletteCenter));
          satSum += c.s;
          lightSum += c.l;
        }
        count++;
      }
    });

    if (count === 0) return null;
    const hue = ((Math.atan2(hueSin, hueCos) * 180) / Math.PI + 360) % 360;
    return { h: Math.round(hue), s: Math.round(satSum / count), l: Math.round(lightSum / count) };
  }

  get initialized(): boolean {
    return this.isInitialized;
  }

  suspend(): void {
    this.audioContext?.suspend();
  }

  resume(): void {
    if (
      this.audioContext &&
      (this.audioContext.state === 'suspended' ||
        this.audioContext.state === 'interrupted')
    ) {
      this.audioContext.resume().catch((e) =>
        console.warn('[AudioEngine] resume failed:', String(e))
      );
    }
  }

  forceSilentUnlock(): void {
    if (!this.audioContext) return;

    try {
      const buffer = this.audioContext.createBuffer(1, 1, 22050);
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioContext.destination);
      source.start(0);
    } catch (e) {
      console.warn('[AudioEngine] forceSilentUnlock failed:', String(e));
    }
  }

  forceRecreateContext(): void {
    try {
      if (this.audioContext) {
        this.audioContext.close();
      }
    } catch (e) {}

    const AudioContextClass =
      window.AudioContext || (window as any).webkitAudioContext;

    if (!AudioContextClass) return;

    this.audioContext = new AudioContextClass();
    this.locks.fill(null);

    try {
      const buffer = this.audioContext.createBuffer(1, 1, 22050);
      const source = this.audioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(this.audioContext.destination);
      source.start(0);
    } catch (e) {}

    this.buildMasterChain();

    VoiceManager.setAudioContext(this.audioContext);

    this.isInitialized = true;
  }

  ensureResumed(): Promise<void> {
    if (
      this.audioContext &&
      (this.audioContext.state === 'suspended' ||
        this.audioContext.state === 'interrupted')
    ) {
      this.audioContext.resume()
        .catch((e) => console.warn('[AudioEngine] ensureResumed failed:', String(e)));
    }
    return Promise.resolve();
  }

  isSuspended(): boolean {
    return this.audioContext
      ? this.audioContext.state === 'suspended' ||
          this.audioContext.state === 'interrupted'
      : false;
  }

  dispose(): void {
    this.stopAllSound();
    this.audioContext?.close();
    this.locks.fill(null);
    this.isInitialized = false;
  }
}

export const audioEngine = new AudioEngine();
