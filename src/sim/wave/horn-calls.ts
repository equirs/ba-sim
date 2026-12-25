import { ATTACK_STYLES, type AttackStyle } from "./calls";
import type { Game, Role } from "../game";
import type { EggItem, Food, ItemKind, PoisonFood } from "../items/items";
import type { Player } from "../player/player";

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
 * blanks them all ("- - -" until the partner calls). Telling is all a call does: the wave's own calls decide what is
 * right.
 */
export class HornCalls {
  private readonly heard = new Map<Role, HornCall>();
  private readonly told = new Map<Player, HornCall>();
  // what each role heard before the last change
  private readonly heardBefore = new Map<Role, HornCall>();
  // the calls each player ruled out by trying items since the change
  private readonly triedOut = new Map<Player, Set<HornCall>>();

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

  /**
   * Notes that the player tried an item of one of the calls, e.g. fed a poisoned food. A right one rules out the other
   * calls, and a wrong one itself.
   */
  tryOut(player: Player, tried: HornCall, right: HornCall, calls: readonly HornCall[]): void {
    const out = this.triedOut.get(player) ?? new Set();
    calls.filter((call) => (call === tried) !== (tried === right)).forEach((call) => out.add(call));
    this.triedOut.set(player, out);
  }

  /** Returns the calls the player's current one can't be: the one their role heard last, and the ones they ruled out. */
  ruledOutBy(role: Role, player: Player): HornCall[] {
    const before = this.heardBefore.get(role);
    return [...new Set([...(before === undefined ? [] : [before]), ...(this.triedOut.get(player) ?? [])])];
  }

  /** Blanks every call, as a call change does. */
  clear(): void {
    this.heardBefore.clear();
    this.heard.forEach((call, role) => this.heardBefore.set(role, call));
    this.triedOut.clear();
    this.heard.clear();
    this.told.clear();
  }
}

/** Returns the call the role has to tell its partner now, or null before the first call. */
export function callToTell(game: Game, role: Role): HornCall | null {
  if (!game.callsStarted) {
    return null;
  }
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

// what a call says in public chat after the partner's role (e.g. "Collector: Red eggs!")
const SPOKEN: Readonly<Record<HornCall, string>> = {
  "red-egg": "Red eggs",
  "green-egg": "Green eggs",
  "blue-egg": "Blue eggs",
  controlled: "Controlled/Bullet/Wind",
  accurate: "Accurate/Field/Water",
  aggressive: "Aggressive/Blunt/Earth",
  defensive: "Defensive/Barbed/Fire",
  tofu: "Drop Tofu",
  crackers: "Drop Crackers",
  worms: "Drop Worms",
  "poisoned-tofu": "Poison tofu",
  "poisoned-worms": "Poison worms",
  "poisoned-meat": "Poison meat",
};
const ROLE_NAMES: Readonly<Record<Role, string>> = {
  attacker: "Attacker",
  collector: "Collector",
  healer: "Healer",
  defender: "Defender",
};

/**
 * Tells the partner the call with the role's horn, which the player must hold and which must offer the call. The
 * player says it in public chat too.
 */
export function tell(game: Game, player: Player, call: HornCall): void {
  const role = game.roleOf(player);
  if (role !== null && HORNS[role].calls.includes(call) && player.inventory.count(HORNS[role].horn) > 0) {
    game.horns.tell(role, player, call);
    game.say(player, `${ROLE_NAMES[HORNS[role].partner]}: ${SPOKEN[call]}!`);
  }
}

/** Returns the role whose horn tells the role its calls. */
export function callerOf(role: Role): Role {
  return (Object.keys(HORNS) as Role[]).find((caller) => HORNS[caller].partner === role)!;
}

/**
 * Returns the call the player hears: what their partner told them by horn since the call change, or with `instant`,
 * the call their partner has to tell, from the moment it changes.
 */
export function heardCall(game: Game, player: Player, instant = false): HornCall | null {
  const role = game.roleOf(player);
  if (role === null) {
    return null;
  }
  return instant ? callToTell(game, callerOf(role)) : game.horns.heardBy(role);
}

/** The letter a healer without a horn types in friends chat for each food call, e.g. "t" for tofu. */
export const CHAT_CALL_LETTERS: Readonly<Partial<Record<HornCall, string>>> = { tofu: "t", crackers: "c", worms: "w" };
const LETTER_FOODS: ReadonlyMap<string, Food> = new Map(
  Object.entries(CHAT_CALL_LETTERS).map(([food, letter]) => [letter, food as Food]),
);

/**
 * Returns the call the player knows from their partner since the call change: what the horn told them, or for a
 * defender, the last food letter the healer typed in friends chat (e.g. "T").
 */
export function knownCall(game: Game, player: Player): HornCall | null {
  const heard = heardCall(game, player);
  if (heard !== null || game.roleOf(player) !== "defender") {
    return heard;
  }
  const letters = game.messages.flatMap(({ tick, from, channel, text }) => {
    const food = LETTER_FOODS.get(text.toLowerCase());
    const fromHealer = from !== undefined && game.roleOf(from) === "healer";
    return fromHealer && channel === "friends" && tick >= game.callChangedOn && food !== undefined ? [food] : [];
  });
  return letters.at(-1) ?? null;
}

/** Returns the item the player hears called (e.g. poison for a healer), or null for an attacker, who hears a style. */
export function heardItem(game: Game, player: Player, instant = false): Exclude<HornCall, AttackStyle> | null {
  const heard = heardCall(game, player, instant);
  return heard === null || isAttackStyle(heard) ? null : heard;
}

export function isAttackStyle(call: HornCall): call is AttackStyle {
  return (ATTACK_STYLES as readonly string[]).includes(call);
}
