import type { Command, Target } from "../../sim/commands/commands";
import { landsNextTick } from "../../sim/commands/interactions";
import type { Game, Role } from "../../sim/game";
import { ARROWS, FOODS, POISON_FOODS, type ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";

/** When a seat makes the wave's first call: as its role's players do, or as soon as it can. */
export type FirstCall = "role" | "asap";

// from wave 4 on, the defender holds the horn's menu open from the last wave, so the healer can stock for two calls
const DEFENDER_CALLS_FIRST_FROM = 4;

/**
 * Returns whether the seat is still to make the wave's first call before any other click. An insta's tick 0 has no
 * call yet, so a defender can click then (a step toward the dispenser).
 */
export function holdsForFirstCall(game: Game, player: Player, role: Role): boolean {
  return (
    role === "defender" &&
    game.options.wave >= DEFENDER_CALLS_FIRST_FROM &&
    game.callsStarted &&
    game.callChangedOn === 0 &&
    game.horns.toldBy(player) === null
  );
}

// operating these keeps the player busy from the tick it lands
const BUSYING: readonly Target["kind"][] = ["trap", "converter"];

/**
 * Returns whether the player is too busy for a horn call on the next tick, e.g. repairing the trap, shooting or
 * stalling, or about to start a repair. The game ignores the click then.
 */
export function busyNextTick(game: Game, player: Player): boolean {
  const { activity, interaction } = player;
  return (
    activity !== null || (interaction !== null && BUSYING.includes(interaction.kind) && landsNextTick(game, player))
  );
}

/** A seat whose call is owed, and the clicks its script sends this tick. */
export interface Caller {
  readonly player: Player;
  readonly role: Role;
  readonly sent: readonly Command[];
  readonly first: FirstCall;
}

/**
 * Returns whether the seat's owed call goes out with the clicks it sends this tick. After a call change, calls go out
 * at once, except an attacker's, which waits for a tick with no click and no attack due, and a healer's, which waits
 * out a feed.
 */
export function callGoesOut(game: Game, caller: Caller): boolean {
  const { player, role } = caller;
  if (game.callChangedOn === 0) {
    return firstCallGoesOut(game, caller);
  }
  return role === "attacker" ? free(caller) && !attackDue(game, player) : role !== "healer" || !feeding(player);
}

// the first comes after stocking (healers, and defenders before wave 4), after arrows (attackers) or right after the
// first click (collectors)
function firstCallGoesOut(game: Game, caller: Caller): boolean {
  const { player, role, first } = caller;
  if (first === "asap") {
    return true;
  }
  switch (role) {
    case "defender":
      return game.options.wave >= DEFENDER_CALLS_FIRST_FROM || (free(caller) && holds(player, FOODS));
    case "collector":
      return free(caller);
    case "attacker":
      return holds(player, ARROWS) && free(caller) && !attackDue(game, player);
    case "healer":
      return free(caller) && holds(player, POISON_FOODS);
  }
}

// typing costs no click
function free({ sent }: Caller): boolean {
  return sent.every(({ type }) => type === "chat");
}

function holds(player: Player, kinds: readonly ItemKind[]): boolean {
  return kinds.some((kind) => player.inventory.count(kind) > 0 || player.equipment.get("ammo")?.kind === kind);
}

// an attack or gear switch due on the next tick
function attackDue(game: Game, player: Player): boolean {
  return player.interaction?.kind === "attack" && player.attackReadyOn <= game.ticks + 1;
}

function feeding(player: Player): boolean {
  return player.interaction?.kind === "healer";
}
