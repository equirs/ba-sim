import { pixels } from "./bitmap-font";

/** The opacity of buttons the sim doesn't support, which also draw gray. */
export const UNSUPPORTED_ALPHA = 0.4;

// null while the copy is made
const grayed = new WeakMap<ImageBitmap, ImageBitmap | null>();

/**
 * Draws a gray copy of the image, or nothing for the frame or so it takes to make. The copy is kept, since a canvas
 * filter is too slow to run each frame. It's made from pixels for the same reason as the fonts' tints.
 */
export function drawGray(ctx: CanvasRenderingContext2D, image: ImageBitmap, x: number, y: number): void {
  const gray = grayed.get(image);
  if (gray === undefined) {
    grayed.set(image, null);
    void createImageBitmap(grayscale(pixels(image))).then((bitmap) => grayed.set(image, bitmap));
  } else if (gray !== null) {
    ctx.drawImage(gray, x, y);
  }
}

/** Turns the pixels gray by their luminance, as CSS's grayscale filter does, and returns them. */
export function grayscale(image: ImageData): ImageData {
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    data.fill(0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!, i, i + 3);
  }
  return image;
}
