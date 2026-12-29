// SØNA Touch 01 — Musical Presets
// Preset ≠ escala. Preset = campo perceptual com comportamento próprio.
// A escala é apenas uma camada de coerência tonal.
//
// "O gesto navega um campo. O preset define como esse campo se comporta."

export type FieldVisibility = 'hidden' | 'subtle' | 'debug';

export interface TonalField {
  id: string;
  name: string;
  emotionalCharacter: string;

  // Tonal configuration
  rootMidi: number;       // MIDI note number (A4 = 69 = 432 Hz)
  octaves: number;        // how many octaves span the field
  scaleKey: string;       // key into SCALES (null entry = chromatic/free)
  glideTime: number;      // seconds for pitch transition

  // Color field — hue arc from lowest to highest note
  hueStart: number;  // hue at lowest note (0–360°)
  hueEnd: number;    // hue at highest note (0–360°)

  // Visual field mode
  visualMode: FieldVisibility;
}

export const MUSICAL_PRESETS: TonalField[] = [
  {
    id: 'tonal-free',
    name: 'Free — Chromatic',
    emotionalCharacter: 'free exploration, no tonal restriction',
    rootMidi: 57,
    octaves: 4,
    scaleKey: 'chromatic',
    glideTime: 0.03,
    hueStart: 0,    // vermelho
    hueEnd: 260,    // violeta
    visualMode: 'hidden',
  },
  // The three fields share the tonic (D4 = 288 Hz): only the colour of the scale
  // changes, so the difference can be heard.
  {
    id: 'tonal-d-major',
    name: 'D major — Open Clarity',
    emotionalCharacter: 'clareza, leveza, abertura',
    rootMidi: 62,
    octaves: 4,
    scaleKey: 'major',
    glideTime: 0.012,
    hueStart: 30,   // laranja
    hueEnd: 140,    // verde
    visualMode: 'hidden',
  },
  {
    id: 'tonal-d-minor',
    name: 'D minor — Diffuse Melancholy',
    emotionalCharacter: 'diffuse melancholy, introspection',
    rootMidi: 62,
    octaves: 4,
    scaleKey: 'natural_minor',
    glideTime: 0.012,
    hueStart: 260,  // violeta
    hueEnd: 180,    // ciano
    visualMode: 'hidden',
  },
  {
    id: 'tonal-d-harmonic',
    name: 'D harmonic minor — Ritual Tension',
    emotionalCharacter: 'ritual tension, drama, C# as the leading tone',
    rootMidi: 62,    // D4 = 288 Hz — alinhado ao range do engine
    octaves: 4,
    scaleKey: 'harmonic_minor',
    glideTime: 0.012,
    hueStart: 0,    // vermelho
    hueEnd: 300,    // magenta/violeta — tensão dramática
    visualMode: 'hidden',
  },
];

// ── Field built from a note (the 12) and a scale ─────────────────────────────
// What the two boxes in the interface choose. The fields above stay as they were.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface ScaleChoice {
  key: string;
  label: string;
  character: string;
  hueStart: number;
  hueEnd: number;
}

export const SCALE_CHOICES: ScaleChoice[] = [
  { key: 'major', label: 'Major', character: '7 notes, with a major third', hueStart: 30, hueEnd: 140 },
  { key: 'natural_minor', label: 'Minor', character: '7 notes, with a minor third', hueStart: 260, hueEnd: 180 },
  { key: 'harmonic_minor', label: 'Harmonic minor', character: 'minor, with the 7th note a half step higher', hueStart: 0, hueEnd: 300 },
  { key: 'major_pentatonic', label: 'Major pentatonic', character: '5 notes of the major scale, no half steps', hueStart: 40, hueEnd: 150 },
  { key: 'minor_pentatonic', label: 'Minor pentatonic', character: '5 notes of the minor scale, no half steps', hueStart: 250, hueEnd: 190 },
  { key: 'whole_tone', label: 'Whole tone', character: '6 notes, all a whole step apart', hueStart: 170, hueEnd: 300 },
  { key: 'chromatic_steps', label: 'Chromatic', character: 'all 12 notes, in half steps', hueStart: 0, hueEnd: 260 },
];

/** Notes run from Dó4 (MIDI 60) to Si4 (71), like the fields above that start at Ré4. */
export function buildTonalField(rootPc: number, scaleKey: string): TonalField {
  const choice = SCALE_CHOICES.find((item) => item.key === scaleKey) ?? SCALE_CHOICES[0];
  const pc = ((rootPc % 12) + 12) % 12;
  return {
    id: `tonal-${choice.key}-${pc}`,
    name: `${NOTE_NAMES[pc]} ${choice.label.toLowerCase()}`,
    emotionalCharacter: choice.character,
    rootMidi: 60 + pc,
    octaves: 4,
    scaleKey: choice.key,
    glideTime: 0.012,
    hueStart: choice.hueStart,
    hueEnd: choice.hueEnd,
    visualMode: 'hidden',
  };
}

/**
 * Scale zones come in two sets of four, so the player picks a colour of mood, not four scales:
 * major (bright) or minor (dark). From the most consonant to the most open, left to right.
 */
export const SCALE_ZONE_SETS = {
  major: ['major', 'major_pentatonic', 'whole_tone', 'chromatic_steps'],
  minor: ['natural_minor', 'minor_pentatonic', 'harmonic_minor', 'chromatic_steps'],
} as const;

export type ScaleZoneSet = keyof typeof SCALE_ZONE_SETS;

/** Zones from an explicit list of scale keys (2 to 4), all on the same tonic. */
export function buildScaleZoneFieldsFromKeys(rootPc: number, keys: readonly string[]): TonalField[] {
  return keys.map((key) => buildTonalField(rootPc, key));
}

export function buildScaleZoneFields(rootPc: number, set: ScaleZoneSet): TonalField[] {
  return SCALE_ZONE_SETS[set].map((key) => buildTonalField(rootPc, key));
}

/** Which set the zones belong to, or null when they are not one of the two sets. */
export function scaleZoneSetOf(fields: TonalField[]): ScaleZoneSet | null {
  // A set still counts when only its first zones are in use (for example a scene with three zones).
  const keys = fields.map((f) => f.scaleKey).join(',');
  for (const name of ['major', 'minor'] as const) {
    if (fields.length >= 2 && SCALE_ZONE_SETS[name].join(',').startsWith(keys)) return name;
  }
  return null;
}

/** Whether a scale feels major or minor. Whole tone and chromatic are neither, so they give null. */
export function scaleMoodOf(key: string): ScaleZoneSet | null {
  if (['major', 'major_pentatonic'].includes(key)) return 'major';
  if (['natural_minor', 'harmonic_minor', 'minor_pentatonic'].includes(key)) return 'minor';
  return null;
}
