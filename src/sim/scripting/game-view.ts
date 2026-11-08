import { penanceStep } from "../penance-step";
import type { LoadedEgg } from "../cannon/cannon";
import type { CombatNpcView } from "./module/core/api";
import type { TrapName } from "../commands";
import type { Game, Role } from "../game";
import type { GroundItem } from "../ground-items";
import type { Healer, HealerTarget } from "../healers/healer";
import { nextDestination } from "../healers/healer-ai";
import type { EggItem, Food, ItemKind, PoisonFood } from "../items";
import { npcCanSee } from "../map/line-of-sight";
import type { Player } from "../player";
import type { Runner } from "../runners/runner";
import { waveSeconds } from "../schedule";
import type { Trap } from "../trap";
import { tile, type Tile } from "../tile";
import type * as BaSim from "./module/core/api";
import type { HealerTargetView, HealerView, ItemView, RunnerView, TrapView } from "./module/core/api";

export class GameView implements BaSim.GameView {
  // # fields, unlike TypeScript's private ones, are out of a script's reach at runtime
  readonly #game: Game;

  constructor(game: Game) {
    this.#game = game;
  }

  get eggCall(): EggItem {
    return this.#game.eggCall;
  }

  get stallEndsOn(): number | null {
    return this.#game.scrollerStall === null ? null : this.#game.schedule.stallEndsOn;
  }

  eggsLoaded(color: LoadedEgg): number {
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
    return this.#game.call;
  }

  get poisonCall(): PoisonFood {
    return this.#game.poisonCall;
  }

  get healers(): HealerView[] {
    return this.#game.healers.list.map((healer) => viewHealer(this.#game, healer));
  }

  get combatNpcs(): CombatNpcView[] {
    const { fighter, ranger } = this.#game.combat;
    return [...fighter.list, ...ranger.list].map(({ kind, id, position, hitpoints, dying }) => ({
      kind,
      id,
      position,
      hitpoints,
      dying,
    }));
  }

  get healersKilled(): number {
    return this.#game.healers.killed;
  }

  get healersTotal(): number {
    return this.#game.healers.counts.total;
  }

  get runners(): RunnerView[] {
    return this.#game.runners.list.map(viewRunner);
  }

  runner(n: number): RunnerView | undefined {
    const runner = this.#game.runners.byId(n);
    return runner === undefined ? undefined : viewRunner(runner);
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
    return this.#game.ground.at(at).map(viewItem);
  }

  positionsOf(role: Role): Tile[] {
    return this.#game.participants.filter((seat) => seat.role === role).map(({ player }) => player.position);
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

  constructor(player: Player) {
    this.#player = player;
  }

  get position(): Tile {
    return copyTile(this.#player.position);
  }

  get destination(): Tile | null {
    const { destination } = this.#player;
    return destination === null ? null : copyTile(destination);
  }

  get idle(): boolean {
    return this.#player.interaction === null && this.#player.activity === null;
  }

  get launcherOpen(): boolean {
    return this.#player.launcher !== null;
  }

  get destroyConfirmOpen(): boolean {
    return this.#player.destroyConfirm?.destroysOn === null;
  }

  get bagEggs(): number {
    return this.#player.eggBag.length;
  }

  get inventory(): (ItemKind | null)[] {
    return [...this.#player.inventory.slots];
  }

  count(kind: ItemKind): number {
    return this.#player.inventory.count(kind);
  }
}

function viewRunner(runner: Runner): RunnerView {
  return {
    id: runner.id,
    position: copyTile(runner.position),
    destination: copyTile(runner.destination),
    target: runner.target === null ? null : viewItem(runner.target),
    cycleTick: runner.cycleTick,
    ticksStandingStill: runner.ticksStandingStill,
    dying: runner.dying,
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
    foodsEaten: healer.foodsEaten,
    spawnedOn: healer.spawnedOn,
    dying: healer.dying,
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
