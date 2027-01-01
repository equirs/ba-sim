import type { PresetWave } from "../../src/scripting/preset";
import {
  CALLS,
  formatCall,
  formatMisses,
  formatNpcChoice,
  formatRunners,
} from "../../src/scripting/run/fixed-shorthand";
import type { FixedWave, NpcShorthand } from "../../src/scripting/run/play-fixed";
import { play, type SweepResult } from "../../src/scripting/run/sweep";
import type { Game, Participant } from "../../src/sim/game";
import type { CombatNpc } from "../../src/sim/penance/combat-npcs/combat-npc";
import { luresSeat, type PlayerLure } from "../../src/sim/penance/healers/healer-control";
import type { ChoosingKind, CombatNpcId, NpcChoice } from "../../src/sim/rolls/fixed-choices";
import { waveTick } from "../../src/sim/wave/schedule";

/** A seeded wave to turn into fixed choices. */
export interface SeededWave {
  readonly team: PresetWave;
  readonly seed: number;
  readonly runners: readonly string[];
  readonly until: number | undefined;
  readonly potted: boolean;
}

const PLAYER_LURES: readonly PlayerLure[] = ["main", "second", "healer", "collector", "defender"];

// each kind's choices by npc id
type Chosen = Readonly<Record<ChoosingKind, Map<number, string[]>>>;

/** Plays the seeded wave, and returns its result with the choices it rolled. */
export function recordChoices(wave: SeededWave): { result: SweepResult; fixed: FixedWave } {
  const chosen: Chosen = { healer: new Map(), fighter: new Map(), ranger: new Map() };
  const misses: CombatNpcId[] = [];
  const calls: Record<keyof typeof CALLS, string>[] = [];
  let runners: string[] = [];
  const result = play(
    {
      ...wave.team,
      depth: 0,
      seed: wave.seed,
      attackersPotted: wave.potted,
      ...(wave.until === undefined ? {} : { maxTicks: waveTick(wave.until) }),
    },
    wave.runners,
    (game) => {
      if (calls.length === 0) {
        recordNpcs(game, chosen);
        recordMisses(game, misses);
      }
      if (game.callStarts.length > calls.length) {
        calls.push({ a: game.attackCall, h: game.poisonCall, c: game.eggCall, d: game.call });
      }
      runners = game.runners.freeMovements();
    },
  );
  const fixed = {
    runners: formatRunners(runners),
    healers: shorthand(chosen.healer),
    fighters: shorthand(chosen.fighter),
    rangers: shorthand(chosen.ranger),
    misses: formatMisses(misses),
    calls: {
      a: calls.map(({ a }) => formatCall(a, CALLS.a)).join(" "),
      h: calls.map(({ h }) => formatCall(h, CALLS.h)).join(" "),
      c: calls.map(({ c }) => formatCall(c, CALLS.c)).join(" "),
      d: calls.map(({ d }) => formatCall(d, CALLS.d)).join(" "),
    },
    potted: wave.potted,
    ...(wave.until === undefined ? {} : { until: wave.until }),
  };
  return { result, fixed };
}

function shorthand(npcs: ReadonlyMap<number, readonly string[]>): NpcShorthand {
  return Object.fromEntries([...npcs].map(([id, choices]) => [id, choices.join(" ")]));
}

// writes down the npcs' rolled targets and roams. They spawn after the first tick, so none are missed
function recordNpcs(game: Game, chosen: Chosen): void {
  const { rolls } = game;
  const add = (kind: ChoosingKind, id: number, choice: NpcChoice) => {
    chosen[kind].set(id, [...(chosen[kind].get(id) ?? []), formatNpcChoice(choice)]);
  };
  const player = ({ seat }: Participant): NpcChoice => ({
    kind: "player",
    player: PLAYER_LURES.find((lure) => luresSeat(lure, seat))!,
  });
  const { healerPlayer, healerRunner, healerRoam, combatPlayer, combatRoam } = rolls;
  rolls.healerPlayer = (seen, healer) => {
    const picked = healerPlayer.call(rolls, seen, healer);
    add("healer", healer.id, player(picked));
    return picked;
  };
  rolls.healerRunner = (inRange, healer) => {
    const picked = healerRunner.call(rolls, inRange, healer);
    add("healer", healer.id, { kind: "runner", runner: picked.id });
    return picked;
  };
  rolls.healerRoam = (spawn, healer) => {
    const to = healerRoam.call(rolls, spawn, healer);
    if (to !== null) {
      add("healer", healer.id, { kind: "roam", to, on: game.ticks });
    }
    return to;
  };
  rolls.combatPlayer = (seen, npc) => {
    const picked = combatPlayer.call(rolls, seen, npc);
    add(npc.kind, npc.id, player(picked));
    return picked;
  };
  rolls.combatRoam = (npc) => {
    const to = combatRoam.call(rolls, npc);
    if (to !== null) {
      add(npc.kind, npc.id, { kind: "roam", to, on: game.ticks });
    }
    return to;
  };
}

// writes down each fighter or ranger that a hit misses, in order. A spec counts once if every hit in it misses
function recordMisses({ rolls }: Game, misses: CombatNpcId[]): void {
  const add = ({ kind, id }: CombatNpc, missed: boolean) => {
    if (missed) {
      misses.push({ kind, id });
    }
  };
  const { playerHit, clawSpec } = rolls;
  rolls.playerHit = (attack, defenceRoll, npc) => {
    const damage = playerHit.call(rolls, attack, defenceRoll, npc);
    add(npc, damage === 0);
    return damage;
  };
  rolls.clawSpec = (attack, defenceRoll, npc) => {
    const damage = clawSpec.call(rolls, attack, defenceRoll, npc);
    add(
      npc,
      damage.every((hit) => hit === 0),
    );
    return damage;
  };
}
