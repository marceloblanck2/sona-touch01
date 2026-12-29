/** Full app: the block of controls used last goes to the top of the panel, right under the pad. */
export type BlockId = 'timbre' | 'scenes' | 'mode' | 'color' | 'levels' | 'advanced';

export const moveToTop = (recent: BlockId[], block: BlockId): BlockId[] =>
  recent[0] === block ? recent : [block, ...recent.filter((b) => b !== block)];

/** CSS `order`: used blocks first, newest on top; the others keep their usual place. */
export function blockOrder(recent: BlockId[], block: BlockId, isTonal = false): number {
  const at = recent.indexOf(block);
  if (at >= 0) return at - 10;
  // in Tonal the colour only tints the background, so it sits under the levels
  const usual: BlockId[] = isTonal
    ? ['timbre', 'scenes', 'mode', 'levels', 'color', 'advanced']
    : ['timbre', 'scenes', 'mode', 'color', 'levels', 'advanced'];
  return usual.indexOf(block);
}
