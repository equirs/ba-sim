import { type ItemKind } from "../sim/items";
import { BitmapFont, type FontExport } from "./bitmap-font";
import { ALL_SPRITES, CROSS_SPRITE } from "./sprites";

const ITEMS: readonly ItemKind[] = ["horn", "crackers", "tofu", "worms", "logs", "hammer"];
const CROSS_FRAMES = 8;
// cache font ids
const FONT_IDS = { plain11: 494, plain12: 495, bold12: 496, barbarian: 764 } as const;

export type GuiFonts = Record<keyof typeof FONT_IDS, BitmapFont>;

/** The client's interface sprites, inventory icons and fonts. */
export interface GuiAssets {
  readonly sprites: ReadonlyMap<number, ImageBitmap>;
  readonly items: Readonly<Record<ItemKind, ImageBitmap>>;
  /** The click cross's yellow frames, then its red ones. */
  readonly cross: readonly ImageBitmap[];
  readonly fonts: GuiFonts;
}

/**
 * Loads what dev/cache-export's GuiExport wrote from the local game cache, on the dev server only, since it is
 * Jagex's art. Returns null when anything is missing, so the page keeps its own panels.
 */
export async function loadGuiAssets(): Promise<GuiAssets | null> {
  if (!import.meta.env.DEV) {
    return null;
  }
  try {
    const [sprites, items, cross, fonts] = await Promise.all([
      Promise.all(ALL_SPRITES.map(async (id) => [id, await image(`sprite-${id}`)] as const)),
      Promise.all(ITEMS.map(async (kind) => [kind, await image(`item-${kind}`)] as const)),
      Promise.all(Array.from({ length: CROSS_FRAMES }, (_, frame) => image(`sprite-${CROSS_SPRITE}-${frame}`))),
      Promise.all(Object.entries(FONT_IDS).map(async ([name, id]) => [name, await font(id)] as const)),
    ]);
    return {
      sprites: new Map(sprites),
      items: Object.fromEntries(items) as Record<ItemKind, ImageBitmap>,
      cross,
      fonts: Object.fromEntries(fonts) as GuiFonts,
    };
  } catch {
    return null;
  }
}

async function image(name: string): Promise<ImageBitmap> {
  const response = await fetch(`dev/cache-gui/${name}.png`);
  if (!response.ok) {
    throw new Error(`no ${name}`);
  }
  return createImageBitmap(await response.blob());
}

async function font(id: number): Promise<BitmapFont> {
  const [atlas, response] = await Promise.all([image(`font-${id}`), fetch(`dev/cache-gui/font-${id}.json`)]);
  if (!response.ok) {
    throw new Error(`no font ${id}`);
  }
  return new BitmapFont(atlas, (await response.json()) as FontExport);
}
