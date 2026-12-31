import type { BurningSpec } from "../combat/burning-claw-spec";
import type { AttackRolls } from "../combat/rolls";
import type { Game, Participant } from "../game";
import type { CombatNpc } from "../penance/combat-npcs/combat-npc";
import type { Healer } from "../penance/healers/healer";
import { penanceStep } from "../penance/penance-step";
import type { Direction, Runner } from "../penance/runners/runner";
import { sameTile, type Tile } from "../tile";
import { fighterCounts, healerCounts, rangerCounts } from "../waves";
import type { ChoosingKind, CombatNpcId, FixedChoices, HitRolls, NpcChoiceLists } from "./fixed-choices";
import { fixedBurningSpec, fixedClawSpec, fixedHit } from "./fixed-hits";
import { NpcChoices } from "./npc-choices";
import type { CalledRole, PidRoll, WaveRolls } from "./wave-rolls";

/** Plays a wave without randomness: the choices given, and a default for every other roll. */
export class FixedRolls implements WaveRolls {
  readonly npcs: readonly NpcChoices[];
  /** The misses still to come. */
  readonly misses: CombatNpcId[];
  // the calls each role heard, the latest last
  readonly #called = new Map<CalledRole, unknown[]>();
  #splashes = 0;

  constructor(
    private readonly game: Game,
    private readonly choices: FixedChoices,
  ) {
    this.npcs = [
      ...npcChoices(game, "healer", choices.healers),
      ...npcChoices(game, "fighter", choices.fighters),
      ...npcChoices(game, "ranger", choices.rangers),
    ];
    this.misses = [...(choices.misses ?? [])];
    for (const { kind, id } of this.misses) {
      checkSpawns(game, kind, id);
    }
  }

  runnerMove(): Direction {
    return "south";
  }

  /** Defaults to the last in scroll order, since attackers taking lures is usually unwanted. */
  healerPlayer(seen: readonly Participant[], healer: Healer): Participant {
    return this.#choicesOf("healer", healer.id)?.player(seen) ?? seen.at(-1)!;
  }

  /** Defaults to the runner that spawned first. */
  healerRunner(inRange: readonly Runner[], healer: Healer): Runner {
    return this.#choicesOf("healer", healer.id)?.runner(inRange) ?? inRange[0]!;
  }

  /** Defaults to staying where its last spray left it. */
  healerRoam(_spawn: Tile, healer: Healer): Tile | null {
    return this.#choicesOf("healer", healer.id)?.roam() ?? null;
  }

  narniaTile(far: readonly Tile[]): Tile {
    return far[0]!;
  }

  healerSide(sides: readonly Tile[], healer: Healer): Tile {
    return this.#firstOpen(sides, healer.position);
  }

  /** Defaults to the first in scroll order, usually an attacker. */
  combatPlayer(seen: readonly Participant[], { kind, id }: CombatNpc): Participant {
    return this.#choicesOf(kind, id)?.player(seen) ?? seen[0]!;
  }

  /** Defaults to staying at its spawn. */
  combatRoam({ kind, id }: CombatNpc): Tile | null {
    return this.#choicesOf(kind, id)?.roam() ?? null;
  }

  combatSide(sides: readonly Tile[], npc: CombatNpc): Tile {
    return this.#firstOpen(sides, npc.position);
  }

  playerHit(rolls: AttackRolls, defenceRoll: number, npc: CombatNpc): number {
    return fixedHit(this.#playerHits(npc), rolls, defenceRoll);
  }

  clawSpec(rolls: AttackRolls, defenceRoll: number, npc: CombatNpc): readonly number[] {
    return fixedClawSpec(this.#playerHits(npc), rolls, defenceRoll);
  }

  burningSpec(rolls: AttackRolls, defenceRoll: number, npc: CombatNpc): BurningSpec {
    const mode = this.#playerHits(npc);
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

  #choicesOf(kind: ChoosingKind, id: number): NpcChoices | undefined {
    return this.npcs.find((npc) => npc.kind === kind && npc.id === id);
  }

  // how the next hit on the npc rolls, which uses up a miss
  #playerHits(npc: CombatNpc): HitRolls {
    const i = this.misses.findIndex(({ kind, id }) => kind === npc.kind && id === npc.id);
    if (i === -1) {
      return this.choices.playerHits ?? "average";
    }
    this.misses.splice(i, 1);
    return "miss";
  }

  #firstOpen(sides: readonly Tile[], from: Tile): Tile {
    return sides.find((side) => sameTile(penanceStep(this.game, from, side), side)) ?? sides[0]!;
  }
}

const COUNTS = { healer: healerCounts, fighter: fighterCounts, ranger: rangerCounts } as const;

function npcChoices(game: Game, kind: ChoosingKind, lists: NpcChoiceLists = {}): NpcChoices[] {
  return Object.entries(lists).map(([id, choices]) => {
    checkSpawns(game, kind, Number(id));
    return new NpcChoices(game, kind, Number(id), choices);
  });
}

function checkSpawns(game: Game, kind: ChoosingKind, id: number): void {
  const { wave } = game.options;
  if (!(id >= 1 && id <= COUNTS[kind](wave).total)) {
    throw new Error(`wave ${wave} has no ${kind} ${id}`);
  }
}
