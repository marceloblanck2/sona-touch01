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
      expect([scene.scaleKey, scene.zones, scene.zoneScales].filter(Boolean)).toHaveLength(1);
      if (scene.zoneScales) {
        expect(scene.zoneScales.length).toBeGreaterThanOrEqual(2);
        expect(scene.zoneScales.length).toBeLessThanOrEqual(4);
        for (const k of scene.zoneScales) expect(SCALE_CHOICES.some((c) => c.key === k)).toBe(true);
      }
      if (scene.scaleKey) expect(SCALE_CHOICES.some((c) => c.key === scene.scaleKey)).toBe(true);
    }
  });

  it('free scenes carry no scale', () => {
    for (const scene of SCENES.filter((s) => s.mode === 'free')) {
      expect(scene.scaleKey).toBeUndefined();
      expect(scene.zones).toBeUndefined();
      expect(scene.zoneScales).toBeUndefined();
    }
  });

  it('use the X axis for notes only on a single scale', () => {
    for (const s of SCENES.filter((x) => x.tonalAxis === 'x')) {
      expect(s.mode).toBe('tonal');
      expect(s.scaleKey).toBeTruthy();
      expect(s.timbres).toHaveLength(1);
    }
    expect(SCENES.some((s) => s.tonalAxis === 'x')).toBe(true);
  });

  it('keep every value inside what the controls can show', () => {
    for (const s of SCENES) {
      expect(s.glowSize).toBeGreaterThanOrEqual(0.3);
      expect(s.glowSize).toBeLessThanOrEqual(3);
      expect(s.trailDuration).toBeGreaterThanOrEqual(0.5);
      expect(s.trailDuration).toBeLessThanOrEqual(8);
      expect(s.echoTime === 0 || (s.echoTime >= ECHO.TIME_MIN && s.echoTime <= ECHO.TIME_MAX)).toBe(true);
      expect(s.timbres.length).toBeGreaterThanOrEqual(1);
      expect(s.timbres.length).toBeLessThanOrEqual(4);
      for (const t of s.timbres) expect(['pure', 'light', 'heavy', 'perc']).toContain(t);
      // timbre zones and scale zones are exclusive
      if (s.timbres.length > 1) expect(s.mode).toBe('free');
    }
  });

  it('show a mix: free and tonal, with and without zones', () => {
    expect(SCENES.some((s) => s.mode === 'free')).toBe(true);
    expect(SCENES.some((s) => s.zoneScales?.length === 3)).toBe(true);
    expect(SCENES.some((s) => s.timbres.length > 1)).toBe(true);
    expect(SCENES.some((s) => s.zones === 'minor')).toBe(true);
    expect(SCENES.some((s) => s.scaleKey)).toBe(true);
  });
});

import { sceneRecipe, sceneMatches, type LiveSettings } from './scenes';

describe('scene recipe and matching', () => {
  const liveOf = (s: (typeof SCENES)[number]): LiveSettings => ({
    tonal: s.mode === 'tonal',
    rootPc: s.mode === 'tonal' ? (s.rootPc ?? 2) : null,
    scaleKey: s.scaleKey ?? null,
    zoneScales: s.zoneScales ?? (s.zones === 'major' ? ['major', 'major_pentatonic', 'whole_tone', 'chromatic_steps'] : s.zones === 'minor' ? ['natural_minor', 'minor_pentatonic', 'harmonic_minor', 'chromatic_steps'] : []),
    timbres: s.timbres,
    tonalAxis: s.tonalAxis ?? 'y',
    glowSize: s.glowSize,
    trailDuration: s.trailDuration,
    echoTime: s.echoTime,
    color: s.color,
  });

  it('every scene lists mode, timbre, size, trail and echo with the panel names', () => {
    for (const s of SCENES) {
      const r = sceneRecipe(s).join(' | ');
      expect(r).toMatch(/Mode: (Tonal|Free)/);
      expect(r).toMatch(/Timbres?: /);
      expect(r).toMatch(/Brush Size: \d+%/);
      expect(r).toMatch(/Trail\/Reverb: [\d.]+s/);
      expect(r).toMatch(/Echo Time: (Off|[\d.]+s)/);
    }
  });

  it('names the key, mood and the X axis where they apply', () => {
    const bells = sceneRecipe(SCENES.find((s) => s.id === 'bells')!).join(' | ');
    expect(bells).toContain('Key: A');
    expect(bells).toMatch(/More scales: Minor pentatonic/i);
    expect(bells).toContain('Tonal Axis: X');
    const dark = sceneRecipe(SCENES.find((s) => s.id === 'dark-minor')!).join(' | ');
    expect(dark).toContain('Split the pad in 4 scales: On');
    expect(dark).toContain('Mood: Minor');
    const bright = sceneRecipe(SCENES.find((s) => s.id === 'bright-day')!).join(' | ');
    expect(bright).toContain('3 zones');
  });

  it('matches while untouched and stops matching after any change', () => {
    for (const s of SCENES) {
      const live = liveOf(s);
      expect(sceneMatches(s, live)).toBe(true);
      expect(sceneMatches(s, { ...live, glowSize: live.glowSize + 0.15 })).toBe(false);
      expect(sceneMatches(s, { ...live, echoTime: live.echoTime === 0 ? 0.5 : 0 })).toBe(false);
      expect(sceneMatches(s, { ...live, timbres: ['pure', 'heavy'] })).toBe(false);
    }
  });
});
