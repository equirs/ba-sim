import type { Command, Target } from "../commands";
import { Game, type GameOptions } from "../game";
import { FOODS, isFood, type ItemKind } from "../items";
import { waveSeconds } from "../schedule";
import type { Tile } from "../tile";
import type { CommandLog, RecordedTeammate } from "./scripted-game";

/**
 * Returns the source of a defender script that sends the logged clicks on the same ticks, for a file in
 * src/strategies. It replays the wave to name dropped items by kind, relative to the call where it can.
 */
export function scriptSource(options: GameOptions, log: CommandLog, teammates: readonly RecordedTeammate[] = []): string {
  const game = new Game(options, { takeCommands: (played) => [...(log.get(played.ticks) ?? [])] });
  for (const { start, role, scroller, commands } of teammates) {
    game.addPlayer(start, role, { takeCommands: (played) => [...(commands.get(played.ticks) ?? [])] }, scroller);
  }
  const lastTick = Math.max(0, ...log.keys());
  const body: string[] = [];
  while (game.ticks < lastTick) {
    const clicks = clicksFor(game, log.get(game.ticks + 1) ?? []);
    if (clicks.length > 0) {
      if (game.ticks > 0) {
        body.push(`yield* d.waitUntilTime(${waveSeconds(game.ticks).toFixed(1)});`);
      }
      body.push(`yield* d.send(${clicks.join(", ")});`);
    }
    game.tick();
  }
  const movements = game.runners.freeMovements().map((movement) => movement || "-");
  return [
    `import type { DefenderScript } from "../sim/scripting/script";`,
    `import { tile } from "../sim/tile";`,
    ``,
    `/** Clicks as recorded on wave ${options.wave} with seed ${options.seed}, where runners moved ${movements.join(", ")}. */`,
    `export const recordedWave${options.wave}: DefenderScript = function* (d) {`,
    ...body.map((line) => `  ${line}`),
    `};`,
    ``,
  ].join("\n");
}

interface Drops {
  readonly kind: ItemKind;
  count: number;
}

// leaves out clicks with no effect: a busy player's, but the run toggle, and walks a later click in the tick replaces
function clicksFor(game: Game, commands: readonly Command[]): string[] {
  const { defender } = game;
  const moves = (command: Command) => command.type === "walk" || command.type === "interact";
  const lastMove = commands.map(moves).lastIndexOf(true);
  const kept = commands.filter((command, i) =>
    defender.activity === null ? command.type !== "walk" || i === lastMove : command.type === "toggle-run",
  );
  // drops of the same kind in a row join into one
  const parts: (string | Drops)[] = [];
  for (const command of kept) {
    if (command.type !== "drop") {
      parts.push(clickSource(game, command));
      continue;
    }
    const kind = defender.inventory.slots[command.slot] ?? null;
    const last = parts.at(-1);
    if (kind === null) {
      continue;
    } else if (typeof last === "object" && last.kind === kind) {
      last.count++;
    } else {
      parts.push({ kind, count: 1 });
    }
  }
  return parts.map((part) => (typeof part === "string" ? part : dropSource(game, part)));
}

function dropSource(game: Game, { kind, count }: Drops): string {
  return `...d.clicks.drop(${kindSource(game, kind)}${count === 1 ? "" : `, ${count}`})`;
}

function clickSource(game: Game, command: Exclude<Command, { type: "drop" }>): string {
  switch (command.type) {
    case "walk":
      return `d.clicks.walk(${tileSource(command.target)})`;
    case "interact":
      return targetSource(game, command.target);
    case "emote":
      return "d.clicks.emote()";
    case "stall":
      return `d.clicks.stall(${JSON.stringify(command.stall)})`;
    case "toggle-run":
      return "d.clicks.toggleRun()";
    case "destroy":
      return `{ type: "destroy", slot: ${command.slot} }`;
    case "swap":
      return `{ type: "swap", from: ${command.from}, to: ${command.to} }`;
  }
}

function targetSource(game: Game, target: Target): string {
  switch (target.kind) {
    case "ground-item":
      return `d.clicks.take(${tileSource(target.tile)}, ${kindSource(game, target.item)})`;
    case "dispenser":
      return "d.clicks.stock()";
    case "trap":
      return target.trap === "east" ? "d.clicks.repair()" : `d.clicks.repair("west")`;
  }
}

// names food by the call when it matches the call or the script API's bad food, so the script works for other calls
function kindSource(game: Game, kind: ItemKind): string {
  if (kind === game.call) {
    return "d.call";
  }
  if (isFood(kind) && kind === FOODS.find((food) => food !== game.call)) {
    return "d.badFood";
  }
  return JSON.stringify(kind);
}

function tileSource({ x, y }: Tile): string {
  return `tile(${x}, ${y})`;
}
