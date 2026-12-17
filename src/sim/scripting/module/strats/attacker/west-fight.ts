import type { CombatKind, CombatNpcView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { sameTile } from "../../core/tile";
import { RUN_UP_WEST, runUpWest, type RunUp } from "../moving/run-up";
import { takeArrows } from "./attacking";
import { combatCleared } from "../penance/combat-npcs";
import { fightCombatNpcs } from "./fight-loop";
import { clawsBefore, darkBowLast, type FightPlan, type LastBow, type Loadout } from "./fighting";
import { spawnedFrom } from "../penance/combat-npcs";
import { rpCalledBy, stopWhen } from "../calls/rp-lures";
import { SpecLures } from "./spec-lures";
import { bowFor } from "./venator";
import { waveTick } from "../../core/time";
import type { OffLimits } from "./off-limits";

const FIRST_CALL_END = 30.6;
// the spawns of the second call
const SECOND_CALL = 30.0;
const THIRD_CALL = 60.0;
// the rapid 3rd age bow's ticks between attacks
const BOW_TICKS = 3;

/** An attacker's fight from the west side in the first call, with the npcs of its kind it claw specs. */
export interface WestStart {
  readonly kind: CombatKind;
  /** West of the ranger spawn, headed for at once, so first call healers don't relure onto the attacker (user). */
  readonly home: Tile;
  /** The spawn times of the npcs the attacker claw specs. */
  readonly specs: readonly number[];
  readonly tagFresh?: (npc: CombatNpcView) => boolean;
  /** Leaves the npcs this holds for alone, e.g. a ranger until a fighter is tagged (`tagSpawnFirst`). */
  readonly skip?: (npc: CombatNpcView) => boolean;
  readonly tagAt?: FightPlan["tagAt"];
  /** Never stands on these tiles, e.g. the healer spawn's sight on W10 (`inSpawnSight`). */
  readonly offLimits?: OffLimits;
  /** The run-up from wave 2 on by default. */
  readonly runUp?: RunUp;
}

/** An attacker's fight on waves 7 and 8, from the west side in the first call to the dark bow on the last spawn. */
export interface WestFight extends WestStart {
  readonly lastSpawn: number;
  readonly darkBowTile: Tile;
  readonly leaveForDarkBow: number;
  /** A last npc of the kind still alive at the leave time gets finished until this. */
  readonly latestLeave: number;
  /** Whether a 3rd age bow shot tags the last spawn before the dark bow (user, wave 8's 48s ranger). */
  readonly tagBeforeDarkBow?: true;
  /** Whether the attacker leaves the last spawn to the other attacker, e.g. to keep an rp lured (user). */
  readonly skipDarkBow?: () => boolean;
  /** The bow for the last spawn, the dark bow by default (e.g. the W8 X main's magic shortbow spec). */
  readonly lastBow?: LastBow;
}

/**
 * Fights from the west like {@link fightWest}, then dark bows the last spawn of its kind. With the other attacker gone
 * with an rp healer, it fights every fighter and ranger left instead (user).
 *
 * @example
 * ```ts
 * import { teammateScript, tile } from "ba-sim";
 * import { fightWestThenDarkBow } from "ba-sim/strats";
 *
 * export default teammateScript({
 *   id: "rangers",
 *   name: "Rangers",
 *   role: "attacker",
 *   waves: [7],
 *   *run(a) {
 *     yield* fightWestThenDarkBow(a, {
 *       kind: "ranger",
 *       home: tile(16, 45),
 *       specs: [30.0, 36.0],
 *       lastSpawn: 42.0,
 *       darkBowTile: tile(26, 36),
 *       leaveForDarkBow: 37.8,
 *       latestLeave: 39.6,
 *     });
 *   },
 * });
 * ```
 */
export function* fightWestThenDarkBow(a: PlayerApi, fight: WestFight, resumed = false): ScriptSteps {
  const kindAlive = () => a.game.combatNpcs.some((npc) => npc.kind === fight.kind && !npc.dying);
  const alone = () => rpCalledBy(a, "attacker");
  const done = () =>
    alone() ? combatCleared(a) : (a.time >= fight.leaveForDarkBow && !kindAlive()) || a.time >= fight.latestLeave;
  yield* fightWest(a, fight, { done, resumed });
  const skip = fight.skipDarkBow ?? (() => false);
  if (!alone() && !(yield* stopWhen(skip, bowBeforeDarkBow(a, fight)))) {
    const last = { tag: fight.tagBeforeDarkBow === true, bow: fight.lastBow ?? "dark-bow" };
    yield* stopWhen(skip, darkBowLast(a, fight.kind, fight.lastSpawn, last));
  }
}

/** How long {@link fightWest} fights, and what it attacks the npcs it doesn't claw spec with. */
export interface WestFightPlan {
  readonly done: () => boolean;
  /** Whether the run-up and first call were fought already, e.g. after leading an rp. */
  readonly resumed?: boolean;
  /** The bow {@link bowFor} picks by default. */
  readonly loadout?: (npc: CombatNpcView) => Loadout;
}

/**
 * Takes arrows, fights in the first call from the west and after it anywhere until `done`, claw speccing its kind's
 * npcs from the spawn times. Fresh or wandering npcs of its kind get a bow tag at once, except the ones it claw specs,
 * so they don't stray east.
 */
export function* fightWest(
  a: PlayerApi,
  fight: WestStart,
  { done, resumed = false, loadout }: WestFightPlan,
): ScriptSteps {
  const { kind, home, specs } = fight;
  const specced = (npc: CombatNpcView) =>
    npc.kind === kind && specs.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));
  const plan: FightPlan = {
    prefer: kind,
    loadout: (npc) => (specced(npc) ? "claws" : (loadout?.(npc) ?? bowFor(a, npc))),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(a, specs),
    home,
    tagWandering: (npc) => npc.kind === kind && !specced(npc),
    // the second call's fighters, which a main far from their spawn tags to bring in (user)
    ...(kind === "fighter" ? { lures: new SpecLures(specs.filter((at) => at >= SECOND_CALL && at < THIRD_CALL)) } : {}),
    ...(fight.tagFresh === undefined ? {} : { tagFresh: fight.tagFresh }),
    ...(fight.skip === undefined ? {} : { skip: fight.skip }),
    ...(fight.offLimits === undefined ? {} : { offLimits: fight.offLimits }),
    ...(fight.tagAt === undefined ? {} : { tagAt: fight.tagAt }),
  };
  // Only what's in bow range during the first call, walking on toward home between attacks, so the attacker gets west
  // soon and keeps hitting (user). Combat npcs left alone would wander the arena.
  if (!resumed) {
    const runUp = fight.runUp ?? RUN_UP_WEST;
    yield* takeArrows(a, runUp.start);
    yield* runUpWest(a, home, runUp);
    yield* fightCombatNpcs(a, { ...plan, chase: false, kiteTo: home, done: () => a.time >= FIRST_CALL_END });
  }
  yield* fightCombatNpcs(a, { ...plan, done });
}

// bows any npc in range on the way to the dark bow tile while the bow is ready again by the last spawn (user)
function* bowBeforeDarkBow(a: PlayerApi, { darkBowTile, lastSpawn }: WestFight): ScriptSteps {
  const spawn = waveTick(lastSpawn);
  yield* a.send(a.clicks.walk(darkBowTile));
  yield* fightCombatNpcs(a, {
    loadout: () => "bow",
    chase: false,
    home: darkBowTile,
    kiteTo: darkBowTile,
    done: () => Math.max(a.tick + 1, a.me.attackReadyOn) + BOW_TICKS > spawn,
  });
  // a bow shot stops the walk
  if (!sameTile(a.me.position, darkBowTile)) {
    yield* a.send(a.clicks.walk(darkBowTile));
  }
}
