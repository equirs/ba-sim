import type { BurningSpec } from "../combat/burning-claw-spec";
import type { AttackRolls } from "../combat/rolls";
import type { Game, Participant } from "../game";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Healer } from "../penance/healers/healer";
import { penanceStep } from "../penance/penance-step";
import type { Direction, Runner } from "../penance/runners/runner";
import { sameTile, type Tile } from "../tile";
import { healerCounts } from "../waves";
import type { FixedChoices } from "./fixed-choices";
import { fixedBurningSpec, fixedClawSpec, fixedHit } from "./fixed-hits";
import { HealerChoices } from "./healer-choices";
import type { CalledRole, PidRoll, WaveRolls } from "./wave-rolls";

/** Plays a wave without randomness: the choices given, and a default for every other roll. */
export class FixedRolls implements WaveRolls {
  readonly healers: readonly HealerChoices[];
  // the calls each role heard, the latest last
  readonly #called = new Map<CalledRole, unknown[]>();
  #splashes = 0;

  constructor(
    private readonly game: Game,
    private readonly choices: FixedChoices,
  ) {
    const { total } = healerCounts(game.options.wave);
    this.healers = Object.entries(choices.healers ?? {}).map(([id, healer]) => {
      if (!(Number(id) >= 1 && Number(id) <= total)) {
        throw new Error(`wave ${game.options.wave} has no healer ${id}`);
      }
      return new HealerChoices(game, Number(id), healer);
    });
  }

  runnerMove(): Direction {
    return "south";
  }

  /** Defaults to the last in scroll order, since attackers taking lures is usually unwanted. */
  healerPlayer(seen: readonly Participant[], healer: Healer): Participant {
    return this.#choicesOf(healer)?.player(seen) ?? seen.at(-1)!;
  }

  /** Defaults to the runner that spawned first. */
  healerRunner(inRange: readonly Runner[], healer: Healer): Runner {
    return this.#choicesOf(healer)?.runner(inRange) ?? inRange[0]!;
  }

  /** Defaults to staying where its last spray left it. */
  healerRoam(_spawn: Tile, healer: Healer): Tile | null {
    return this.#choicesOf(healer)?.roam() ?? null;
  }

  narniaTile(far: readonly Tile[]): Tile {
    return far[0]!;
  }

  healerSide(sides: readonly Tile[], healer: Healer): Tile {
    return this.#firstOpen(sides, healer.position);
  }

  /** Picks the first in scroll order, usually an attacker. */
  combatPlayer(seen: readonly Participant[]): Participant {
    return seen[0]!;
  }

  combatRoam(): null {
    return null;
  }

  combatSide(sides: readonly Tile[], npc: CombatNpc): Tile {
    return this.#firstOpen(sides, npc.position);
  }

  playerHit(rolls: AttackRolls, defenceRoll: number): number {
    return fixedHit(this.choices.playerHits ?? "average", rolls, defenceRoll);
  }

  clawSpec(rolls: AttackRolls, defenceRoll: number): readonly number[] {
    return fixedClawSpec(this.choices.playerHits ?? "average", rolls, defenceRoll);
  }

  burningSpec(rolls: AttackRolls, defenceRoll: number): BurningSpec {
    const mode = this.choices.playerHits ?? "average";
    return { hits: fixedBurningSpec(mode, rolls, defenceRoll), burnChance: mode === "max" ? 1 : 0 };
  }

  burns(chance: number): boolean {
    return chance === 1;
  }

  penanceHit(rolls: AttackRolls, defenceRoll: number): number {
    return fixedHit(this.choices.penanceHits ?? "average", rolls, defenceRoll);
  }

  /** Alternates, from a splash that hurts. */
  splash(): boolean {
    return this.#splashes++ % 2 === 0;
  }

  eggSurvives(percent: number): boolean {
    return percent > 0;
  }

  eggDrop<T>(shapes: readonly T[]): T {
    return shapes[0]!;
  }

  /** Ties every PID, which leaves the players in scroll order with the scroller first. */
  pid(): PidRoll {
    return { pid: 0, ticks: Infinity };
  }

  /** Rotates through the calls, taking the one heard longest ago. */
  call<T>(role: CalledRole, options: readonly T[]): T {
    const called = this.#called.get(role) ?? [];
    const [next] = [...options].sort((a, b) => called.lastIndexOf(a) - called.lastIndexOf(b));
    this.#called.set(role, [...called, next]);
    return next!;
  }

  regenStart(): number {
    return 1;
  }

  #choicesOf(healer: Healer): HealerChoices | undefined {
    return this.healers.find(({ id }) => id === healer.id);
  }

  #firstOpen(sides: readonly Tile[], from: Tile): Tile {
    return sides.find((side) => sameTile(penanceStep(this.game, from, side), side)) ?? sides[0]!;
  }
}
