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
  /** Which axis carries the notes in Tonal. Default 'y'. Not with scale zones, where X picks the zone. */
  tonalAxis?: 'x' | 'y';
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
    color: { h: 215, s: 60, l: 55 },
    glowSize: 1.2,
    trailDuration: 3,
    echoTime: 0,
  },
  {
    id: 'bells',
    name: 'Bells',
    blurb: 'Notes run left to right, with echoes',
    mode: 'tonal',
    rootPc: 9,
    scaleKey: 'minor_pentatonic',
    tonalAxis: 'x',
    timbres: ['light'],
    color: { h: 175, s: 70, l: 55 },
    glowSize: 0.45,
    trailDuration: 5,
    echoTime: 0.8,
  },
  {
    id: 'dream',
    name: 'Dream',
    blurb: 'Whole tone, long and floating',
    mode: 'tonal',
    rootPc: 3,
    scaleKey: 'whole_tone',
    timbres: ['pure'],
    color: { h: 300, s: 50, l: 60 },
    glowSize: 2.1,
    trailDuration: 8,
    echoTime: 0,
  },
  {
    id: 'pulse',
    name: 'Pulse',
    blurb: 'Percussive, free play',
    mode: 'free',
    timbres: ['perc'],
    color: { h: 340, s: 80, l: 58 },
    glowSize: 0.4,
    trailDuration: 0.5,
    echoTime: 0.4,
  },
  {
    id: 'drone',
    name: 'Drone',
    blurb: 'Free, heavy and wide, like a cello',
    mode: 'free',
    timbres: ['heavy'],
    color: { h: 15, s: 70, l: 50 },
    glowSize: 2.4,
    trailDuration: 7,
    echoTime: 0.7,
  },
  {
    id: 'two-hands',
    name: 'Two Hands',
    blurb: 'Percussive on the left, light on the right',
    mode: 'free',
    timbres: ['perc', 'light'],
    color: { h: 120, s: 60, l: 52 },
    glowSize: 1.0,
    trailDuration: 1.5,
    echoTime: 0.5,
  },
  {
    id: 'bright-day',
    name: 'Bright Day',
    blurb: 'Three major scales side by side',
    mode: 'tonal',
    rootPc: 7,
    zoneScales: ['major', 'major_pentatonic', 'whole_tone'],
    timbres: ['light'],
    color: { h: 50, s: 75, l: 58 },
    glowSize: 1.5,
    trailDuration: 1,
    echoTime: 0.4,
  },
  {
    id: 'dark-minor',
    name: 'Dark Minor',
    blurb: 'Four minor scales, heavy and slow',
    mode: 'tonal',
    rootPc: 4,
    zones: 'minor',
    timbres: ['heavy'],
    color: { h: 260, s: 55, l: 50 },
    glowSize: 0.75,
    trailDuration: 6,
    echoTime: 0.9,
  },
];
