// The reverb is one shared bus whose size follows the trail length.
import { describe, it, expect } from 'vitest';
import { AudioEngine } from './AudioEngine';

describe('reverb size follows the trail', () => {
  it('a longer trail gives an equal or longer room', () => {
    let prev = 0;
    for (let t = 0.5; t <= 8; t += 0.35) {
      const size = AudioEngine.reverbSizeForTrail(t);
      expect(size).toBeGreaterThanOrEqual(prev);
      prev = size;
    }
  });

  it('stays between half a second and four seconds, in half-second steps', () => {
    expect(AudioEngine.reverbSizeForTrail(0.5)).toBe(0.5);
    expect(AudioEngine.reverbSizeForTrail(8)).toBe(4);
    for (const t of [0.5, 1.2, 3, 5.7, 8]) {
      const size = AudioEngine.reverbSizeForTrail(t);
      expect(size).toBeGreaterThanOrEqual(0.5);
      expect(size).toBeLessThanOrEqual(4);
      expect(size * 2).toBeCloseTo(Math.round(size * 2));
    }
  });

  it('the default trail (3 s) gives a room of about two seconds', () => {
    expect(AudioEngine.reverbSizeForTrail(3)).toBe(2);
  });
});
