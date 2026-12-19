import type { Game, GameMessage } from "../../game";
import type { Player } from "../../player/player";
import { inRenderDistance } from "../../player/render-distance";
import { TICK } from "../module/core/time";
import type { HealerCounts } from "../../waves";
import type { HealerPlan } from "../healer-plan";
import { TYPED_TIME } from "../stall-knowledge";

const KILLED_MESSAGE = /^All of the Penance .*Healers.* have been killed!/;
// a teammate's call that a reserve didn't spawn on time, e.g. "no 42"
const NO_SPAWN = /^no (\d+)$/i;

/** What the player sees of the healers on a tick. */
export interface HealerSight {
  readonly sawSpawn: boolean;
  /** The deaths seen so far. */
  readonly dead: number;
  /** The healers alive in view, with those out of view the healer player's poison count says still live. */
  readonly alive: number;
}

/**
 * What a player knows of the healers' spawns and kills. A spawn shows when the spawn tile is in view. Otherwise one
 * comes at each spawn check while fewer than the cap are alive as far as the player knows, or when the strat's plan has a
 * reserve due. Kills are the ones seen, at least as many as the spawns needed, and all of them once the end the healer
 * last called, or the plan's, has come (user). Sightings fill in spawns missed, and the "All of the Penance Healers
 * have been killed!" message settles both. The healer player, who watches the healers, can tell which healers out of
 * view still live from their poison, doesn't take the end as every death, and calls the plan's reserves that are late.
 */
export class HealerSpawns {
  readonly #counts: HealerCounts;
  readonly #plan: HealerPlan | null;
  readonly #spawnedOn = new Map<number, number>();
  #lastCheck: number | null = null;
  #allKilled = false;
  #messagesRead = 0;
  #calledEnd: number | null = null;
  #killed = 0;

  readonly #watcher: boolean;

  /** Takes whether the player is the healer player, who watches the healers. */
  constructor(counts: HealerCounts, plan: HealerPlan | null, watcher = false) {
    this.#counts = counts;
    this.#plan = plan;
    this.#watcher = watcher;
  }

  /** Takes in what the viewer sees on the tick. The game calls it once a tick. */
  observe(game: Game, viewer: Player, sight: HealerSight): void {
    const check = game.schedule.lastSpawnCheck;
    if (check !== null && check !== this.#lastCheck) {
      const seen = inRenderDistance(viewer.position, game.layout.healerSpawn);
      if (seen ? sight.sawSpawn : this.#expectsSpawn(check, sight)) {
        this.#spawn(check);
      }
    }
    this.#lastCheck = check;
    this.#readMessages(game, viewer);
    this.#killed = this.#knownKills(game.ticks, sight);
  }

  /** Counts spawns the player missed, which sightings show, as if they came at the latest check. */
  fillIn(missed: number): void {
    for (let i = 0; i < missed; i++) {
      this.#spawn(this.#lastCheck ?? 0);
    }
  }

  get out(): number {
    return this.#spawnedOn.size;
  }

  get killed(): number {
    return this.#allKilled ? this.#counts.total : this.#killed;
  }

  get toSpawn(): number {
    return this.#allKilled ? 0 : this.#counts.total - this.out;
  }

  /** Returns the tick the player takes the healer with the spawn order to have spawned on, or undefined. */
  spawnedOn(id: number): number | undefined {
    return this.#spawnedOn.get(id);
  }

  // a planned reserve needs a death the player could have missed, so not with every healer that could live in view
  /** Returns the plan's reserves, in seconds, whose spawn checks have passed without them. */
  get lateReserves(): readonly number[] {
    const checked = (this.#lastCheck ?? -1) * TICK + TICK / 2;
    const reserves = this.#plan?.reserves ?? [];
    return reserves.filter((time, i) => time <= checked && this.out < this.#counts.cap + i + 1);
  }

  #expectsSpawn(check: number, { dead, alive }: HealerSight): boolean {
    const reserve = this.#plan?.reserves[this.out - this.#counts.cap];
    const due = reserve !== undefined && check * TICK >= reserve - TICK / 2 && this.out - dead > alive;
    // the healer player knows of deaths out of view from the poison, e.g. while at the dispenser
    const living = this.#watcher ? Math.min(alive, this.out - dead) : this.out - dead;
    return living < this.#counts.cap || due;
  }

  #knownKills(tick: number, { dead, alive }: HealerSight): number {
    const end = this.#calledEnd ?? this.#plan?.end ?? null;
    const ended = !this.#watcher && end !== null && tick * TICK >= end - TICK / 2;
    const least = Math.max(dead, this.out - this.#counts.cap, ended ? this.out : 0);
    return Math.max(dead, Math.min(least, this.out - alive));
  }

  #readMessages(game: Game, viewer: Player): void {
    const unread = game.messages.slice(this.#messagesRead);
    this.#messagesRead = game.messages.length;
    for (const message of unread) {
      this.#allKilled ||= (message.to === null || message.to === viewer) && isKillMessage(message);
      if (message.channel === "friends") {
        this.#readCall(game, viewer, message);
      }
    }
  }

  #readCall(game: Game, viewer: Player, { text, from }: GameMessage): void {
    const role = game.participants.find(({ player }) => player === from)?.role;
    if (role === "healer" && TYPED_TIME.test(text)) {
      this.#calledEnd = Number(text);
    }
    const missing = from === viewer ? null : NO_SPAWN.exec(text);
    if (missing !== null) {
      this.#unspawn(Number(missing[1]));
    }
  }

  // takes back spawns counted past the plan's reserve at the time, in seconds, which isn't out yet
  #unspawn(time: number): void {
    const index = this.#plan?.reserves.indexOf(time) ?? -1;
    for (let id = this.out; index >= 0 && id > this.#counts.cap + index; id--) {
      this.#spawnedOn.delete(id);
    }
  }

  #spawn(tick: number): void {
    if (this.out < this.#counts.total) {
      this.#spawnedOn.set(this.out + 1, tick);
    }
  }
}

function isKillMessage({ from, text }: GameMessage): boolean {
  return from === undefined && KILLED_MESSAGE.test(text);
}
