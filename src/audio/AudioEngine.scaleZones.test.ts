import { describe, it, expect, beforeEach } from 'vitest';
import { AudioEngine } from './AudioEngine';
import { buildTonalField } from './scales/MUSICAL_PRESETS';

const fields = (...keys: string[]) => keys.map((k) => buildTonalField(2, k));

describe('scale zones', () => {
  let engine: AudioEngine;
  beforeEach(() => {
    engine = new AudioEngine();
    engine.setTonalField(buildTonalField(2, 'major'));
  });

  it('two to four scales split the pad, one scale per zone, same tonic', () => {
    engine.setScaleZones(fields('major', 'minor_pentatonic', 'whole_tone'));
    expect(engine.getScaleZones().map((f) => f.scaleKey)).toEqual(['major', 'minor_pentatonic', 'whole_tone']);
    expect(new Set(engine.getScaleZones().map((f) => f.rootMidi)).size).toBe(1);
  });

  it('keeps at most four zones', () => {
    engine.setScaleZones(fields('major', 'natural_minor', 'whole_tone', 'harmonic_minor', 'major_pentatonic'));
    expect(engine.getScaleZones()).toHaveLength(4);
  });

  it('fewer than two scales leaves the scale zones off', () => {
    engine.setScaleZones(fields('major'));
    expect(engine.getScaleZones()).toHaveLength(0);
  });

  it('the markers tell which zone each note belongs to', () => {
    engine.setScaleZones(fields('major', 'minor_pentatonic'));
    const markers = engine.getNoteMarkers();
    expect(markers.every((m) => m.zones === 2)).toBe(true);
    const zone0 = markers.filter((m) => m.zone === 0).length;
    const zone1 = markers.filter((m) => m.zone === 1).length;
    expect(zone0).toBeGreaterThan(zone1); // seven notes per octave against five
    expect(zone0 + zone1).toBe(markers.length);
  });

  it('timbre zones turn the scale zones off, keeping the first scale for the pad', () => {
    engine.setScaleZones(fields('minor_pentatonic', 'major'));
    engine.setZones(['light', 'heavy']);
    expect(engine.getScaleZones()).toHaveLength(0);
    expect(engine.getCurrentTonalField()?.scaleKey).toBe('minor_pentatonic');
    expect(engine.getNoteMarkers().every((m) => m.zone === undefined)).toBe(true);
  });

  it('scale zones leave a single timbre', () => {
    engine.setZones(['light', 'heavy']);
    engine.setScaleZones(fields('major', 'natural_minor'));
    expect(engine.getZones()).toEqual(['light']);
  });

  it('a single scale for the pad (or Free) turns the scale zones off', () => {
    engine.setScaleZones(fields('major', 'natural_minor'));
    engine.setTonalField(buildTonalField(2, 'major'));
    expect(engine.getScaleZones()).toHaveLength(0);
    engine.setScaleZones(fields('major', 'natural_minor'));
    engine.setTonalField(null);
    expect(engine.getScaleZones()).toHaveLength(0);
    expect(engine.getNoteMarkers()).toHaveLength(0);
  });
});

import { SCALE_ZONE_SETS, buildScaleZoneFields, scaleZoneSetOf } from './scales/MUSICAL_PRESETS';

describe('scale zone sets', () => {
  it('major and minor are four scales each, ending in chromatic', () => {
    expect(SCALE_ZONE_SETS.major).toEqual(['major', 'major_pentatonic', 'whole_tone', 'chromatic_steps']);
    expect(SCALE_ZONE_SETS.minor).toEqual(['natural_minor', 'minor_pentatonic', 'harmonic_minor', 'chromatic_steps']);
  });

  it('build four fields on the same tonic and recognise the set', () => {
    for (const set of ['major', 'minor'] as const) {
      const f = buildScaleZoneFields(7, set);
      expect(f).toHaveLength(4);
      expect(new Set(f.map((x) => x.rootMidi)).size).toBe(1);
      expect(f[0].rootMidi % 12).toBe(7);
      expect(scaleZoneSetOf(f)).toBe(set);
    }
    expect(scaleZoneSetOf([buildTonalField(2, 'major'), buildTonalField(2, 'whole_tone')])).toBeNull();
  });

  it('the engine plays all four, the chromatic one with every semitone', () => {
    const engine = new AudioEngine();
    engine.setScaleZones(buildScaleZoneFields(2, 'major'));
    const markers = engine.getNoteMarkers();
    const perZone = [0, 1, 2, 3].map((z) => markers.filter((m) => m.zone === z).length);
    expect(perZone[3]).toBeGreaterThan(perZone[0]); // chromatic has more notes than major
    expect(perZone[2]).toBeLessThan(perZone[0]); // whole tone has fewer than major
  });
});
