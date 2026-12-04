import { Color, SRGBColorSpace } from "three";
import { hslToRgb } from "../../osrs/jagex-color";

/** Converts the client's packed HSL colors to display colors at a brightness setting, as the client does. */
export class ClientColors {
  private readonly cache = new Map<number, Color>();

  constructor(readonly brightness: number) {}

  /** Returns the color of a packed HSL value, which only its low 16 bits make up. */
  color(hsl: number): Color {
    const packed = hsl & 0xffff;
    let color = this.cache.get(packed);
    if (color === undefined) {
      const rgb = hslToRgb(packed, this.brightness);
      color = new Color().setRGB(
        ((rgb >> 16) & 255) / 255,
        ((rgb >> 8) & 255) / 255,
        (rgb & 255) / 255,
        SRGBColorSpace,
      );
      this.cache.set(packed, color);
    }
    return color;
  }
}
