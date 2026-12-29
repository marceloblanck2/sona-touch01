// The Trail stepper goes in multiples of 0.6 s (0.6, 1.2, 1.8 ... 7.8): small steps on a 3-6-9 grid.
const UNIT = 0.6;
const MAX = 13; // 13 x 0.6 = 7.8 s

/** The next value of the grid above or below, from any trail length. 0 means off. */
export function stepTrail(seconds: number, direction: 1 | -1): number {
  const at = seconds / UNIT;
  const next = direction > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1;
  return Math.round(Math.max(0, Math.min(MAX, next)) * UNIT * 10) / 10;
}
