import { describe, it, expect } from 'vitest';
import { SCENES } from './scenes';
import { SCALE_CHOICES } from '../audio/scales/MUSICAL_PRESETS';
import { ECHO } from '../utils/constants';

describe('scenes', () => {
  it('have unique ids and names', () => {
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(SCENES.length);
    expect(new Set(SCENES.map((s) => s.name)).size).toBe(SCENES.length);
  });

  it('tonal scenes have a tonic and either one scale or scale zones, never both', () => {
    for (const scene of SCENES.filter((s) => s.mode === 'tonal')) {
      expect(scene.rootPc).toBeGreaterThanOrEqual(0);
      expect(scene.rootPc).toBeLessThan(12);
      expect(!!scene.scaleKey).not.toBe(!!scene.zones);
      if (scene.scaleKey) expect(SCALE_CHOICES.some((c) => c.key === scene.scaleKey)).toBe(true);
    }
  });

  it('free scenes carry no scale', () => {
    for (const scene of SCENES.filter((s) => s.mode === 'free')) {
      expect(scene.scaleKey).toBeUndefined();
      expect(scene.zones).toBeUndefined();
    }
  });

  it('keep every value inside what the controls can show', () => {
    for (const s of SCENES) {
      expect(s.glowSize).toBeGreaterThanOrEqual(0.3);
      expect(s.glowSize).toBeLessThanOrEqual(3);
      expect(s.trailDuration).toBeGreaterThanOrEqual(0.5);
      expect(s.trailDuration).toBeLessThanOrEqual(8);
      expect(s.echoTime === 0 || (s.echoTime >= ECHO.TIME_MIN && s.echoTime <= ECHO.TIME_MAX)).toBe(true);
      expect(['pure', 'light', 'heavy', 'perc']).toContain(s.timbre);
    }
  });

  it('show a mix: free and tonal, with and without zones', () => {
    expect(SCENES.some((s) => s.mode === 'free')).toBe(true);
    expect(SCENES.some((s) => s.zones === 'major')).toBe(true);
    expect(SCENES.some((s) => s.zones === 'minor')).toBe(true);
    expect(SCENES.some((s) => s.scaleKey)).toBe(true);
  });
});
