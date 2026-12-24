import { fetchClientFile, fetchClientJson } from "../assets/client-files";
import {
  ARMOUR,
  ARROWS,
  BONES_KIT,
  FORCING_ITEMS,
  POTIONS,
  SKILLCAPES,
  STALL_ITEMS,
  STALL_SHIELDS,
  WEAPONS,
  type ItemKind,
} from "../sim/items/items";
import { MAX_COLLECTOR_LEVEL } from "../sim/cannon/collector-level";
import { arenaRegion } from "../sim/map/arenas";
import { BitmapFont, type FontExport, type GuiFont } from "./bitmap-font";
import { LAUNCHER_MODEL_LAYERS } from "./interfaces/egg-launcher-layout";
import { ALL_SPRITES, FRAMED_SPRITES } from "./sprites";
import { BOOSTED_SKILLS } from "./overlays/boosts";

/** The items the interface draws icons for. */
export const GUI_ITEMS: readonly ItemKind[] = [
  "horn",
  "healer-horn",
  "vial",
  "crackers",
  "tofu",
  "worms",
  "poisoned-tofu",
  "poisoned-worms",
  "poisoned-meat",
  "logs",
  "hammer",
  "red-egg",
  "green-egg",
  "blue-egg",
  "bullet-arrow",
  "field-arrow",
  "blunt-arrow",
  "barbed-arrow",
  "attacker-horn",
  "collector-horn",
  "collection-bag",
  ...WEAPONS,
  ...ARMOUR,
  ...BONES_KIT,
  ...FORCING_ITEMS,
  "locator-orb",
  ...SKILLCAPES,
  ...STALL_ITEMS,
  ...STALL_SHIELDS,
  ...Object.values(POTIONS).flat(),
  "empty-vial",
  "ba-scroll",
  "explorers-ring-4",
  "imcando-hammer",
  "pet-rock",
];
// the arenas of waves 1-9 and wave 10, whose minimaps the minimap export writes
const MINIMAP_REGIONS = [arenaRegion(1), arenaRegion(10)];
const FONT_IDS = { plain11: 494, plain12: 495, bold12: 496, quill8: 497, barbarian: 764, fairySmall: 647 } as const;
// model widgets as <group>-<child>: the egg launcher menu's (495) and the destroy confirm's Yes and No (584). The
// forcing items' are the scrawled note's paper (222), the stone tablet (748) and the scroll on its item box, and Nuff's
// certificate's front (123) and back (424)
export const WIDGET_MODELS = [
  ...LAUNCHER_MODEL_LAYERS.map((layer) => `495-${layer}`),
  "584-2",
  "584-4",
  "222-0",
  "123-0",
  "424-0",
  "748-1-46830",
  "193-1-item-27513",
];

// arrows show one to five arrows by stack size (their count objects)
const STACK_ICONS = 5;

export type FontName = keyof typeof FONT_IDS;
export type GuiFonts = Readonly<Record<FontName, GuiFont>>;

/** The client's interface sprites, inventory icons and fonts. */
export interface GuiAssets {
  /** Jagex's art from the game cache, or the plain stand-ins, which leave out the minimap, compass and XP orb. */
  readonly kind: "jagex" | "plain";
  readonly sprites: ReadonlyMap<number, ImageBitmap>;
  readonly items: Readonly<Record<ItemKind, ImageBitmap>>;
  /** The icons as the client draws an item selected with Use, in a white outline. */
  readonly selectedItems: Readonly<Record<ItemKind, ImageBitmap>>;
  /**
   * Icons for stacks of 2 or more by "<kind>-<count>", and for the bags of lower collector levels by
   * "collection-bag-<level>", with "-selected" for the selected outline.
   */
  readonly variantIcons: ReadonlyMap<string, ImageBitmap>;
  readonly frames: Readonly<Record<keyof typeof FRAMED_SPRITES, readonly ImageBitmap[]>>;
  /** Each region's ground as the minimap draws it, 4 pixels a tile with north up. */
  readonly minimaps: ReadonlyMap<number, ImageBitmap>;
  /** Model widgets by <group>-<child>, each drawn in place on a layer the size of its container. */
  readonly widgets: ReadonlyMap<string, ImageBitmap>;
  readonly fonts: GuiFonts;
  /** RuneLite's skill icons, by skill and by "<skill>-small", for those the export has. */
  readonly skillIcons: ReadonlyMap<string, ImageBitmap>;
}

/**
 * Loads the interface art GuiExport wrote from the game cache. Returns null when anything is missing, so the page keeps
 * its own panels.
 */
export async function loadGuiAssets(): Promise<GuiAssets | null> {
  try {
    const [sprites, items, selectedItems, variantIcons, frames, minimaps, widgets, fonts, skillIcons] =
      await Promise.all([
        Promise.all(ALL_SPRITES.map(async (id) => [id, await image(`sprite-${id}`)] as const)),
        Promise.all(GUI_ITEMS.map(async (kind) => [kind, await image(`item-${kind}`)] as const)),
        Promise.all(GUI_ITEMS.map(async (kind) => [kind, await image(`item-${kind}-selected`)] as const)),
        loadVariantIcons(),
        Promise.all(
          Object.entries(FRAMED_SPRITES).map(async ([name, [id, count]]) => {
            return [
              name,
              await Promise.all(Array.from({ length: count }, (_, frame) => image(`sprite-${id}-${frame}`))),
            ] as const;
          }),
        ),
        Promise.all(MINIMAP_REGIONS.map(async (region) => [region, await image(`minimap-${region}`)] as const)),
        Promise.all(WIDGET_MODELS.map(async (name) => [name, await image(`widget-${name}`)] as const)),
        Promise.all(Object.entries(FONT_IDS).map(async ([name, id]) => [name, await font(id)] as const)),
        loadSkillIcons(),
      ]);
    return {
      kind: "jagex",
      sprites: new Map(sprites),
      items: Object.fromEntries(items) as Record<ItemKind, ImageBitmap>,
      selectedItems: Object.fromEntries(selectedItems) as Record<ItemKind, ImageBitmap>,
      variantIcons,
      frames: Object.fromEntries(frames) as Record<keyof typeof FRAMED_SPRITES, ImageBitmap[]>,
      minimaps: new Map(minimaps),
      widgets: new Map(widgets),
      fonts: Object.fromEntries(fonts) as Record<FontName, BitmapFont>,
      skillIcons,
    };
  } catch {
    return null;
  }
}

/** Returns the item's icon for its stack size, e.g. three arrows for a stack of 3 and five for any more. */
export function itemIcon(assets: GuiAssets, kind: ItemKind, quantity: number, selected = false): ImageBitmap {
  return variantIcon(assets, kind, Math.min(quantity, STACK_ICONS), selected);
}

/** Returns the icon of an item in the inventory, where the collection bag's depends on the collector's level. */
export function inventoryIcon(
  assets: GuiAssets,
  kind: ItemKind,
  { quantity, collectorLevel }: { readonly quantity: number; readonly collectorLevel: number },
  selected = false,
): ImageBitmap {
  return kind === "collection-bag"
    ? variantIcon(assets, kind, collectorLevel, selected)
    : itemIcon(assets, kind, quantity, selected);
}

// the plain icon stands for a single item, the highest level's bag, and any variant the art lacks
function variantIcon(assets: GuiAssets, kind: ItemKind, variant: number, selected: boolean): ImageBitmap {
  const icon = assets.variantIcons.get(`${kind}-${variant}${selected ? "-selected" : ""}`);
  return icon ?? (selected ? assets.selectedItems[kind] : assets.items[kind]);
}

async function loadVariantIcons(): Promise<Map<string, ImageBitmap>> {
  const counts = Array.from({ length: STACK_ICONS - 1 }, (_, i) => i + 2);
  const stacks = ARROWS.flatMap((kind) => counts.map((count) => `${kind}-${count}`));
  const bags = Array.from({ length: MAX_COLLECTOR_LEVEL - 1 }, (_, i) => `collection-bag-${i + 1}`);
  const names = [...stacks, ...bags].flatMap((name) => [name, `${name}-selected`]);
  return new Map(await Promise.all(names.map(async (name) => [name, await image(`item-${name}`)] as const)));
}

// copied by hand from RuneLite's skill_icons and skill_icons_small resources, which are trimmed unlike the cache's
// sprites. A missing icon only leaves its boost without one.
async function loadSkillIcons(): Promise<Map<string, ImageBitmap>> {
  const names = BOOSTED_SKILLS.flatMap((skill) => [skill, `${skill}-small`]);
  const loaded = await Promise.all(
    names.map(async (name) => [name, await image(`runelite-skill-${name}`).catch(() => null)] as const),
  );
  return new Map(loaded.filter((entry): entry is readonly [string, ImageBitmap] => entry[1] !== null));
}

async function image(name: string): Promise<ImageBitmap> {
  const file = await fetchClientFile(`cache-gui/${name}.png`);
  if (file === null) {
    throw new Error(`no ${name}`);
  }
  return createImageBitmap(file);
}

async function font(id: number): Promise<BitmapFont> {
  const [atlas, glyphs] = await Promise.all([
    image(`font-${id}`),
    fetchClientJson<FontExport>(`cache-gui/font-${id}.json`),
  ]);
  if (glyphs === null) {
    throw new Error(`no font ${id}`);
  }
  return new BitmapFont(atlas, glyphs);
}
