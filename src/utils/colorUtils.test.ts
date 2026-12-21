import { describe, it, expect } from 'vitest';
import {
  hexToRGB,
  hexToHSL,
  rgbToHSL,
  hslToHex,
  colorToAudioParams,
  getComplementary,
  getAnalogous,
  getColorMood,
  frequencyToHue,
  audioToColor,
  pitchLightnessOffset,
  PITCH_LIGHTNESS_LOW,
  PITCH_LIGHTNESS_HIGH,
  pitchClassHue,
  frequencyToPitchHue,
  tonalPaletteHue,
  TONAL_HUE_ARC,
  FREE_HUE_ARC,
} from './colorUtils';
import { PHI, BASE_FREQUENCY } from './constants';

describe('hexToRGB', () => {
  it('parses a hex string with #', () => {
    expect(hexToRGB('#ff0000')).toEqual({ r: 255, g: 0, b: 0 });
  });

  it('parses a hex string without #', () => {
    expect(hexToRGB('00ff00')).toEqual({ r: 0, g: 255, b: 0 });
  });

  it('parses uppercase hex', () => {
    expect(hexToRGB('#0000FF')).toEqual({ r: 0, g: 0, b: 255 });
  });

  it('falls back to black for an invalid hex string', () => {
    expect(hexToRGB('not-a-color')).toEqual({ r: 0, g: 0, b: 0 });
  });
});

describe('rgbToHSL / hexToHSL', () => {
  it('converts pure red', () => {
    expect(hexToHSL('#ff0000')).toEqual({ h: 0, s: 100, l: 50 });
  });

  it('converts pure green', () => {
    expect(hexToHSL('#00ff00')).toEqual({ h: 120, s: 100, l: 50 });
  });

  it('converts pure blue', () => {
    expect(hexToHSL('#0000ff')).toEqual({ h: 240, s: 100, l: 50 });
  });

  it('converts white (no hue/saturation, full lightness)', () => {
    expect(hexToHSL('#ffffff')).toEqual({ h: 0, s: 0, l: 100 });
  });

  it('converts black (no hue/saturation, zero lightness)', () => {
    expect(hexToHSL('#000000')).toEqual({ h: 0, s: 0, l: 0 });
  });

  it('converts a neutral gray (zero saturation)', () => {
    const hsl = rgbToHSL({ r: 128, g: 128, b: 128 });
    expect(hsl.s).toBe(0);
    expect(hsl.l).toBe(50);
  });
});

describe('hslToHex', () => {
  it('round-trips pure red through hexToHSL -> hslToHex', () => {
    expect(hslToHex(hexToHSL('#ff0000'))).toBe('#ff0000');
  });

  it('round-trips pure green through hexToHSL -> hslToHex', () => {
    expect(hslToHex(hexToHSL('#00ff00'))).toBe('#00ff00');
  });

  it('round-trips pure blue through hexToHSL -> hslToHex', () => {
    expect(hslToHex(hexToHSL('#0000ff'))).toBe('#0000ff');
  });

  it('round-trips gray through hexToHSL -> hslToHex', () => {
    expect(hslToHex(hexToHSL('#808080'))).toBe('#808080');
  });
});

describe('colorToAudioParams (color -> sound mapping)', () => {
  it('maps hue 0 to the base 432 Hz frequency', () => {
    const params = colorToAudioParams({ h: 0, s: 50, l: 50 });
    expect(params.frequency).toBeCloseTo(BASE_FREQUENCY, 10);
  });

  it('maps hue 360 to 432 Hz scaled by the golden ratio', () => {
    const params = colorToAudioParams({ h: 360, s: 50, l: 50 });
    expect(params.frequency).toBeCloseTo(BASE_FREQUENCY * PHI, 10);
  });

  it('derives harmonicDensity from saturation and filterBrightness from lightness', () => {
    const params = colorToAudioParams({ h: 0, s: 80, l: 20 });
    expect(params.harmonicDensity).toBeCloseTo(0.8, 10);
    expect(params.filterBrightness).toBeCloseTo(0.2, 10);
  });

  it('warmth is maximal at hue 0 (red), zero at hue 180 (cyan), maximal again at hue 360 (red)', () => {
    expect(colorToAudioParams({ h: 0, s: 50, l: 50 }).warmth).toBeCloseTo(1, 10);
    expect(colorToAudioParams({ h: 180, s: 50, l: 50 }).warmth).toBeCloseTo(0, 10);
    expect(colorToAudioParams({ h: 360, s: 50, l: 50 }).warmth).toBeCloseTo(1, 10);
  });
});

describe('getComplementary', () => {
  it('rotates hue by 180 degrees and preserves s/l', () => {
    expect(getComplementary({ h: 90, s: 60, l: 40 })).toEqual({ h: 270, s: 60, l: 40 });
  });

  it('wraps correctly past 360', () => {
    expect(getComplementary({ h: 270, s: 60, l: 40 })).toEqual({ h: 90, s: 60, l: 40 });
  });
});

describe('getAnalogous', () => {
  it('wraps the +30 side past 360', () => {
    const [plus30] = getAnalogous({ h: 350, s: 50, l: 50 });
    expect(plus30.h).toBe(20);
  });

  it('wraps the -30 side below 0', () => {
    const [, minus30] = getAnalogous({ h: 10, s: 50, l: 50 });
    expect(minus30.h).toBe(340);
  });
});

describe('getColorMood boundary behavior', () => {
  it('s < 20 is neutral; s === 20 exactly is NOT neutral (strict <)', () => {
    expect(getColorMood({ h: 100, s: 19, l: 50 })).toBe('neutral');
    expect(getColorMood({ h: 100, s: 20, l: 50 })).not.toBe('neutral');
  });

  it('l < 30 is dark; l === 30 exactly is NOT dark (strict <)', () => {
    expect(getColorMood({ h: 100, s: 50, l: 29 })).toBe('dark');
    expect(getColorMood({ h: 100, s: 50, l: 30 })).not.toBe('dark');
  });

  it('vibrant requires s > 70 AND l > 50 strictly; s === 70 falls through to cool/warm', () => {
    expect(getColorMood({ h: 100, s: 71, l: 51 })).toBe('vibrant');
    expect(getColorMood({ h: 100, s: 70, l: 51 })).not.toBe('vibrant');
  });

  it('warm is h < 60 or h > 300; h === 60 and h === 300 exactly fall through to cool', () => {
    expect(getColorMood({ h: 59, s: 50, l: 50 })).toBe('warm');
    expect(getColorMood({ h: 301, s: 50, l: 50 })).toBe('warm');
    expect(getColorMood({ h: 60, s: 50, l: 50 })).toBe('cool');
    expect(getColorMood({ h: 300, s: 50, l: 50 })).toBe('cool');
  });
});

describe('frequencyToHue (sound -> color mapping)', () => {
  // Real min/max used by the code: BASE_FREQUENCY * 0.25 = 108 Hz and
  // BASE_FREQUENCY * 4 = 1728 Hz (two octaves below/above 432 Hz A4).
  const minFreq = BASE_FREQUENCY * 0.25;
  const maxFreq = BASE_FREQUENCY * 4;

  it('maps the minimum frequency (108 Hz) to hueStart', () => {
    expect(frequencyToHue(minFreq, 0, 270)).toBeCloseTo(0, 10);
  });

  it('maps the maximum frequency (1728 Hz) to hueEnd', () => {
    expect(frequencyToHue(maxFreq, 0, 270)).toBeCloseTo(270, 10);
  });

  it('clamps frequencies below the minimum to hueStart', () => {
    expect(frequencyToHue(20, 0, 270)).toBeCloseTo(frequencyToHue(minFreq, 0, 270), 10);
  });

  it('clamps frequencies above the maximum to hueEnd', () => {
    expect(frequencyToHue(5000, 0, 270)).toBeCloseTo(frequencyToHue(maxFreq, 0, 270), 10);
  });

  it('supports a reversed arc when hueStart > hueEnd', () => {
    expect(frequencyToHue(minFreq, 270, 0)).toBeCloseTo(270, 10);
    expect(frequencyToHue(maxFreq, 270, 0)).toBeCloseTo(0, 10);
  });

  it('110 Hz and 880 Hz (spec values) fall strictly inside the code\'s real 108-1728 Hz window, so neither gets clamped', () => {
    const hue110 = frequencyToHue(110, 0, 270);
    const hue880 = frequencyToHue(880, 0, 270);
    expect(hue110).toBeGreaterThan(0);
    expect(hue110).toBeLessThan(270);
    expect(hue880).toBeGreaterThan(0);
    expect(hue880).toBeLessThan(270);
  });
});

describe('audioToColor', () => {
  it('maps intensity 0 -> 1 to saturation 40 -> 100', () => {
    expect(audioToColor(432, 0, 0).s).toBe(40);
    expect(audioToColor(432, 0, 1).s).toBe(100);
  });

  it('lightness is the base level at the middle of the pitch range, whatever the loudness', () => {
    // 311.13 Hz is 1.5 octaves above 110 Hz, where the pitch lightness offset is 0
    expect(audioToColor(311.127, 0, 0).l).toBe(55);
    expect(audioToColor(311.127, 1, 0).l).toBe(55);
  });
});

describe('pitch hue: the colour belongs to the note', () => {
  it('La is blue, Re is orange, Fa is green, and each semitone steps 30 degrees', () => {
    expect(pitchClassHue(9)).toBe(240);
    expect(pitchClassHue(2)).toBe(30);
    expect(pitchClassHue(5)).toBe(120);
    expect(pitchClassHue(3) - pitchClassHue(2)).toBe(30);
  });

  it('the same note has the same colour in every octave', () => {
    expect(pitchClassHue(9 + 12)).toBe(pitchClassHue(9));
    expect(frequencyToPitchHue(216)).toBeCloseTo(frequencyToPitchHue(432)); // A3 = A4
    expect(frequencyToPitchHue(864)).toBeCloseTo(frequencyToPitchHue(432)); // A5 = A4
  });

  it('a glissando passes through the colours in between', () => {
    const semitoneUp = 432 * Math.pow(2, 1 / 12);
    // default centre 38: A4 is 0.5 of the way out (38), A#4 a third (8), and halfway between is 23
    expect(frequencyToPitchHue(432)).toBeCloseTo(38);
    expect(frequencyToPitchHue(semitoneUp)).toBeCloseTo(8);
    expect(frequencyToPitchHue(Math.sqrt(432 * semitoneUp))).toBeCloseTo(23);
  });
});

describe('pitch lightness', () => {
  it('is darker for low notes and lighter for high notes', () => {
    expect(pitchLightnessOffset(0)).toBeLessThan(0);
    expect(pitchLightnessOffset(1)).toBeGreaterThan(0);
    expect(pitchLightnessOffset(0.5)).toBeCloseTo(0, 5);
  });
  it('stays inside its range', () => {
    expect(pitchLightnessOffset(-3)).toBe(-PITCH_LIGHTNESS_LOW);
    expect(pitchLightnessOffset(9)).toBe(PITCH_LIGHTNESS_HIGH);
  });
  it('the bass goes darker than the treble goes lighter', () => {
    expect(-pitchLightnessOffset(0)).toBeGreaterThan(pitchLightnessOffset(1));
  });
  it('Livre: the same level is lighter at 880 Hz than at 110 Hz', () => {
    expect(audioToColor(880, 0.5, 0.5).l).toBeGreaterThan(audioToColor(110, 0.5, 0.5).l);
  });
});

describe('palettes: Tonal keeps to a narrow stretch, Free to a wider one', () => {
  it('the tonic has the colour of its own pitch class', () => {
    expect(tonalPaletteHue(62, 62)).toBe(pitchClassHue(2)); // D in D
    expect(tonalPaletteHue(74, 62)).toBe(pitchClassHue(2)); // D an octave up
  });
  it('a tonality covers less than TONAL_HUE_ARC degrees from its tonic', () => {
    for (const root of [60, 62, 69]) {
      for (let midi = root; midi < root + 12; midi++) {
        const d = (tonalPaletteHue(midi, root) - pitchClassHue(root) + 360) % 360;
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThan(TONAL_HUE_ARC);
      }
    }
  });
  it('a note climbs the stretch: higher above the tonic, further along the wheel', () => {
    const d = (m: number) => (tonalPaletteHue(m, 62) - pitchClassHue(2) + 360) % 360;
    expect(d(64)).toBeGreaterThan(d(63));
    expect(d(69)).toBeGreaterThan(d(64));
  });
  it('the same note has the same colour in every octave of a tonality', () => {
    expect(tonalPaletteHue(69, 62)).toBe(tonalPaletteHue(81, 62));
    expect(tonalPaletteHue(57, 62)).toBe(tonalPaletteHue(69, 62));
  });
  it('another tonality starts at its own colour', () => {
    expect(tonalPaletteHue(64, 64)).toBe(pitchClassHue(4)); // E in E
    expect(tonalPaletteHue(64, 64)).not.toBe(tonalPaletteHue(62, 62));
  });
  it('Free stays inside FREE_HUE_ARC and never jumps across an octave seam', () => {
    const center = 200;
    let prev = frequencyToPitchHue(100, center);
    let max = 0;
    for (let f = 100; f < 1800; f *= 1.002) {
      const h = frequencyToPitchHue(f, center);
      const d = (h - (center - FREE_HUE_ARC / 2) + 720) % 360;
      expect(d).toBeLessThanOrEqual(FREE_HUE_ARC + 1e-6);
      max = Math.max(max, Math.abs(h - prev));
      prev = h;
    }
    expect(max).toBeLessThan(5);
  });
  it('Free is centred on the colour the player picked', () => {
    // the palette goes from center-90 to center+90, so its middle is the picked colour
    const hues = [];
    for (let f = 100; f < 1800; f *= 1.01) hues.push(frequencyToPitchHue(f, 120));
    const dist = (a: number, b: number) => {
      const d = Math.abs(a - b) % 360;
      return Math.min(d, 360 - d);
    };
    expect(Math.min(...hues.map((h) => dist(h, 30)))).toBeLessThan(3);    // 120-90
    expect(Math.min(...hues.map((h) => dist(h, 210)))).toBeLessThan(3);   // 120+90
    // and nothing outside that stretch
    expect(Math.max(...hues.map((h) => dist(h, 120)))).toBeLessThanOrEqual(90 + 1e-6);
  });
});
