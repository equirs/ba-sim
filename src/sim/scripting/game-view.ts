import type { EggColor } from "../cannon/cannon";
import type { CombatNpcView } from "./module/core/api";
import type { TrapName, UseOn } from "../commands/commands";
import type { Game, Role } from "../game";
import { blocksPenance } from "../arena-layout";
import { hasLineOfSight, npcCanSee } from "../map/line-of-sight";
import type { Player } from "../player/player";
import { waveSeconds } from "../wave/schedule";
import type { Slot } from "../player/scroll-order";
import type { Trap } from "../wave/trap";
import type { Tile } from "../tile";
import { inRenderDistance } from "../player/render-distance";
import type * as BaSim from "./module/core/api";
import type { PenanceViews, Views } from "./penance-views";
import { copyTile, viewCombatNpc, viewHealer, viewItem, viewRunner } from "./penance-view-builders";
import { inCombat, isIdle, playerSplats } from "./player-view";
import type { HealerView, ItemView, RunnerView, TeammateView, TrapView } from "./module/core/api";
import type { Command } from "./module/core/commands";
import { ObservedPenance } from "./sightings/observed-penance";
import { TeammateHealth } from "./teammate-health";
import { StallKnowledge } from "./stall-knowledge";
import { KnownCombat } from "./known-counts";
import type { HealerNews } from "./needed-calls";
import { DEATH_STILL_TICKS } from "./sightings/runner-spawns";
import type { SeatsShared } from "./team-plans";

/** A player in the scroll order. */
export interface TeamMember {
  readonly slot: Slot;
  readonly role: Role;
  /** The seat's name in the scroll order. */
  readonly name: string;
  readonly player: Player;
}

/** Returns the healer code's reserves, in seconds, the view's player knows are late. Scripts can't reach it. */
export let missedReservesOf: (view: GameView) => readonly number[];
/** Returns what the view's player goes by to call for the healers. Scripts can't reach it. */
export let healerNewsOf: (view: GameView) => HealerNews | null;

export class GameView implements BaSim.GameView {
  // # fields, unlike TypeScript's private ones, are out of a script's reach at runtime
  readonly #game: Game;
  readonly #team: readonly TeamMember[];

  readonly #viewer: Player | null;
  readonly #penance: PenanceViews | null;
  // the penance as the viewer can tell them apart, or none for a view without a viewer, which sees them exactly
  readonly #sightings: ObservedPenance | null;

  /**
   * Takes the team in slot order, the player whose eyes the view sees through, if any, and what the seats share, if
   * anything.
   */
  constructor(
    game: Game,
    team: readonly TeamMember[] = [],
    viewer: Player | null = null,
    shared: SeatsShared | null = null,
  ) {
    this.#game = game;
    this.#team = team;
    this.#viewer = viewer;
    this.#penance = shared?.penance ?? null;
    this.#health = new TeammateHealth(viewer, team);
    this.#stall = new StallKnowledge(game, viewer, shared?.plans ?? null);
    this.#combatCounts = new KnownCombat(game);
    const seenAt = (player: Player) => {
      const member = team.find((each) => each.player === player);
      return member === undefined ? copyTile(player.position) : this.#teammate(member).position;
    };
    this.#sightings =
      viewer === null
        ? null
        : new ObservedPenance(game, viewer, {
            slotOf: slotFinder(team),
            seenAt,
            plan: shared?.plans.healerPlan ?? null,
          });
  }

  readonly #seen = new Map<keyof Views, { all: readonly unknown[]; seen: readonly unknown[] }>();
  readonly #lastSeen = new Map<number, BaSim.SeenHealer>();
  readonly #lastSeenRunners = new Map<number, BaSim.SeenRunner>();
  readonly #lastSeenTeammates = new Map<Slot, TeammateView>();
  readonly #health: TeammateHealth;
  readonly #stall: StallKnowledge;
  readonly #combatCounts: KnownCombat;

  // the views as the seats share them, or freshly built without sharing
  #shared<K extends keyof Views>(key: K, build: () => Views[K]): Views[K] {
    return this.#penance === null ? build() : this.#penance.get(key, build);
  }

  // the shared views of the penance within the viewer's render distance, kept while the shared views stay the same
  #inView<K extends keyof Views>(key: K, build: () => Views[K]): Views[K] {
    const all = this.#shared(key, build);
    if (this.#viewer === null) {
      return all;
    }
    const last = this.#seen.get(key);
    if (last?.all === all) {
      return last.seen as Views[K];
    }
    const seen = Object.freeze(all.filter(({ position }) => this.#inRender(position))) as Views[K];
    this.#seen.set(key, { all, seen });
    return seen;
  }

  #inRender(at: Tile): boolean {
    return this.#viewer === null || inRenderDistance(this.#viewer.position, at);
  }

  get stallEndsOn(): number | null {
    return this.#stall.endsOn;
  }

  get nextSpawnCheck(): number {
    return this.#game.schedule.nextSpawnCheck;
  }

  get nextCallChange(): number {
    return this.#stall.nextCallChange;
  }

  eggsLoaded(color: EggColor): number {
    return this.#game.cannon.countSeenBy(this.#viewer, color, this.#game.ticks);
  }

  get tick(): number {
    return this.#game.ticks;
  }

  get time(): number {
    return waveSeconds(this.tick);
  }

  get wave(): number {
    return this.#game.options.wave;
  }

  get healerSpawn(): Tile {
    return copyTile(this.#game.layout.healerSpawn);
  }

  /** Remembers the teammates, healers and runners in view. The game calls it once a tick, before the scripts read. */
  observe(): void {
    this.#sightings?.observe();
    this.#stall.observe();
    if (this.#viewer !== null) {
      this.#combatCounts.observe(this.combatNpcs, this.#game, this.#viewer);
    }
    const inView = this.#team.filter(({ player }) => this.#inRender(player.position));
    this.#health.observe(
      inView.map(({ player }) => player),
      this.tick,
    );
    for (const member of inView) {
      this.#lastSeenTeammates.set(member.slot, viewTeammate(this.#game, member));
    }
    for (const healer of this.healers) {
      this.#lastSeen.set(healer.id, { healer, seenOn: this.tick });
    }
    for (const runner of this.runners) {
      this.#lastSeenRunners.set(runner.id, { runner, seenOn: this.tick });
    }
  }

  lastSeenRunner(n: number): BaSim.SeenRunner | undefined {
    return this.#lastSeenRunners.get(n);
  }

  lastSeenHealer(id: number): BaSim.SeenHealer | undefined {
    return this.#lastSeen.get(id);
  }

  get healers(): readonly HealerView[] {
    if (this.#sightings !== null) {
      return this.#sightings.healers;
    }
    return this.#inView("healers", () => this.#game.healers.list.map((healer) => viewHealer(this.#game, healer)));
  }

  /**
   * Returns the command with a healer or runner the script named by its guessed spawn order changed to the true one.
   * Only the host calls it: the sandbox doesn't offer it to scripts.
   */
  withTrueIds(command: Command): Command {
    return this.#sightings?.withTrueIds(command) ?? command;
  }

  /** Returns the target with an NPC's guessed id changed to the true one. Only the host calls it. */
  trueTarget(target: UseOn): UseOn {
    return this.#sightings?.trueTarget(target) ?? target;
  }

  healer(id: number): HealerView | undefined {
    return this.healers.find((healer) => healer.id === id);
  }

  get combatNpcs(): readonly CombatNpcView[] {
    if (this.#sightings !== null) {
      return this.#sightings.combatNpcs;
    }
    const { fighter, ranger } = this.#game.combat;
    const slotOf = slotFinder(this.#team);
    return this.#inView("combatNpcs", () =>
      [...fighter.list, ...ranger.list].map((npc) => viewCombatNpc(this.#game, npc, slotOf)),
    );
  }

  get healersKilled(): number {
    return this.#sightings?.healerCounts.killed ?? this.#game.healers.killed;
  }

  get healersTotal(): number {
    return this.#game.healers.counts.total;
  }

  get runners(): readonly RunnerView[] {
    if (this.#sightings !== null) {
      return this.#sightings.runners;
    }
    return this.#inView("runners", () => this.#game.runners.list.map((runner) => viewRunner(this.#game, runner)));
  }

  runner(n: number): RunnerView | undefined {
    return this.runners.find((runner) => runner.id === n);
  }

  get runnersKilled(): number {
    return this.#sightings?.runnerCounts.killed ?? this.#game.runners.killed;
  }

  get runnersTotal(): number {
    return this.#game.runners.counts.total;
  }

  get healersToSpawn(): number {
    if (this.#sightings !== null) {
      return this.#sightings.healerCounts.toSpawn;
    }
    const { counts, out, killed, alive } = this.#game.healers;
    return Math.max(0, Math.min(counts.total - out, counts.total - killed - alive));
  }

  static {
    missedReservesOf = (view) => view.#sightings?.healerCounts.missedReserves ?? [];
    healerNewsOf = (view) => view.#sightings?.healerCounts.healerNews ?? null;
  }

  get healersOut(): number {
    return this.#sightings?.healerCounts.out ?? this.#game.healers.out;
  }

  get runnersToSpawn(): number {
    if (this.#sightings !== null) {
      return this.#sightings.runnerCounts.toSpawn;
    }
    // an escaped runner spawns again
    const { counts, killed, alive } = this.#game.runners;
    return Math.max(0, counts.total - killed - alive);
  }

  get combatNpcsToSpawn(): number {
    if (this.#viewer !== null) {
      return this.#combatCounts.toSpawn;
    }
    return this.#game.combat.fighter.unspawned + this.#game.combat.ranger.unspawned;
  }

  get combatNpcsLeft(): number {
    if (this.#viewer !== null) {
      return this.#combatCounts.left(this.#game.ticks);
    }
    const { fighter, ranger } = this.#game.combat;
    return fighter.counts.total - fighter.killed + ranger.counts.total - ranger.killed;
  }

  get runnersLeft(): number {
    if (this.#sightings === null) {
      return this.#game.runners.left;
    }
    // a dying runner in view no longer counts, as its death is sure
    const dying = this.runners.filter(
      ({ dying, ticksStandingStill }) => dying && ticksStandingStill < DEATH_STILL_TICKS,
    );
    return Math.max(0, this.runnersTotal - this.runnersKilled - dying.length);
  }

  get traps(): Record<TrapName, TrapView> {
    const { east, west } = this.#game.traps;
    return { east: viewTrap(east), west: viewTrap(west) };
  }

  groundAt(at: Tile): ItemView[] {
    const { ground, ticks } = this.#game;
    return (this.#viewer === null ? ground.at(at) : ground.seenAt(at, this.#viewer, ticks)).map(viewItem);
  }

  player(slot: Slot): TeammateView {
    const member = this.#team.find((teammate) => teammate.slot === slot);
    if (member === undefined) {
      throw new Error(`No player in slot ${slot}`);
    }
    return this.#teammate(member);
  }

  players(role: Role): TeammateView[] {
    return this.#team.filter((member) => member.role === role).map((member) => this.#teammate(member));
  }

  // the teammate now, or as last seen while out of render distance. A teammate never seen yet shows now, since the team
  // starts together.
  #teammate(member: TeamMember): TeammateView {
    const seen = this.#lastSeenTeammates.get(member.slot);
    const health = {
      hitpoints: this.#health.hitpoints(member.player),
      poisoned: this.#health.poisoned(member.player, this.tick),
    };
    if (this.#inRender(member.player.position) || seen === undefined) {
      return { ...viewTeammate(this.#game, member), ...health };
    }
    return { ...seen, destination: null, ...health };
  }

  isWalkable(at: Tile): boolean {
    return this.#game.map.isWalkable(at);
  }

  healerSpawnCanSee(at: Tile): boolean {
    return npcCanSee(this.#game.map, this.#game.layout.healerSpawn, at);
  }

  npcCanSee(from: Tile, to: Tile): boolean {
    return npcCanSee(this.#game.map, from, to);
  }

  lineOfSight(from: Tile, to: Tile): boolean {
    return hasLineOfSight(this.#game.map, from, to);
  }

  blocksPenance(at: Tile): boolean {
    return blocksPenance(this.#game.layout, at);
  }
}

function viewTeammate(game: Game, { slot, role, name, player }: TeamMember): TeammateView {
  const { destination } = player;
  return {
    slot,
    role,
    name,
    position: copyTile(player.position),
    destination: destination === null ? null : copyTile(destination),
    seenOn: game.ticks,
    idle: isIdle(player),
    hitsplats: playerSplats(player),
    hitpoints: player.health.hitpoints,
    poisoned: player.health.poison.active,
    inCombat: inCombat(game, player),
    alchedOn: player.alchedOn,
  };
}

function viewTrap(trap: Trap): TrapView {
  return { charges: trap.charges, needsRepair: trap.needsRepair };
}

// the slot of a player on the team, or null for one not on it
function slotFinder(team: readonly TeamMember[]): (player: Player | null) => Slot | null {
  return (player) => team.find((member) => member.player === player)?.slot ?? null;
}
