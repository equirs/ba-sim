const outlines = new WeakMap<ImageBitmap, Map<string, OffscreenCanvas>>();

/**
 * Returns a 1-pixel outline around the item's opaque pixels, like RuneLite's inventory highlights. It is 2 pixels
 * larger than the item each way, so it draws a pixel up and left of it.
 */
export function itemOutline(item: ImageBitmap, color: string): OffscreenCanvas {
  const byColor = outlines.get(item) ?? new Map<string, OffscreenCanvas>();
  outlines.set(item, byColor);
  let outline = byColor.get(color);
  if (outline === undefined) {
    outline = new OffscreenCanvas(item.width + 2, item.height + 2);
    const ctx = outline.getContext("2d")!;
    for (const [dx, dy] of [
      [0, 1],
      [2, 1],
      [1, 0],
      [1, 2],
    ] as const) {
      ctx.drawImage(item, dx, dy);
    }
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, outline.width, outline.height);
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(item, 1, 1);
    byColor.set(color, outline);
  }
  return outline;
}
