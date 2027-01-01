import { isMove, type Command, type Target } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import { FOODS, isFood, type ItemKind } from "../../sim/items/items";
import { knownCall, type HornCall } from "../../sim/wave/horn-calls";
import type { Player } from "../../sim/player/player";
import { waveSeconds } from "../../sim/wave/schedule";
import { SEAT_ROLES, seatName, type Seat } from "../../sim/player/scroll-order";
import type { Tile } from "../../sim/tile";
import { formatOf } from "../formats";
import { SCRIPT_HELPERS } from "../script-info";
import type { CommandLog, ScriptedGame } from "./scripted-game";

/**
 * Returns the source of a script for the seat that sends the logged clicks on the same ticks, which the Scripts view
 * can add. It plays the replay, which must click the same, to name dropped items by kind, relative to the call where it
 * can.
 */
export function scriptSource(replay: ScriptedGame, seat: Seat, log: CommandLog): string {
  const { game } = replay;
  const { options } = game;
  const player = replay.playerOf(seat)!;
  const lastTick = Math.max(0, ...log.keys());
  const body: string[] = [];
  const defender = seat === "defender";
  while (game.ticks < lastTick) {
    const clicks = clicksFor(game, player, defender, log.get(game.ticks + 1) ?? []);
    if (clicks.length > 0) {
      if (game.ticks > 0) {
        body.push(`yield* d.waitUntilTime(${waveSeconds(game.ticks).toFixed(1)});`);
      }
      body.push(`yield* d.send(${clicks.join(", ")});`);
    }
    replay.tick();
  }
  const movements = game.runners.freeMovements().map((movement) => movement || "-");
  const name = seatName(replay.scrollOrder, seat);
  const helper = SCRIPT_HELPERS[SEAT_ROLES[seat]];
  const imports = body.some((line) => line.includes("tile(")) ? `${helper}, tile` : helper;
  return [
    `import { ${imports} } from "ba-sim";`,
    ``,
    `// the ${name}'s clicks as recorded on wave ${options.wave} with seed ${options.seed}, where runners moved ${movements.join(", ")}`,
    `export default ${helper}({`,
    `  id: ${JSON.stringify(`recorded-w${options.wave}-${options.seed}-${name.replaceAll(" ", "-")}`)},`,
    `  name: ${JSON.stringify(`Recorded ${name}, seed ${options.seed}`)},`,
    `  role: ${JSON.stringify(SEAT_ROLES[seat])},`,
    `  waves: [${options.wave}],`,
    `  formats: [${JSON.stringify(formatOf(replay.scrollOrder).format)}],`,
    ...(defender && options.bonesKit === true ? [`  bonesKit: true,`] : []),
    `  *run(d) {`,
    ...body.map((line) => `    ${line}`),
    `  },`,
    `});`,
    ``,
  ].join("\n");
}

interface Drops {
  readonly kind: ItemKind;
  count: number;
}

// leaves out clicks with no effect: examines, a busy player's but the run toggle and prayers, and walks a later click
// replaces
function clicksFor(game: Game, player: Player, defender: boolean, commands: readonly Command[]): string[] {
  const naming: Naming = { defender, heard: knownCall(game, player) };
  const lastMove = commands.map(isMove).lastIndexOf(true);
  const kept = commands.filter((command, i) =>
    command.type === "examine"
      ? false
      : player.activity === null
        ? command.type !== "walk" || i === lastMove
        : command.type === "toggle-run" || command.type === "prayer",
  );
  // drops of the same kind in a row join into one
  const parts: (string | Drops)[] = [];
  for (const command of kept) {
    if (command.type === "use-item") {
      parts.push(useSource(player, command));
      continue;
    }
    if (isItemOp(command)) {
      parts.push(itemOpSource(player, command));
      continue;
    }
    if (command.type !== "drop") {
      parts.push(clickSource(naming, command));
      continue;
    }
    const kind = player.inventory.slots[command.slot] ?? null;
    const last = parts.at(-1);
    if (kind === null) {
      continue;
    } else if (typeof last === "object" && last.kind === kind) {
      last.count++;
    } else {
      parts.push({ kind, count: 1 });
    }
  }
  return parts.map((part) => (typeof part === "string" ? part : dropSource(naming, part)));
}

// names the items, since slots shift as the inventory changes
function useSource(player: Player, { from, to }: Extract<Command, { type: "use-item" }>): string {
  const used = player.inventory.slots[from];
  const on = player.inventory.slots[to];
  return used && on
    ? `...d.clicks.use(${JSON.stringify(used)}, ${JSON.stringify(on)})`
    : literalSource({ type: "use-item", from, to });
}

type ItemOp = Extract<
  Command,
  { type: "destroy" | "alch" | "read" | "feel" | "drink" | "study" | "preach" | "scan" | "pet-rock" }
>;
// each item op's click method
const ITEM_OPS: Readonly<Partial<Record<Command["type"], string>>> = {
  destroy: "destroy",
  alch: "alch",
  read: "read",
  feel: "feel",
  drink: "drink",
  study: "study",
  preach: "preach",
  scan: "scan",
  "pet-rock": "petRock",
} satisfies Record<ItemOp["type"], string>;

function isItemOp(command: Command): command is ItemOp {
  return ITEM_OPS[command.type] !== undefined;
}

// names the item, since slots shift as the inventory changes
function itemOpSource(player: Player, command: ItemOp): string {
  const item = player.inventory.slots[command.slot];
  return item ? `...d.clicks.${ITEM_OPS[command.type]}(${itemOpArguments(command, item)})` : literalSource(command);
}

function itemOpArguments(command: ItemOp, item: ItemKind): string {
  const name = JSON.stringify(item);
  switch (command.type) {
    case "destroy":
      return `1, ${name}`;
    case "alch":
      return command.spell === "low" ? name : `${name}, "high"`;
    case "read":
    case "drink":
      return name;
    default:
      // only one item has the option
      return "";
  }
}

function dropSource(naming: Naming, { kind, count }: Drops): string {
  return `...d.clicks.drop(${count}, ${kindSource(naming, kind)})`;
}

// a ctrl-click wraps the plain one, e.g. d.clicks.ctrl(d.clicks.walk(tile(40, 33)))
function clickSource(naming: Naming, command: Exclude<Command, { type: "drop" }>): string {
  const source = plainClickSource(naming, command);
  return "ctrl" in command && command.ctrl ? `d.clicks.ctrl(${source})` : source;
}

function plainClickSource(naming: Naming, command: Exclude<Command, { type: "drop" }>): string {
  switch (command.type) {
    case "walk":
      return `d.clicks.walk(${tileSource(command.target)})`;
    case "interact":
      return targetSource(naming, command.target);
    case "emote":
      return `d.clicks.emote(${JSON.stringify(command.emote)})`;
    case "toggle-run":
      return "d.clicks.toggleRun()";
    case "prayer":
      return `d.clicks.prayer(${JSON.stringify(command.prayer)})`;
    case "empty-bag":
      return "d.clicks.emptyBag()";
    default:
      return interfaceSource(command);
  }
}

// clicks on an interface, e.g. the launcher's menu or the PIN pad
function interfaceSource(command: Command): string {
  switch (command.type) {
    case "rock-option":
      return `d.clicks.rockOption(${JSON.stringify(command.option)})`;
    case "continue":
      return "d.clicks.continueChat()";
    case "bond-pouch":
      return "d.clicks.bondPouch()";
    case "enter-pin":
      return `d.clicks.enterPin(${JSON.stringify(command.pin)})`;
    case "fire":
      return `d.clicks.fire("${command.egg}", "${command.at}")`;
    case "close-launcher":
      return "d.clicks.closeLauncher()";
    case "confirm-destroy":
      return `d.clicks.confirmDestroy(${command.yes ? "" : "false"})`;
    case "close-interface":
      return "d.clicks.closeInterface()";
    default:
      return callSource(command);
  }
}

// calls to teammates, by horn or in chat
function callSource(command: Command): string {
  switch (command.type) {
    case "tell":
      return `d.clicks.tell(${JSON.stringify(command.call)})`;
    case "chat":
      return `d.clicks.chat(${JSON.stringify(command.text)}${command.channel === "friends" ? "" : ', "public"'})`;
    default:
      return combatSource(command);
  }
}

function combatSource(command: Command): string {
  switch (command.type) {
    case "toggle-spec":
      return "d.clicks.toggleSpec()";
    case "attack-style":
      return `d.clicks.attackStyle(${command.button})`;
    default:
      return literalSource(command);
  }
}

// a command with no click helper, written out as an object, e.g. { type: "swap", from: 1, to: 2 }
function literalSource(command: Command): string {
  const fields = Object.entries(command).map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
  return `{ ${fields.join(", ")} }`;
}

function targetSource(naming: Naming, target: Target): string {
  switch (target.kind) {
    case "ground-item":
      return `d.clicks.take(${tileSource(target.tile)}, ${kindSource(naming, target.item)})`;
    case "dispenser":
    case "healer-dispenser":
      return target.take === undefined ? "d.clicks.stock()" : `d.clicks.takeFood("${target.take}")`;
    case "healer":
      return `d.clicks.feed(${target.id}, "${target.food}")`;
    case "trap":
      return target.trap === "east" ? "d.clicks.repair()" : `d.clicks.repair("west")`;
    case "use":
      return `{ type: "interact", target: ${JSON.stringify(target)} }`;
    case "scenery":
      return `d.clicks.scenery(${tileSource(target.tile)}, "${target.op}")`;
    case "cast":
      return `d.clicks.cast(${JSON.stringify(target.npc)}, "${target.spell}")`;
    default:
      return collectorObjectSource(target);
  }
}

function collectorObjectSource(
  target: Extract<Target, { kind: "launcher" | "hopper" | "converter" | "attacker-dispenser" | "attack" }>,
): string {
  switch (target.kind) {
    case "launcher":
      return `d.clicks.openLauncher(${tileSource(target.tile)})`;
    case "hopper":
      return `d.clicks.loadHopper(${tileSource(target.tile)})`;
    case "converter":
      return "d.clicks.convertEggs()";
    case "attacker-dispenser":
      return "d.clicks.takeArrows()";
    case "attack":
      return `d.clicks.attack(${JSON.stringify({ kind: target.npc, id: target.id })})`;
  }
}

/** What names a defender's food: the call they know from the healer, if any. */
interface Naming {
  readonly defender: boolean;
  readonly heard: HornCall | null;
}

// names a defender's food by the heard call when it matches it or the defender API's bad food, so the script works for
// other calls
function kindSource({ defender, heard }: Naming, kind: ItemKind): string {
  if (!defender || heard === null || !isFood(kind)) {
    return JSON.stringify(kind);
  }
  if (kind === heard) {
    return "(yield* d.hearCall())";
  }
  return kind === FOODS.find((food) => food !== heard) ? "d.badFood" : JSON.stringify(kind);
}

function tileSource({ x, y }: Tile): string {
  return `tile(${x}, ${y})`;
}
