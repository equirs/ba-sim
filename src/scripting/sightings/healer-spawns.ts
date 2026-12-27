import type { Game, GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { inRenderDistance } from "../../sim/player/render-distance";
import { TICK, waveTick } from "../../ba-sim/core/time";
import type { HealerCounts } from "../../sim/waves";
import type { HealerPlan } from "../healer-plan";
import type { HealerNews } from "../calls/needed-calls";
import { TYPED_TIME } from "../views/stall-knowledge";

const KILLED_MESSAGE = /^All of the Penance .*Healers.* have been killed!/;
// a teammate's call that a reserve didn't spawn on time, e.g. "no 42"
const NO_SPAWN = /^no (\d+)$/i;
/** A call of the check a healer comes out on, e.g. "60sp" for an early 8th. */
export const SPAWN_CALL = /^(\d+)sp$/i;
// how soon after a missed check the healer player calls the late spawn
const CALL_WITHIN = 3;

/** What the player sees of the healers on a tick. */
export interface HealerSight {
  readonly sawSpawn: boolean;
  /** The deaths seen so far. */
  readonly dead: number;
  /** The healers alive in view, with those out of view the healer player's poison count says still live. */
  readonly alive: number;
  /** The spawn orders of the healers the player has seen. */
  readonly seen?: ReadonlySet<number>;
}

/**
 * What a player knows of the healers' spawns and kills. A spawn shows when the spawn tile is in view. Otherwise one
 * comes at each spawn check while fewer than the cap are alive as far as the player knows, or when the strat's plan has
 * a reserve due. Kills are the ones seen, at least as many as the spawns needed, and all of them once the end the
 * healer last called, or the plan's, has come. Sightings fill in spawns missed, as does a teammate's call of a check a
 * healer came out on (e.g. "60sp"). The healer player's "48sp" right after a planned 42.0 spawn moves it to 48.0. No
 * more are expected than the plan's reserves, since a blue zombie's second death can stand in for the last healer's.
 * The "All of the Penance Healers have been killed!" message settles both spawns and kills. A teammate's "no 66" takes
 * back a counted spawn only if the player hasn't seen that healer. The healer player can tell which healers out of view
 * still live from their poison. They expect spawns only from that, not from the plan or a teammate's "no 66", and don't
 * take the end as every death.
 */
export class HealerSpawns {
  readonly #counts: HealerCounts;
  #plan: HealerPlan | null;
  readonly #spawnedOn = new Map<number, number>();
  #lastCheck: number | null = null;
  #allKilled = false;
  readonly #missed: number[] = [];
  // the last check out of view that the player didn't count a spawn on, though one may have come early
  #unwatched = -1;
  #messagesRead = 0;
  // the check the healer player said a late reserve comes on
  #lateSpawn: number | null = null;
  #calledEnd: number | null = null;
  #killed = 0;
  #deathsSeen = 0;
  #seen: ReadonlySet<number> = new Set();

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
      } else if (!seen) {
        this.#unwatched = check;
      } else if (this.#unwatched <= (this.#spawnedOn.get(this.out) ?? 0)) {
        this.#missed.push(...this.#reservesDue(check));
      }
      this.#lateSpawn = this.#lateSpawn !== null && check >= this.#lateSpawn ? null : this.#lateSpawn;
    }
    this.#lastCheck = check;
    this.#seen = sight.seen ?? new Set();
    this.#readMessages(game, viewer);
    this.#deathsSeen = sight.dead;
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
    return this.#allKilled ? 0 : Math.max(0, this.#planned - this.out);
  }

  /** Returns the tick the player takes the healer with the spawn order to have spawned on, or undefined. */
  spawnedOn(id: number): number | undefined {
    return this.#spawnedOn.get(id);
  }

  /**
   * Returns the plan's reserves, in seconds, whose spawn checks the player saw pass without a spawn, if they also watched
   * the checks since the last spawn.
   */
  get missedReserves(): readonly number[] {
    return this.#missed;
  }

  /** What a caller goes by: the strat's end, after any swap called in chat, the last one typed, and the deaths seen. */
  get healerNews(): HealerNews {
    const deathsSeen = this.#allKilled ? this.#counts.total : this.#deathsSeen;
    return { plannedEnd: this.#plan?.end ?? null, calledEnd: this.#calledEnd, deathsSeen };
  }

  // the plan's reserves due since the last check that aren't out, usually one at most
  #reservesDue(check: number): number[] {
    const reserves = this.#plan?.reserves ?? [];
    return reserves.filter(
      (time, i) =>
        waveTick(time) <= check && waveTick(time) > (this.#lastCheck ?? 0) && this.out < this.#counts.cap + i + 1,
    );
  }

  // how many healers the plan has spawn in all, or the wave's total for a plan without reserves
  get #planned(): number {
    const { cap, total } = this.#counts;
    const reserves = this.#plan?.reserves.length ?? 0;
    return reserves === 0 ? total : Math.min(total, cap + reserves);
  }

  #expectsSpawn(check: number, { dead, alive }: HealerSight): boolean {
    if (this.out >= this.#planned) {
      return false;
    }
    // the healer player knows of deaths out of view from the poison, e.g. while at the dispenser
    if (this.#watcher) {
      return Math.min(alive, this.out - dead) < this.#counts.cap;
    }
    if (this.#lateSpawn !== null) {
      return check >= this.#lateSpawn;
    }
    // a planned reserve needs a death the player could have missed, so not with every healer that could live in view
    const reserve = this.#plan?.reserves[this.out - this.#counts.cap];
    const due = reserve !== undefined && check * TICK >= reserve - TICK / 2 && this.out - dead > alive;
    return this.out - dead < this.#counts.cap || due;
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
    const swap = this.#plan?.swaps?.find(({ chat }) => chat.some((call) => call.toLowerCase() === text.toLowerCase()));
    this.#plan = swap?.plan ?? this.#plan;
    if (from === viewer) {
      return;
    }
    const missing = NO_SPAWN.exec(text);
    if (missing !== null && !this.#watcher) {
      this.#unspawn(Number(missing[1]));
    }
    const spawned = SPAWN_CALL.exec(text);
    if (spawned !== null) {
      this.#readSpawnCall(waveTick(Number(spawned[1])), role === "healer", game.ticks);
    }
  }

  #readSpawnCall(check: number, byHealer: boolean, tick: number): void {
    this.#spawnCalled(check);
    if (byHealer) {
      this.#delay(check, tick);
    }
  }

  // takes back spawns counted on the check at the time, in seconds, or past the plan's reserve then, but none of a
  // healer the player saw
  #unspawn(time: number): void {
    const index = this.#plan?.reserves.indexOf(time) ?? -1;
    const early = (id: number) => id > this.#counts.cap + index || this.#spawnedOn.get(id) === waveTick(time);
    for (let id = this.out; index >= 0 && early(id) && !this.#seen.has(id); id--) {
      this.#spawnedOn.delete(id);
    }
  }

  // takes back a reserve counted on the check just past, which the healer player called for a later one
  #delay(spawn: number, tick: number): void {
    const check = this.#lastCheck;
    const missed = this.#plan?.reserves.find((time) => waveTick(time) === check);
    if (check !== null && missed !== undefined && spawn > check && tick - check <= CALL_WITHIN) {
      this.#unspawn(missed);
      this.#lateSpawn = spawn;
    }
  }

  // counts the spawn a teammate called for a check that has run, unless one is counted on it already
  #spawnCalled(check: number): void {
    const counted = [...this.#spawnedOn.values()].includes(check);
    if (!counted && this.#lastCheck !== null && check <= this.#lastCheck) {
      this.#spawn(check);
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
