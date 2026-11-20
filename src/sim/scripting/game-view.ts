import { penanceStep } from "../penance-step";
import type { EggColor } from "../cannon/cannon";
import type { CombatNpcView } from "./module/core/api";
import type { TrapName } from "../commands";
import type { Game, Role } from "../game";
import type { GroundItem } from "../ground-items";
import type { Healer, HealerTarget } from "../healers/healer";
import type { Hit } from "../hits";
import { nextDestination } from "../healers/healer-ai";
import type { AttackStyle } from "../calls";
import type { EggItem, Food, ItemKind, PoisonFood, WeaponKind } from "../items";
import { npcCanSee } from "../map/line-of-sight";
import type { Player } from "../player";
import type { Runner } from "../runners/runner";
import { waveSeconds } from "../schedule";
import type { Slot } from "../scroll-order";
import type { Trap } from "../trap";
import { tile, type Tile } from "../tile";
import type * as BaSim from "./module/core/api";
import type {
  HealerTargetView,
  HealerView,
  HitsplatView,
  ItemView,
  RunnerView,
  TeammateView,
  TrapView,
} from "./module/core/api";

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

  /** Takes the team in slot order, and the player whose eyes the view sees through, if any. */
  constructor(game: Game, team: readonly TeamMember[] = [], viewer: Player | null = null) {
    this.#game = game;
    this.#team = team;
    this.#viewer = viewer;
  }

  get eggCall(): EggItem {
    return this.#started(this.#game.eggCall);
  }

  get attackCall(): AttackStyle {
    return this.#started(this.#game.attackCall);
  }

  get stallEndsOn(): number | null {
    return this.#game.scrollerStall === null ? null : this.#game.schedule.stallEndsOn;
  }

  get nextSpawnCheck(): number {
    return this.#game.schedule.nextSpawnCheck;
  }

  eggsLoaded(color: EggColor): number {
    return this.#game.cannon.count(color);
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

  get call(): Food {
    return this.#started(this.#game.call);
  }

  get poisonCall(): PoisonFood {
    return this.#started(this.#game.poisonCall);
  }

  #started<T>(call: T): T {
    if (!this.#game.callsStarted) {
      throw new Error("There is no call until tick 1 of a quick-started wave");
    }
    return call;
  }

  get healers(): HealerView[] {
    return this.#game.healers.list.map((healer) => viewHealer(this.#game, healer));
  }

  get combatNpcs(): CombatNpcView[] {
    const { fighter, ranger } = this.#game.combat;
    return [...fighter.list, ...ranger.list].map(({ kind, id, position, hitpoints, dying, stun, hits, spawnedOn }) => ({
      kind,
      id,
      position,
      hitpoints,
      dying,
      stunned: stun.holds(this.#game.ticks),
      hitsplats: hits.flatMap((hit) => this.#hitsplat(hit)),
      spawnedOn,
    }));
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

  get runners(): RunnerView[] {
    return this.#game.runners.list.map((runner) => viewRunner(this.#game, runner));
  }

  runner(n: number): RunnerView | undefined {
    const runner = this.#game.runners.byId(n);
    return runner === undefined ? undefined : viewRunner(this.#game, runner);
  }

  get runnersKilled(): number {
    return this.#game.runners.killed;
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
}

export class PlayerView implements BaSim.PlayerView {
  readonly #player: Player;
  readonly #slot: Slot;
  readonly #game: Game;

  constructor(game: Game, player: Player, slot: Slot) {
    this.#game = game;
    this.#player = player;
    this.#slot = slot;
  }

  get hitsplats(): BaSim.PlayerHitsplatView[] {
    return playerSplats(this.#player);
  }

  get hitpoints(): number {
    return this.#player.health.hitpoints;
  }

  get poisoned(): boolean {
    return this.#player.health.poison.active;
  }

  get inCombat(): boolean {
    return inCombat(this.#game, this.#player);
  }

  get slot(): Slot {
    return this.#slot;
  }

  get position(): Tile {
    return copyTile(this.#player.position);
  }

  get destination(): Tile | null {
    const { destination } = this.#player;
    return destination === null ? null : copyTile(destination);
  }

  get idle(): boolean {
    return isIdle(this.#player);
  }

  get launcherOpen(): boolean {
    return this.#player.launcher !== null;
  }

  get destroyConfirmOpen(): boolean {
    return this.#player.destroyConfirm?.destroysOn === null;
  }

  get interfacesUp(): number {
    const scroller = this.#game.participants.some(({ player, scroller }) => player === this.#player && scroller);
    const { open, queued } = this.#game.schedule.interfaces;
    return scroller ? (open === null ? 0 : 1) + queued.length : 0;
  }

  get bagEggs(): number {
    return this.#player.eggBag.length;
  }

  get inventory(): (ItemKind | null)[] {
    return [...this.#player.inventory.slots];
  }

  get weapon(): WeaponKind | null {
    return this.#player.equipment.weapon;
  }

  get specEnergy(): number {
    return this.#player.spec.energy;
  }

  get specArmed(): boolean {
    return this.#player.spec.armed;
  }

  get attackReadyOn(): number {
    return this.#player.attackReadyOn;
  }

  get xpDrops(): BaSim.XpDropView[] {
    return this.#game.xpGains
      .filter(({ player }) => player === this.#player)
      .map(({ tick, damage }) => ({ tick, damage }));
  }

  count(kind: ItemKind): number {
    return this.#player.inventory.count(kind);
  }

  styleFor(weapon: WeaponKind | null): number {
    return this.#player.styleFor(weapon);
  }
}

function playerSplats({ health }: Player): BaSim.PlayerHitsplatView[] {
  return health.hits.map(({ amount, tick, style }) => ({ damage: amount, landedOn: tick, poison: style === "poison" }));
}

// a stall sent now is checked as the next tick starts
function inCombat(game: Game, player: Player): boolean {
  return player.health.inCombat(game.ticks + 1);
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

function isIdle(player: Player): boolean {
  return player.interaction === null && player.activity === null;
}

function viewRunner(game: Game, runner: Runner): RunnerView {
  return {
    id: runner.id,
    position: copyTile(runner.position),
    destination: copyTile(runner.destination),
    target: runner.target === null ? null : viewItem(runner.target),
    cycleTick: runner.cycleTick,
    movementCount: runner.movementCount,
    ticksStandingStill: runner.ticksStandingStill,
    hitpoints: runner.hitpoints,
    eggHits: game.cannon.hitsOn(runner),
    dying: runner.dying,
    stunned: runner.stun.holds(game.ticks),
    deathCounted: runner.deathCounted,
    freeMovements: [...runner.freeMovements],
    spawnedOn: runner.spawnedOn,
  };
}

function viewHealer(game: Game, healer: Healer): HealerView {
  return {
    id: healer.id,
    position: copyTile(healer.position),
    destination: copyTile(healer.destination),
    nextPosition: penanceStep(game, healer.position, nextDestination(game, healer)),
    target: healer.target === null ? null : viewHealerTarget(healer.target),
    hitpoints: healer.hitpoints,
    estimatedHitpoints: healer.estimatedHitpoints,
    maxHitpoints: healer.maxHitpoints,
    poisonDamage: healer.poisonDamage,
    nextPoisonHit: healer.nextPoisonOn,
    eggDamageNextTick: game.cannon.damageNextTick(healer, game.ticks),
    eggHits: game.cannon.hitsOn(healer),
    foodsEaten: healer.foodsEaten,
    spawnedOn: healer.spawnedOn,
    dying: healer.dying,
    stunned: healer.stun.holds(game.ticks),
    deathCounted: healer.deathCounted,
    zombie: healer.zombie,
  };
}

function viewHealerTarget(target: HealerTarget): HealerTargetView {
  return target.kind === "player"
    ? { kind: "player", position: copyTile(target.player.position) }
    : { kind: "runner", id: target.runner.id };
}

function viewTrap(trap: Trap): TrapView {
  return { charges: trap.charges, needsRepair: trap.needsRepair };
}

function viewItem(item: GroundItem): ItemView {
  return { kind: item.kind, tile: copyTile(item.tile) };
}

function copyTile(t: Tile): Tile {
  return tile(t.x, t.y);
}
