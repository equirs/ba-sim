import {
  Converter,
  DeclarationReflection,
  JSX,
  PageEvent,
  ReflectionKind,
  type Application,
  type Context,
  type Reflection,
} from "typedoc";
import type { Tile } from "../sim/tile";
import { ARENA_WAVES, arenaImage, type ArenaWave } from "./arena-image";
import { addOverview } from "./overview";
import { categoryMap, closeUpMap } from "./tile-maps";
import { isTile, valueText } from "./value-text";

// the packages of tiles, with the arena each is on
const TILE_MODULES: Readonly<Record<string, ArenaWave>> = { "ba-sim/tiles": 1, "ba-sim/tiles/w10": 10 };
/** Returns the arenas' images, by their path in the docs. */
export function arenaImages(): Readonly<Record<string, string>> {
  return Object.fromEntries(ARENA_WAVES.map((wave) => [imagePath(wave), arenaImage(wave)]));
}

function imagePath(wave: ArenaWave): string {
  return `assets/arena-w${wave}.svg`;
}

const MODULES = import.meta.glob<Readonly<Record<string, unknown>>>(
  ["../sim/scripting/module/{index,tiles}.ts", "../sim/scripting/module/{tiles,utils}/*.ts"],
  { eager: true },
);

/** Adds the overview, shows the values of the API's constants, and draws its tiles on the arena. */
export function load(app: Application): void {
  app.converter.on(Converter.EVENT_RESOLVE_END, ({ project }: Context) => {
    addOverview(project);
    for (const constant of project.getReflectionsByKind(ReflectionKind.Variable)) {
      showValue(constant as DeclarationReflection);
    }
  });
  app.renderer.on(PageEvent.BEGIN, ({ model }: PageEvent) => {
    if (model instanceof DeclarationReflection && model.name in TILE_MODULES) {
      drawCategories(app, model);
    }
  });
  app.renderer.hooks.on("content.end", ({ page: { model } }) => {
    const at = model instanceof DeclarationReflection ? valueOf(model) : undefined;
    return JSX.createElement(JSX.Raw, {
      html: isTile(at) ? closeUpMap(at, arenaUrl(app, model, TILE_MODULES[model.parent!.name] ?? 1)) : "",
    });
  });
}

// TypeDoc only prints literals, and dots for any other value
function showValue(constant: DeclarationReflection): void {
  const text = valueText(valueOf(constant));
  if (constant.defaultValue === "..." && text !== null) {
    constant.defaultValue = text;
  }
}

function drawCategories(app: Application, module: DeclarationReflection): void {
  for (const category of module.categories ?? []) {
    const tiles = category.children.map((child) => ({
      name: child.name,
      at: valueOf(child) as Tile,
      url: app.renderer.router!.relativeUrl(module, child),
    }));
    category.description = [
      { kind: "text", text: categoryMap(tiles, arenaUrl(app, module, TILE_MODULES[module.name]!)) },
    ];
  }
}

function arenaUrl(app: Application, page: Reflection, wave: ArenaWave): string {
  return app.renderer.router!.baseRelativeUrl(page, imagePath(wave));
}

function valueOf({ name, parent }: Reflection): unknown {
  const file = parent?.name.replace(/^ba-sim\/?/, "") || "index";
  return MODULES[`../sim/scripting/module/${file}.ts`]?.[name];
}
