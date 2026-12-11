const roadArrows = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export const isRoadArrow = (code: string) => roadArrows.has(code);

/** The same axes drive prediction and the authoritative input packet. */
export function movementAxes(keys: ReadonlySet<string>, driving: boolean) {
  const held = (key: string, arrow: string) => Number(keys.has(key) || (driving && keys.has(arrow)));
  return {
    forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
    right: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
  };
}
