import { ATTACK_STYLES, type AttackStyle } from "./calls";
import type { Game, Role } from "./game";
import type { EggItem, Food, ItemKind, PoisonFood } from "./items";
import type { Player } from "./player";

/** A call a horn tells a partner: the attacker's egg, the collector's style, the healer's food or the defender's poison. */
export type HornCall = EggItem | AttackStyle | Food | PoisonFood;

/** Each role's horn, the role that hears it, and its Tell options in the horn's menu order (from the cache). */
export const HORNS: Readonly<Record<Role, { horn: ItemKind; partner: Role; calls: readonly HornCall[] }>> = {
  attacker: { horn: "attacker-horn", partner: "collector", calls: ["red-egg", "green-egg", "blue-egg"] },
  collector: {
    horn: "collector-horn",
    partner: "attacker",
    calls: ["controlled", "accurate", "aggressive", "defensive"],
  },
  healer: { horn: "healer-horn", partner: "defender", calls: ["tofu", "crackers", "worms"] },
  defender: { horn: "horn", partner: "healer", calls: ["poisoned-tofu", "poisoned-worms", "poisoned-meat"] },
};

/**
 * What players told their partners by horn since the last call change, which their role interfaces show. A change
 * blanks them all (logs show "- - -" until the partner calls). Telling is all a call does: the wave's own calls decide
 * what is right.
 */
export class HornCalls {
  private readonly heard = new Map<Role, HornCall>();
  private readonly told = new Map<Player, HornCall>();

  /** Returns what the role last heard since the change, if anything. Both players of a doubled role hear it. */
  heardBy(role: Role): HornCall | null {
    return this.heard.get(role) ?? null;
  }

  /** Returns what the player last told since the change, if anything. */
  toldBy(player: Player): HornCall | null {
    return this.told.get(player) ?? null;
  }

  tell(caller: Role, player: Player, call: HornCall): void {
    this.heard.set(HORNS[caller].partner, call);
    this.told.set(player, call);
  }

  /** Blanks every call, as a call change does. */
  clear(): void {
    this.heard.clear();
    this.told.clear();
  }
}

/** Returns the call the role has to tell its partner now. */
export function callToTell(game: Game, role: Role): HornCall {
  switch (role) {
    case "attacker":
      return game.eggCall;
    case "collector":
      return game.attackCall;
    case "healer":
      return game.call;
    case "defender":
      return game.poisonCall;
  }
}

/** Tells the partner the call with the role's horn, which the player must hold and which must offer the call. */
export function tell(game: Game, player: Player, call: HornCall): void {
  const role = game.roleOf(player);
  if (role !== null && HORNS[role].calls.includes(call) && player.inventory.count(HORNS[role].horn) > 0) {
    game.horns.tell(role, player, call);
  }
}

export function isAttackStyle(call: HornCall): call is AttackStyle {
  return (ATTACK_STYLES as readonly string[]).includes(call);
}
