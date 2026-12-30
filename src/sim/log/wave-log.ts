import type { Game, GameMessage, Role } from "../game";
import type { EggTarget } from "../cannon/egg-targets";
import { CombatNpc } from "../penance/combat-npcs/combat-npc";
import { Healer } from "../penance/healers/healer";
import type { Hit } from "../penance/hits";
import { Runner } from "../penance/runners/runner";
import type { Player } from "../player/player";
import { typedTime } from "../../ba-sim/core/time";
import type { Tile } from "../tile";

/** What an entry is about, with the name of its filter in the logs window. */
export const LOG_KINDS = {
  click: "Clicks",
  move: "Movement",
  message: "Messages",
  target: "Targeting",
  combat: "Attacks and damage",
  item: "Food, eggs and traps",
  stall: "Stalls and interfaces",
  life: "Spawns and deaths",
  wave: "Calls and checks",
} as const;
export type LogKind = keyof typeof LOG_KINDS;

/** Who an entry is about, with the name of its filter in the logs window. */
export const LOG_GROUPS = {
  attacker: "Attackers",
  collector: "Collector",
  defender: "Defender",
  healer: "Healer",
  "penance-runner": "Runners",
  "penance-healer": "Penance healers",
  "penance-fighter": "Fighters",
  "penance-ranger": "Rangers",
  wave: "Wave",
} as const satisfies Record<Role | `penance-${string}` | "wave", string>;
export type LogGroup = keyof typeof LOG_GROUPS;

/** Something that happened, e.g. "6s runner" "eats good tofu". */
export interface LogEntry {
  readonly tick: number;
  readonly who: string;
  readonly group: LogGroup;
  readonly text: string;
  readonly kind: LogKind;
}

/** Whoever an entry is about: a player, an NPC, or a name such as "Wave". */
export type LogSubject = Player | EggTarget | string;

interface Health {
  readonly hits: readonly Hit[];
  readonly hitpoints: number;
}

/** Everything that happened in a wave, in the order the server ran it. */
export class WaveLog {
  readonly entries: LogEntry[] = [];
  // how many of each player's and NPC's hits are logged
  private readonly hitsLogged = new WeakMap<Health, number>();

  /** Returns the hits taken since the last call. */
  newHits(health: Health): readonly Hit[] {
    const hits = health.hits.slice(this.hitsLogged.get(health) ?? 0);
    this.hitsLogged.set(health, health.hits.length);
    return hits;
  }
}

/** Logs something that happened on the game's current tick. */
export function record(game: Game, who: LogSubject, text: string, kind: LogKind): void {
  game.log.entries.push({ tick: game.ticks, who: subjectName(game, who), group: groupOf(game, who), text, kind });
}

function groupOf(game: Game, who: LogSubject): LogGroup {
  if (who instanceof Runner) {
    return "penance-runner";
  }
  if (who instanceof Healer) {
    return "penance-healer";
  }
  if (who instanceof CombatNpc) {
    return `penance-${who.kind}`;
  }
  return game.participants.find(({ player }) => player === who)?.role ?? "wave";
}

/** Returns the subject's name, which for penance is their spawn time and kind, e.g. "42s healer". */
export function subjectName(game: Game, who: LogSubject): string {
  if (typeof who === "string") {
    return who;
  }
  if (who instanceof Runner) {
    return `${typedTime(who.spawnedOn)}s runner`;
  }
  if (who instanceof Healer) {
    return `${typedTime(who.spawnedOn)}s healer`;
  }
  if (who instanceof CombatNpc) {
    return `${typedTime(who.spawnedOn)}s ${who.kind}`;
  }
  return game.participants.find(({ player }) => player === who)?.name ?? "Player";
}

/** Returns the tile as entries write it, e.g. "(45, 26)". */
export const at = ({ x, y }: Tile): string => `(${x}, ${y})`;

/** Logs the hits the player or NPC took since its last logged one, e.g. "takes 3 damage from Main attacker, 12 HP left". */
export function recordHits(game: Game, who: Exclude<LogSubject, string>): void {
  for (const { amount, style, by, hitpoints } of game.log.newHits(healthOf(who))) {
    const from = by === null ? "" : ` from ${subjectName(game, by)}`;
    record(
      game,
      who,
      `takes ${amount} ${style === "damage" ? "" : `${style} `}damage${from}, ${hitpoints} HP left`,
      "combat",
    );
  }
}

/** Returns the hitpoints it would have without the tick's hits. */
export function unhurtHitpoints(game: Game, who: Player | Healer): number {
  const { hits, hitpoints } = healthOf(who);
  return hits.filter(({ tick }) => tick === game.ticks).reduce((total, { amount }) => total + amount, hitpoints);
}

/** Logs the regeneration since its {@link unhurtHitpoints} were the ones given. Call it before the hits log. */
export function recordRegen(game: Game, who: Player | Healer, before: number): void {
  const regenerated = unhurtHitpoints(game, who) - before;
  if (regenerated > 0) {
    record(game, who, `regenerates ${regenerated} HP`, "combat");
  }
}

function healthOf(who: Exclude<LogSubject, string>): Health {
  return "health" in who ? who.health : who;
}

/** Logs a message, without its color tags. */
export function recordMessage(game: Game, { text, to, from, channel }: GameMessage): void {
  const quoted = `"${text.replace(/<[^>]*>|@[^@]*@/g, "")}"`;
  if (from !== undefined) {
    record(game, from, `says ${quoted}${channel === "friends" ? " in friends chat" : ""}`, "message");
  } else {
    record(game, to ?? "Everyone", `sees ${quoted}`, "message");
  }
}
