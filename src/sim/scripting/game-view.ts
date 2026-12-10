import type { EggColor } from "../cannon/cannon";
import type { CombatNpcView } from "./module/core/api";
import type { TrapName } from "../commands/commands";
import type { Game, Role } from "../game";
import type { Hit } from "../penance/hits";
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
import { copyTile, viewHealer, viewItem, viewRunner } from "./penance-view-builders";
import { inCombat, isIdle, playerSplats } from "./player-view";
import type { HealerView, HitsplatView, ItemView, RunnerView, TeammateView, TrapView } from "./module/core/api";
import type { Command } from "./module/core/commands";
import { HealerSightings } from "./sightings/healer-sightings";
import { withTrueHealer } from "./sightings/healer-ids";

/** A player in the scroll order. */
export interface TeamMember {
  readonly slot: Slot;
  readonly role: Role;
  /** The seat's name in the scroll order. */
  readonly name: string;
  readonly player: Player;
}

export class GameView implements BaSim.GameView {
  // # fields, unlike TypeScript's private ones, are out of a script's reach at runtime
  readonly #game: Game;
  readonly #team: readonly TeamMember[];

  readonly #viewer: Player | null;
  readonly #penance: PenanceViews | null;
  // the healers as the viewer can tell them apart, with observed healers
  readonly #sightings: HealerSightings | null;

  /**
   * Takes the team in slot order, the player whose eyes the view sees through, if any, and penance views shared with
   * the other seats, if any.
   */
  constructor(
    game: Game,
    team: readonly TeamMember[] = [],
    viewer: Player | null = null,
    penance: PenanceViews | null = null,
  ) {
    this.#game = game;
    this.#team = team;
    this.#viewer = viewer;
    this.#penance = penance;
    this.#sightings = viewer !== null && observes(game, team, viewer) ? new HealerSightings(game, viewer) : null;
  }

  readonly #seen = new Map<keyof Views, { all: readonly unknown[]; seen: readonly unknown[] }>();
  readonly #lastSeen = new Map<number, BaSim.SeenHealer>();
  readonly #lastSeenRunners = new Map<number, BaSim.SeenRunner>();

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
    return this.#game.scrollerStall === null ? null : this.#game.schedule.stallEndsOn;
  }

  get nextSpawnCheck(): number {
    return this.#game.schedule.nextSpawnCheck;
  }

  get nextCallChange(): number {
    return this.#game.schedule.nextCallChange(this.#game.ticks);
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

  /** Remembers the healers and runners in view. The game calls it once a tick, before the scripts read. */
  observe(): void {
    this.#sightings?.observe();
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
      return this.#sightings.views;
    }
    return this.#inView("healers", () => this.#game.healers.list.map((healer) => viewHealer(this.#game, healer)));
  }

  /**
   * Returns the command with a healer the script named by its guessed spawn order changed to the true one. Only the
   * host calls it: the sandbox doesn't offer it to scripts.
   */
  withTrueHealer(command: Command): Command {
    const sightings = this.#sightings;
    return sightings === null ? command : withTrueHealer(command, (guess) => sightings.trueId(guess));
  }

  healer(id: number): HealerView | undefined {
    return this.healers.find((healer) => healer.id === id);
  }

  get combatNpcs(): readonly CombatNpcView[] {
    const { fighter, ranger } = this.#game.combat;
    const npcs = () => [...fighter.list, ...ranger.list];
    return this.#inView("combatNpcs", () =>
      npcs().map(({ kind, id, position, steppedOn, hitpoints, dying, deadOn, stun, hits, spawnedOn, target }) => ({
        kind,
        id,
        position,
        target: this.#team.find(({ player }) => player === target)?.slot ?? null,
        moving: steppedOn === this.#game.ticks,
        hitpoints,
        // a player's kill takes effect a tick later, but the empty health bar shows at once
        dying: dying || hitpoints === 0,
        deadOn,
        stunned: stun.holds(this.#game.ticks),
        hitsplats: hits.flatMap((hit) => this.#hitsplat(hit)),
        spawnedOn,
      })),
    );
  }

  #hitsplat({ amount, tick, by, attackedOn }: Hit): HitsplatView[] {
    const member = this.#team.find(({ player }) => player === by);
    return member === undefined || attackedOn === undefined
      ? []
      : [{ damage: amount, landedOn: tick, by: member.slot, attackedOn }];
  }

  get healersKilled(): number {
    return this.#game.healers.killed;
  }

  get healersTotal(): number {
    return this.#game.healers.counts.total;
  }

  get runners(): readonly RunnerView[] {
    return this.#inView("runners", () => this.#game.runners.list.map((runner) => viewRunner(this.#game, runner)));
  }

  runner(n: number): RunnerView | undefined {
    const runner = this.#game.runners.byId(n);
    return runner === undefined || !this.#inRender(runner.position) ? undefined : viewRunner(this.#game, runner);
  }

  get runnersKilled(): number {
    return this.#game.runners.killed;
  }

  get runnersTotal(): number {
    return this.#game.runners.counts.total;
  }

  get healersToSpawn(): number {
    const { counts, out, killed, alive } = this.#game.healers;
    return Math.max(0, Math.min(counts.total - out, counts.total - killed - alive));
  }

  get healersOut(): number {
    return this.#game.healers.out;
  }

  get runnersToSpawn(): number {
    return this.#game.runners.counts.total - this.#game.runners.out;
  }

  get combatNpcsToSpawn(): number {
    return this.#game.combat.fighter.unspawned + this.#game.combat.ranger.unspawned;
  }

  get combatNpcsLeft(): number {
    const { fighter, ranger } = this.#game.combat;
    return fighter.counts.total - fighter.killed + ranger.counts.total - ranger.killed;
  }

  get runnersLeft(): number {
    return this.#game.runners.left;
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
    return viewTeammate(this.#game, member);
  }

  players(role: Role): TeammateView[] {
    return this.#team.filter((member) => member.role === role).map((member) => viewTeammate(this.#game, member));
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
    idle: isIdle(player),
    hitsplats: playerSplats(player),
    hitpoints: player.health.hitpoints,
    poisoned: player.health.poison.active,
    inCombat: inCombat(game, player),
  };
}

function viewTrap(trap: Trap): TrapView {
  return { charges: trap.charges, needsRepair: trap.needsRepair };
}

// whether the viewer's seat sees healers as its player could
function observes(game: Game, team: readonly TeamMember[], viewer: Player): boolean {
  const observed = game.options.observedHealers ?? false;
  const seat = team.find(({ player }) => player === viewer)?.name;
  return typeof observed === "boolean" ? observed : observed.some((each) => each === seat);
}
