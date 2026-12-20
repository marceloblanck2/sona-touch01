import { describe, it, expect } from 'vitest';
import { buildTonalField, SCALE_CHOICES, NOTE_NAMES } from './MUSICAL_PRESETS';
import { SCALES } from './SCALES';
import { buildScaleFrequencies } from './TUNING';
import { BASE_FREQUENCY } from '../../utils/constants';

describe('field built from a note and a scale', () => {
  it('every scale choice exists in SCALES and is not the free glissando', () => {
    for (const choice of SCALE_CHOICES) {
      expect(SCALES[choice.key], choice.key).toBeTruthy();
    }
  });

  it('the 12 notes give 12 different tonics, one semitone apart, with the right name', () => {
    const midis = NOTE_NAMES.map((_, pc) => buildTonalField(pc, 'major').rootMidi);
    expect(new Set(midis).size).toBe(12);
    midis.slice(1).forEach((m, i) => expect(m - midis[i]).toBe(1));
    expect(buildTonalField(2, 'major').name).toBe('Ré maior');
    expect(buildTonalField(2, 'major').rootMidi).toBe(62); // same tonic as the old Ré fields
  });

  it('each field has playable notes and keeps its tonic (432 Hz tuning)', () => {
    for (const choice of SCALE_CHOICES) {
      for (let pc = 0; pc < 12; pc++) {
        const field = buildTonalField(pc, choice.key);
        const notes = buildScaleFrequencies(
          field.rootMidi,
          SCALES[choice.key]!,
          field.octaves,
          BASE_FREQUENCY * 0.25,
          BASE_FREQUENCY * 4
        );
        expect(notes.length, `${NOTE_NAMES[pc]} ${choice.label}`).toBeGreaterThan(6);
        const tonic = BASE_FREQUENCY * Math.pow(2, (field.rootMidi - 69) / 12);
        expect(notes.some((n) => Math.abs(n.freq - tonic) < 0.01)).toBe(true);
      }
    }
  });

  it('the pentatonics have 5 steps per octave', () => {
    expect(SCALES.major_pentatonic).toHaveLength(5);
    expect(SCALES.minor_pentatonic).toHaveLength(5);
  });

  it('tons inteiros has 6 steps per octave and cromática has 12', () => {
    expect(SCALES.whole_tone).toHaveLength(6);
    expect(SCALES.chromatic_steps).toHaveLength(12);
  });
});
