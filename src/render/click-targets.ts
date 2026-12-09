import {
  ATTACKER_DISPENSER_OBJECT,
  COLLECTOR_CONVERTER,
  DEFENDER_DISPENSER_OBJECT,
  HEALER_DISPENSER_OBJECT,
} from "../sim/arena-layout";
import type { Target } from "../sim/commands/commands";
import type { Game } from "../sim/game";
import { Healer } from "../sim/penance/healers/healer";
import { npcMenuOrder } from "./npc-stacks";
import type { Player } from "../sim/player/player";
import type { Runner } from "../sim/penance/runners/runner";
import { sameTile, type Tile } from "../sim/tile";
import { sceneObjectOf, sceneryAt, sceneryCovering, type Scenery } from "../sim/map/scenery";
import type { ClickTarget } from "./view";

/** Returns the targets on a tile, for views that pick by tile rather than by model. */
export function tileTargets(game: Game, t: Tile, player: Player): ClickTarget[] {
  const targets = npcTargets(npcMenuOrder(game.npcOrder(player)).filter((npc) => sameTile(t, npc.position)));
  if (game.layout.eggLaunchers.some((launcher) => sameTile(t, launcher))) {
    targets.push({ kind: "egg-launcher", tile: t });
  }
  if (game.layout.eggHoppers.some((hopper) => sameTile(t, hopper))) {
    targets.push({ kind: "egg-hopper", tile: t });
  }
  if (sameTile(t, COLLECTOR_CONVERTER)) {
    targets.push({ kind: "converter" });
  }
  if (sameTile(t, ATTACKER_DISPENSER_OBJECT)) {
    targets.push({ kind: "attacker-dispenser" });
  }
  for (const group of Object.values(game.combat)) {
    const here = group.list.filter((npc) => !npc.dying && sameTile(t, npc.position));
    targets.push(...here.map(({ kind, id }) => ({ kind, id })));
  }
  game.participants.forEach(({ player }, index) => {
    if (sameTile(t, player.position)) {
      targets.push({ kind: "player", index });
    }
  });
  if (game.ground.seenAt(t, player, game.ticks).length > 0) {
    targets.push({ kind: "ground-items", tile: t });
  }
  if (sameTile(t, DEFENDER_DISPENSER_OBJECT)) {
    targets.push({ kind: "dispenser" });
  }
  if (sameTile(t, HEALER_DISPENSER_OBJECT)) {
    targets.push({ kind: "healer-dispenser" });
  }
  for (const trap of ["east", "west"] as const) {
    if (sameTile(t, game.traps[trap].tile)) {
      targets.push({ kind: "trap", trap });
    }
  }
  const scenery = sceneryCovering(game.layout.scenery, t);
  if (scenery !== undefined) {
    targets.push(sceneObjectOf(scenery));
  }
  return targets;
}

/** Returns the click target that operates a command's target, e.g. the pile holding a ground item. */
export function clickTargetOf(target: Target, scenery: readonly Scenery[]): ClickTarget | null {
  if (target.kind === "cast") {
    return { kind: target.npc.kind, id: target.npc.id };
  }
  if (target.kind !== "scenery") {
    return placedClickTarget(target);
  }
  const object = sceneryAt(scenery, target.tile);
  return object === undefined ? null : sceneObjectOf(object);
}

function placedClickTarget(target: Exclude<Target, { kind: "scenery" | "cast" }>): ClickTarget {
  switch (target.kind) {
    case "ground-item":
      return { kind: "ground-items", tile: target.tile };
    case "dispenser":
      return { kind: "dispenser" };
    case "healer-dispenser":
      return { kind: "healer-dispenser" };
    case "healer":
      return { kind: "healer", id: target.id };
    case "launcher":
      return { kind: "egg-launcher", tile: target.tile };
    case "hopper":
      return { kind: "egg-hopper", tile: target.tile };
    case "converter":
    case "attacker-dispenser":
      return target;
    case "attack":
      return { kind: target.npc, id: target.id };
    case "use":
      return target.on.kind === "ground-item" ? { kind: "ground-items", tile: target.on.tile } : target.on;
    default:
      return target;
  }
}

/** Returns the menu lines for NPCs, leaving out dying ones, which take no clicks. */
export function npcTargets(npcs: readonly (Runner | Healer)[]): ClickTarget[] {
  return npcs
    .filter((npc) => !npc.dying)
    .map((npc) => ({ kind: npc instanceof Healer ? "healer" : "runner", id: npc.id }) as const);
}
