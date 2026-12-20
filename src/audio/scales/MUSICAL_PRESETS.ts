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
    name: 'Livre — Cromático',
    emotionalCharacter: 'exploração livre, sem restrição tonal',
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
    name: 'Ré maior — Clareza Aberta',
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
    name: 'Ré menor — Melancolia Difusa',
    emotionalCharacter: 'melancolia difusa, introspecção',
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
    name: 'Ré menor harmônica — Tensão Ritual',
    emotionalCharacter: 'tensão ritual, dramaticidade, C# como sensível',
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

export const NOTE_NAMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];

export interface ScaleChoice {
  key: string;
  label: string;
  character: string;
  hueStart: number;
  hueEnd: number;
}

export const SCALE_CHOICES: ScaleChoice[] = [
  { key: 'major', label: 'Maior', character: 'clareza, leveza, abertura', hueStart: 30, hueEnd: 140 },
  { key: 'natural_minor', label: 'Menor', character: 'melancolia difusa, introspecção', hueStart: 260, hueEnd: 180 },
  { key: 'harmonic_minor', label: 'Menor harmônica', character: 'tensão ritual, dramaticidade', hueStart: 0, hueEnd: 300 },
  { key: 'major_pentatonic', label: 'Pentatônica maior', character: 'aberta, simples, sem dissonância', hueStart: 40, hueEnd: 150 },
  { key: 'minor_pentatonic', label: 'Pentatônica menor', character: 'blues, introspecção sem atrito', hueStart: 250, hueEnd: 190 },
  { key: 'whole_tone', label: 'Tons inteiros', character: 'flutuante, sem resolução', hueStart: 170, hueEnd: 300 },
  { key: 'chromatic_steps', label: 'Cromática', character: 'todos os semitons, em degraus', hueStart: 0, hueEnd: 260 },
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
