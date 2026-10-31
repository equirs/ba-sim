const outlines = new WeakMap<ImageBitmap, OffscreenCanvas>();

/**
 * Returns a 1-pixel outline around the item's opaque pixels, like RuneLite's inventory highlights. It is 2 pixels
 * larger than the item each way, so it draws a pixel up and left of it.
 */
export function itemOutline(item: ImageBitmap, color: string): OffscreenCanvas {
  let outline = outlines.get(item);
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
    outlines.set(item, outline);
  }
  return outline;
}
