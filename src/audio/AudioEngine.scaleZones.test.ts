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
