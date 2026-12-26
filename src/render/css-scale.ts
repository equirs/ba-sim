/** Returns how many page pixels each of the element's own pixels covers, e.g. 1.5 while Stretched Mode scales it up. */
export function cssScale(element: HTMLElement): { x: number; y: number } {
  const { width, height } = element.getBoundingClientRect();
  return { x: sideScale(width, element.offsetWidth), y: sideScale(height, element.offsetHeight) };
}

/** Returns the scale of one side. The unscaled side is rounded, so a difference under a pixel isn't a scale. */
export function sideScale(shown: number, unscaled: number): number {
  return unscaled === 0 || Math.abs(shown - unscaled) < 1 ? 1 : shown / unscaled;
}

/**
 * Returns the canvas pixels per CSS pixel that keep the element sharp on screen, which is the screen's ratio times its
 * CSS scale. With it, the 3D view draws at Stretched Mode's full size like RuneLite's GPU plugin.
 */
export function sharpPixelRatio(element: HTMLElement): number {
  const { x, y } = cssScale(element);
  return (window.devicePixelRatio || 1) * Math.max(x, y);
}

/**
 * Returns the canvas pixels per CSS pixel for pixel art that Stretched Mode scales up, like RuneLite's GPU plugin's
 * Hybrid UI scaling. Each art pixel draws as a whole block, and the browser's smoothing shrinks the blocks to the
 * stretched size, blending only their edges. Unscaled, it's the screen's ratio.
 */
export function blockPixelRatio(element: HTMLElement): number {
  const screen = window.devicePixelRatio || 1;
  const { x, y } = cssScale(element);
  const scale = Math.max(x, y);
  return scale > 1 ? Math.ceil(screen * scale) : screen;
}
