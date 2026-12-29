import { describe, it, expect } from 'vitest';
import { stepTrail } from './trailSteps';

describe('trail steps', () => {
  it('climbs in 0.6 s from off to 9 s', () => {
    const seen = [0];
    while (stepTrail(seen[seen.length - 1], 1) !== seen[seen.length - 1]) seen.push(stepTrail(seen[seen.length - 1], 1));
    expect(seen.slice(0, 5)).toEqual([0, 0.6, 1.2, 1.8, 2.4]);
    expect(seen[seen.length - 1]).toBe(9);
    expect(seen).toHaveLength(16);
  });

  it('moves a value from a scene to the neighbouring step, and turns off below 0.6', () => {
    expect(stepTrail(2.5, 1)).toBe(3);
    expect(stepTrail(2.5, -1)).toBe(2.4);
    expect(stepTrail(0.6, -1)).toBe(0);
  });
});
