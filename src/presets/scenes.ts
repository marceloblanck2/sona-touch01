// Scenes: a starting point with a sound character, not just a look.
// Each one sets the mode, the tonic and scale (or the four scale zones), the timbre, the brush
// colour and size, the trail and reverb, and the echo. The volume is left as the player set it.

import type { Timbre } from '../audio/AudioEngine';
import { NOTE_NAMES, SCALE_CHOICES, SCALE_ZONE_SETS, scaleMoodOf } from '../audio/scales/MUSICAL_PRESETS';
import type { ScaleZoneSet } from '../audio/scales/MUSICAL_PRESETS';
import type { HSLColor } from '../utils/colorUtils';
import { echoLabel } from '../utils/constants';
import { translate, type Tr } from '../i18n';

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
  echoTime: number; // note value in beats, see ECHO.DIVISIONS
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
    echoTime: 1,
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
    glowSize: 0.9,
    trailDuration: 8,
    echoTime: 0,
  },
  {
    id: 'pulse',
    name: 'Pulse',
    blurb: 'Hits, free play',
    mode: 'free',
    timbres: ['perc'],
    color: { h: 340, s: 80, l: 58 },
    glowSize: 1.8,
    trailDuration: 0.5,
    echoTime: 0.5,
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
    echoTime: 1,
  },
  {
    id: 'two-hands',
    name: 'Two Hands',
    blurb: 'Hit on the left, Metal on the right',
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
    echoTime: 0.5,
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
    echoTime: 1,
  },
];

const TIMBRE_LABELS: Record<Timbre, string> = {
  pure: 'Air',
  current: 'Current',
  light: 'Metal',
  heavy: 'Velvet',
  perc: 'Hit',
};

const scaleLabel = (key: string) => SCALE_CHOICES.find((c) => c.key === key)?.label ?? key;
const moodLabel = (mood: 'major' | 'minor') => (mood === 'major' ? 'Major' : 'Minor');
const fmtSeconds = (v: number) => `${Number.isInteger(v) ? v.toFixed(1) : v}s`;

/**
 * The settings a scene applies, written with the names the control panel uses,
 * so the player knows what to change to get the same sound. Built from the scene
 * data, so it can never drift from what the scene really does.
 */
export function sceneRecipe(
  scene: Scene,
  tr: Tr = (text, vars) => translate('en', text, vars)
): string[] {
  const out: string[] = [tr('Mode: {v}', { v: tr(scene.mode === 'tonal' ? 'Tonal' : 'Free') })];

  if (scene.mode === 'tonal') {
    out.push(tr('Key: {v}', { v: NOTE_NAMES[scene.rootPc ?? 2] }));
    if (scene.zones || scene.zoneScales) {
      const keys = scene.zoneScales ?? [];
      const mood = scene.zones ?? scaleMoodOf(keys[0] ?? '');
      out.push(tr('Split the pad in 4 scales: On'));
      if (mood) out.push(tr('Mood: {v}', { v: tr(moodLabel(mood)) }));
      if (scene.zoneScales) {
        out.push(tr('This scene uses {n} zones: {v}', { n: keys.length, v: keys.map((k) => tr(scaleLabel(k))).join(', ') }));
      }
    } else if (scene.scaleKey) {
      const mood = scaleMoodOf(scene.scaleKey);
      const isPlainMood = scene.scaleKey === 'major' || scene.scaleKey === 'natural_minor';
      if (mood && isPlainMood) out.push(tr('Mood: {v}', { v: tr(moodLabel(mood)) }));
      else out.push(tr('More scales: {v}', { v: tr(scaleLabel(scene.scaleKey)) }));
    }
    if (scene.tonalAxis === 'x') out.push(tr('Tonal Axis: X (in Advanced)'));
  }

  out.push(
    scene.timbres.length > 1
      ? tr('Timbres: {v}', { v: scene.timbres.map((t) => TIMBRE_LABELS[t]).join(' + ') })
      : tr('Timbre: {v}', { v: TIMBRE_LABELS[scene.timbres[0]] })
  );
  out.push(tr('Brush Size: {v}', { v: `${Math.round(scene.glowSize * 100)}%` }));
  out.push(tr('Trail/Reverb: {v}', { v: fmtSeconds(scene.trailDuration) }));
  out.push(tr('Echo Time: {v}', { v: tr(echoLabel(scene.echoTime)) }));
  return out;
}

/** What the pad is doing right now, in the terms a scene sets. */
export interface LiveSettings {
  tonal: boolean;
  rootPc: number | null;
  scaleKey: string | null;
  zoneScales: string[];
  timbres: Timbre[];
  tonalAxis: 'x' | 'y';
  glowSize: number;
  trailDuration: number;
  echoTime: number;
  color: HSLColor;
}

/** True while the pad still has exactly the settings the scene applied. */
export function sceneMatches(scene: Scene, live: LiveSettings): boolean {
  const same = (a: number, b: number) => Math.abs(a - b) < 0.001;
  if ((scene.mode === 'tonal') !== live.tonal) return false;
  if (!same(scene.glowSize, live.glowSize)) return false;
  if (!same(scene.trailDuration, live.trailDuration)) return false;
  if (!same(scene.echoTime, live.echoTime)) return false;
  if (scene.timbres.join(',') !== live.timbres.join(',')) return false;
  if (scene.color.h !== live.color.h || scene.color.s !== live.color.s || scene.color.l !== live.color.l) return false;
  if (scene.mode === 'tonal') {
    if (live.rootPc !== (scene.rootPc ?? 2)) return false;
    if ((scene.tonalAxis ?? 'y') !== live.tonalAxis) return false;
    const wanted = scene.zoneScales ?? (scene.zones ? zoneKeysOf(scene.zones) : []);
    if (wanted.join(',') !== live.zoneScales.join(',')) return false;
    if (!wanted.length && scene.scaleKey !== live.scaleKey) return false;
  }
  return true;
}

function zoneKeysOf(set: ScaleZoneSet): string[] {
  return [...SCALE_ZONE_SETS[set]];
}
