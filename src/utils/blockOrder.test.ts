import { describe, it, expect } from 'vitest';
import { blockOrder, moveToTop, BlockId } from './blockOrder';

const sorted = (recent: BlockId[], tonal = false) =>
  (['timbre', 'scenes', 'mode', 'color', 'levels', 'advanced'] as BlockId[]).sort(
    (a, b) => blockOrder(recent, a, tonal) - blockOrder(recent, b, tonal),
  );

describe('block order', () => {
  it('starts in the usual order', () => {
    expect(sorted([])).toEqual(['timbre', 'scenes', 'mode', 'color', 'levels', 'advanced']);
    expect(sorted([], true)).toEqual(['timbre', 'scenes', 'mode', 'levels', 'color', 'advanced']);
  });
  it('puts the newest on top, keeping the earlier ones next', () => {
    const recent = moveToTop(moveToTop([], 'levels'), 'scenes');
    expect(sorted(recent).slice(0, 3)).toEqual(['scenes', 'levels', 'timbre']);
    expect(sorted(moveToTop(recent, 'levels'))[0]).toBe('levels');
  });
});
