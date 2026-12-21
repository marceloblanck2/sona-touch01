// SØNA Pad v2 - Color Utilities for Synesthetic Sound Transformation

import { PHI, BASE_FREQUENCY } from './constants';

export interface HSLColor {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

export interface RGBColor {
  r: number;
  g: number;
  b: number;
}

// Convert hex to HSL
export function hexToHSL(hex: string): HSLColor {
  const rgb = hexToRGB(hex);
  return rgbToHSL(rgb);
}

// Convert hex to RGB
export function hexToRGB(hex: string): RGBColor {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return { r: 0, g: 0, b: 0 };
  
  return {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16),
  };
}

// Convert RGB to HSL
export function rgbToHSL(rgb: RGBColor): HSLColor {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

// Convert HSL to hex
export function hslToHex(hsl: HSLColor): string {
  const h = hsl.h / 360;
  const s = hsl.s / 100;
  const l = hsl.l / 100;

  let r, g, b;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }

  const toHex = (x: number) => {
    const hex = Math.round(x * 255).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  };

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// Color to audio parameters (pseudo-synesthesia)
export interface SynestheticParams {
  frequency: number;      // Base frequency influenced by hue
  harmonicDensity: number; // Saturation → richness (0-1)
  filterBrightness: number; // Lightness → filter openness (0-1)
  warmth: number;          // Color temperature (0-1)
}

export function colorToAudioParams(color: HSLColor): SynestheticParams {
  // Normalize hue to 0-1
  const hueNormalized = color.h / 360;
  
  // Frequency: Base 432Hz modified by hue using Golden Ratio
  // Creates a full octave range across the color wheel
  const frequency = BASE_FREQUENCY * (1 + hueNormalized * (PHI - 1));
  
  // Harmonic density from saturation
  const harmonicDensity = color.s / 100;
  
  // Filter brightness from lightness
  const filterBrightness = color.l / 100;
  
  // Warmth: warm colors (red/orange/yellow) = high, cool colors (blue/green) = low
  const warmth = hueNormalized < 0.5 
    ? 1 - (hueNormalized * 2)  // Red to cyan
    : (hueNormalized - 0.5) * 2; // Cyan to red
  
  return {
    frequency,
    harmonicDensity,
    filterBrightness,
    warmth,
  };
}

// Get complementary color
export function getComplementary(hsl: HSLColor): HSLColor {
  return {
    h: (hsl.h + 180) % 360,
    s: hsl.s,
    l: hsl.l,
  };
}

// Get analogous colors
export function getAnalogous(hsl: HSLColor): [HSLColor, HSLColor] {
  return [
    { h: (hsl.h + 30) % 360, s: hsl.s, l: hsl.l },
    { h: (hsl.h - 30 + 360) % 360, s: hsl.s, l: hsl.l },
  ];
}

// Determine color mood for AI preset naming
export function getColorMood(hsl: HSLColor): 'warm' | 'cool' | 'vibrant' | 'dark' | 'neutral' {
  if (hsl.s < 20) return 'neutral';
  if (hsl.l < 30) return 'dark';
  if (hsl.s > 70 && hsl.l > 50) return 'vibrant';
  
  // Warm: reds, oranges, yellows (0-60, 300-360)
  if (hsl.h < 60 || hsl.h > 300) return 'warm';
  
  return 'cool';
}

// Update CSS custom properties with synesthetic color
export function applySynthColor(color: HSLColor) {
  const root = document.documentElement;
  root.style.setProperty('--synth-hue', color.h.toString());
  root.style.setProperty('--synth-saturation', `${color.s}%`);
  root.style.setProperty('--synth-lightness', `${color.l}%`);
}

// ============================================================
// SYNESTHETIC FEEDBACK: Sound → Color (GSI Parametric Mapping)
// ============================================================
// These functions derive visual properties FROM audio state,
// implementing the GSI principle that what you see IS what you hear.
// Frequency → Hue, Amplitude → Brightness, Intensity → Saturation

// Convert a frequency (Hz) to a hue (0-360)
// Inverse of the colorToAudioParams frequency mapping
// Maps the audible range to the full color wheel
export function frequencyToHue(
  freq: number,
  hueStart = 0,    // default: red
  hueEnd = 270     // default: violet
): number {
  // Relative perceptual mapping: position in field defines color.
  // hueStart = color at lowest note, hueEnd = color at highest note.
  // Each preset defines its own color arc — same gesture, different emotional identity.
  const minFreq = BASE_FREQUENCY * 0.25; // 108 Hz
  const maxFreq = BASE_FREQUENCY * 4.0;  // 1728 Hz
  const clamped = Math.max(minFreq, Math.min(maxFreq, freq));
  const norm = Math.log2(clamped / minFreq) / Math.log2(maxFreq / minFreq);
  // Interpolate between hueStart and hueEnd (allows reverse arcs e.g. blue→green)
  return hueStart + norm * (hueEnd - hueStart);
}

// Convert audio state to a complete HSL color
// freq: current frequency in Hz
// amplitude: 0-1 output level → lightness
// intensity: 0-1 vowel morphing intensity → saturation
/**
 * Colour of a note: a short stretch of the wheel (PALETTE_ARC degrees) centred on a base colour.
 * The colour goes out and back across 24 semitones (two octaves), so it repeats every two octaves
 * without any jump. The note `referenceMidi` (the tonic) sits exactly on `centerHue`; the colour
 * drifts up to half the arc above it and half the arc below it.
 * `midi` may be fractional (a glissando passes through every colour in between).
 */
export const PALETTE_ARC = 90;
export const PALETTE_SPAN_SEMITONES = 24;

export function paletteHue(midi: number, referenceMidi: number, centerHue: number, arc: number = PALETTE_ARC): number {
  const span = PALETTE_SPAN_SEMITONES;
  const pos = (((midi - referenceMidi) % span) + span) % span;
  const u = (pos / span + 0.25) % 1;           // shifted so the tonic is the middle of the stretch
  const outAndBack = 1 - Math.abs(2 * u - 1);  // 0..1..0, 0.5 at the tonic
  const hue = centerHue - arc / 2 + outAndBack * arc;
  return ((hue % 360) + 360) % 360;
}

/** Base colour of each tonic: C red, D orange, E yellow, F green, G cyan, A blue, B violet; sharps in between. */
const TONIC_HUES = [0, 15, 30, 45, 60, 120, 150, 180, 210, 240, 260, 280];

export function tonicHue(rootMidi: number): number {
  const pc = ((Math.round(rootMidi) % 12) + 12) % 12;
  return TONIC_HUES[pc];
}

/** Free mode: the same stretch for a frequency (432 tuning, A4 = 432), centred on the picked colour. */
export function frequencyToPitchHue(freq: number, centerHue: number = 38): number {
  const midi = 69 + 12 * Math.log2(Math.max(freq, 1) / BASE_FREQUENCY);
  return paletteHue(midi, 60, centerHue);
}

export function audioToColor(
  freq: number,
  amplitude: number,
  intensity: number,
  hueStart = 0,
  hueEnd = 270
): HSLColor {
  return {
    h: frequencyToHue(freq, hueStart, hueEnd),
    s: Math.round(40 + intensity * 60),  // 40-100% saturation
    l: Math.round(35 + amplitude * 50),  // 35-85% lightness
  };
}
