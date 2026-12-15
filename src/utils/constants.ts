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

// Space around the sound: trail length drives reverb, size drives intensity,
// a short tap leaves an echo.
export const TRAIL = { MIN: 0.5, MAX: 8 } as const;
export const SIZE = { MIN: 0.3, MAX: 3, DEFAULT: 0.75, FLOOR: 0.35 } as const;
export const REVERB = {
  WET_MIN: 0.03,
  WET_MAX: 0.6, // the wet signal stays below the dry one
} as const; // the tail lasts as long as the visual trail
export const ECHO = {
  TAP_MS: 300,
  TAP_DISTANCE: 0.04, // pad widths
  // seconds between repeats; 0 turns the echo off. MIN is not below TAP_MS.
  TIME_MIN: 0.3,
  TIME_MAX: 0.9,
  TIME_STEP: 0.1,
  // level steps follow 1/phi, 1/phi^2, 1/phi^3; the last repeat is very short
  REPEATS: [
    { level: 0.618, length: 0.2 },
    { level: 0.382, length: 0.12 },
    { level: 0.236, length: 0.05 },
  ],
} as const;

// The trail thins to END_SIZE; the faster the gesture, the sooner it gets there.
export const COMET = {
  END_SIZE: 0.3,
  SLOW_MS: 2000,
  FAST_MS: 300,
  FAST_SPEED: 1.5, // pad widths per second
} as const;

// Halo around the trail: a small blurred copy of it, drawn underneath.
export const GLOW = { SCALE: 0.25, BLUR_PX: 14, PASSES: 2 } as const;

// Output gain before the limiter. Without it the app plays far below other apps.
export const OUTPUT_DRIVE = 5;

// Each extra finger lowers the output, so the sum does not pile up into the
// limiter. Index = number of fingers - 1, in dB; tuned by ear.
export const FINGER_DUCK_DB = [0, 1.8, 2.7, 3.3, 4.2] as const;
export const FINGER_DUCK_STEP_DB = 0.6; // for each finger beyond the table
