// SØNA Pad v2 - Core Constants
// Based on Golden Ratio (φ = 1.618) and 3-6-9 numerical structure

export const PHI = 1.618033988749895; // Golden Ratio
export const BASE_FREQUENCY = 432; // Hz - Natural tuning
export const MAX_VOICES = 10; // Support 10 concurrent touches

// 3-6-9 Rhythm values (in seconds)
export const RHYTHM = {
  ATTACK: 0.03,
  DECAY: 0.06,
  RELEASE: 0.09,
  FAST: 0.03,
  MEDIUM: 0.06,
  SLOW: 0.09,
} as const;

// Golden Ratio multipliers for harmonic series
export const PHI_HARMONICS = [
  1,
  PHI,
  PHI * PHI,
  PHI * PHI * PHI,
  1 / PHI,
  1 / (PHI * PHI),
] as const;

// Gesture speed -> timbre. Speed is in pad widths per second.
export const FLOW = {
  SPEED_FULL: 1.5,        // speed at which the sound is fully open
  HARMONICS_MIN: 0.01,    // sawtooth level when still
  HARMONICS_MAX: 0.18,    // sawtooth level at full speed
  CUTOFF_MIN_RATIO: 2,    // low-pass cutoff = note frequency x ratio
  CUTOFF_MAX_RATIO: 10,
  REST_AFTER_MS: 90,      // no pointer movement for this long = still
  ATTACK: 0.08,
  RELEASE: 0.3,
} as const;

// Locked note: a soft sustained copy of one note, like a pedal
export const LOCK = {
  SLOTS: 3,
  LEVEL: 0.07,
  ATTACK: 0.15,
  RELEASE: 0.25,
} as const;

// Audio mapping options
export const MAPPING_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'frequency', label: 'Frequency' },
  { value: 'filter', label: 'Filter Cutoff' },
  { value: 'harmonics', label: 'Harmonic Density' },
  { value: 'amplitude', label: 'Amplitude' },
  { value: 'pan', label: 'Stereo Pan' },
] as const;

// Color presets for AI naming
export const COLOR_MOODS = {
  warm: ['Solar', 'Amber', 'Flame', 'Coral', 'Sunset'],
  cool: ['Ocean', 'Arctic', 'Frost', 'Lunar', 'Mist'],
  vibrant: ['Neon', 'Electric', 'Pulse', 'Radiant', 'Vivid'],
  dark: ['Shadow', 'Obsidian', 'Void', 'Deep', 'Night'],
  neutral: ['Stone', 'Silver', 'Ash', 'Cloud', 'Silk'],
} as const;

// Gesture thresholds
export const GESTURE = {
  SLOW_THRESHOLD: 0.1, // normalized velocity
  FAST_THRESHOLD: 0.6,
  CIRCULAR_THRESHOLD: 0.8, // curvature detection
  ZONE_CROSS_TIME: 100, // ms
} as const;

export type MappingOption = typeof MAPPING_OPTIONS[number]['value'];

// Echo of a tap (from the space-echo work): a short, still touch plays the note again.
export const ECHO = {
  TAP_MS: 300,
  TAP_DISTANCE: 0.04, // pad widths
  // seconds between repeats; 0 turns the echo off. MIN is not below TAP_MS.
  // Echo Time is a note value, counted in beats of the tempo (1 = a quarter note); 0 = off
  DIVISIONS: [0, 0.25, 0.5, 1, 2, 4],
  DIVISION_DEFAULT: 0.5,
  // limits in seconds: a sixteenth at 180 BPM and a whole note at 50 BPM fit
  TIME_MIN: 0.08,
  TIME_MAX: 4.8,
  TIME_DEFAULT: 0.4,
  // level steps follow 1/phi, 1/phi^2, 1/phi^3; the last repeat is very short
  REPEATS: [
    { level: 0.618, length: 0.2 },
    { level: 0.382, length: 0.12 },
    { level: 0.236, length: 0.05 },
  ],
} as const;

// Zones: the pad split in vertical rectangles, one timbre each (left to right)
export const ZONES = {
  MAX: 4,
  // Locked pan per zone, by number of zones: the sound sits where its zone is
  PANS: {
    2: [-1, 1],
    3: [-1, 0, 1],
    4: [-1, -0.5, 0.5, 1],
  } as Record<number, number[]>,
  // With zones X no longer shapes the sound: every zone is as loud as the others
  EXPRESSION: 0.75,
} as const;

const ECHO_NAMES: Record<number, string> = { 0.25: '1/16', 0.5: '1/8', 1: '1/4', 2: '1/2', 4: '1/1' };
export const echoLabel = (beats: number) => ECHO_NAMES[beats] ?? 'Off';
