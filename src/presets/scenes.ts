// Scenes: a starting point with a sound character, not just a look.
// Each one sets the mode, the tonic and scale (or the four scale zones), the timbre, the brush
// colour and size, the trail and reverb, and the echo. The volume is left as the player set it.

import type { Timbre } from '../audio/AudioEngine';
import type { ScaleZoneSet } from '../audio/scales/MUSICAL_PRESETS';
import type { HSLColor } from '../utils/colorUtils';

export interface Scene {
  id: string;
  name: string;
  blurb: string;
  mode: 'free' | 'tonal';
  /** Tonic as a pitch class, 0 = C. Tonal only. */
  rootPc?: number;
  /** One scale for the whole pad. Tonal only. */
  scaleKey?: string;
  /** Four scale zones, major or minor. Tonal only; used instead of scaleKey. */
  zones?: ScaleZoneSet;
  /** Or a custom list of 2 to 4 scale zones. Tonal only; used instead of scaleKey. */
  zoneScales?: string[];
  /** One timbre for the whole pad, or two or more to split the pad into timbre zones. */
  timbres: Timbre[];
  color: HSLColor;
  glowSize: number;
  trailDuration: number;
  /** Seconds between echo repeats; 0 = off. */
  echoTime: number;
}

export const SCENES: Scene[] = [
  {
    id: 'glide',
    name: 'Glide',
    blurb: 'Free pitch, like a string',
    mode: 'free',
    timbres: ['light'],
    color: { h: 210, s: 60, l: 55 },
    glowSize: 0.75,
    trailDuration: 3,
    echoTime: 0.4,
  },
  {
    id: 'bells',
    name: 'Bells',
    blurb: 'A minor pentatonic with echoes',
    mode: 'tonal',
    rootPc: 9,
    scaleKey: 'minor_pentatonic',
    timbres: ['light'],
    color: { h: 190, s: 70, l: 55 },
    glowSize: 0.8,
    trailDuration: 5,
    echoTime: 0.6,
  },
  {
    id: 'dream',
    name: 'Dream',
    blurb: 'Whole tone, long and floating',
    mode: 'tonal',
    rootPc: 0,
    scaleKey: 'whole_tone',
    timbres: ['pure'],
    color: { h: 300, s: 50, l: 60 },
    glowSize: 1,
    trailDuration: 6,
    echoTime: 0,
  },
  {
    id: 'pulse',
    name: 'Pulse',
    blurb: 'Percussive, free play',
    mode: 'free',
    timbres: ['perc'],
    color: { h: 320, s: 80, l: 58 },
    glowSize: 0.6,
    trailDuration: 1,
    echoTime: 0.4,
  },
  {
    id: 'two-hands',
    name: 'Two Hands',
    blurb: 'Percussive on the left, light on the right',
    mode: 'free',
    timbres: ['perc', 'light'],
    color: { h: 150, s: 60, l: 52 },
    glowSize: 0.7,
    trailDuration: 2,
    echoTime: 0.4,
  },
  {
    id: 'bright-day',
    name: 'Bright Day',
    blurb: 'Three major scales side by side',
    mode: 'tonal',
    rootPc: 2,
    zoneScales: ['major', 'major_pentatonic', 'whole_tone'],
    timbres: ['light'],
    color: { h: 35, s: 75, l: 58 },
    glowSize: 0.9,
    trailDuration: 2,
    echoTime: 0.4,
  },
  {
    id: 'dark-minor',
    name: 'Dark Minor',
    blurb: 'Four minor scales, heavy and slow',
    mode: 'tonal',
    rootPc: 2,
    zones: 'minor',
    timbres: ['heavy'],
    color: { h: 270, s: 55, l: 50 },
    glowSize: 0.9,
    trailDuration: 2.6,
    echoTime: 0.4,
  },
];
