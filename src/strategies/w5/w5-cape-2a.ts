import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import {
  bowFor,
  clawsBefore,
  fightCombatNpcs,
  fightOne,
  tagWithBow,
  takeArrows,
  type FightPlan,
} from "ba-sim/utils/attacker";
import { chebyshev, sameTile, TICK } from "ba-sim/utils/basics";
import { runUpWest } from "ba-sim/utils/movement";
import { livingSpawnedFrom, spawnedFrom } from "ba-sim/utils/penance";
import { FIGHTER_SPAWN, RUN_UP_WEST_START, WEST_MOVEMENT_END } from "ba-sim/tiles";

// beside the ranger spawn, a tile south of the main's
const BY_THE_RANGERS = tile(17, 45);
// the 2a kills the 24s fighter, and the main the 24s ranger
const TWENTY_FOUR = 24.0;
// 1 south-west of the fighter spawn by 30.0, for the 30s fighter's spec
const BY_THE_FIGHTER_SPAWN = tile(FIGHTER_SPAWN.x - 1, FIGHTER_SPAWN.y - 1);
const THIRTY = 30.0;
const TO_THE_BLOCK = 32.4;
// beside the fighter spawn, once the last runner went another way
const BY_THE_FIGHTERS = tile(25, 47);
// a west movement ends by then, so a blocked runner has stopped short
const BLOCK_ENDS = 36.0;
// when a blocked or east last runner dies, which the main forces the check to with Nuff's certificate
const BLOCKED_END = "46.2";
const LAST_RUNNER = 5;
// the main's cape holds the last spawns until then
const LAST_SPAWN = 39.0;

// the 2a saves its specs for the last two fighters
const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, THIRTY);
const twentyFour = (npc: CombatNpcView) => spawnedFrom(npc, TWENTY_FOUR) && !spawnedFrom(npc, THIRTY);

// the last click that still runs to the tile by 30.0, with a spare tick
function leaveForTheFighterSpawn(a: AttackerApi): number {
  return THIRTY - TICK * (Math.ceil(chebyshev(a.me.position, BY_THE_FIGHTER_SPAWN) / 2) + 2);
}

function thirtySecond(a: AttackerApi, kind: "fighter" | "ranger"): CombatNpcView | undefined {
  return livingSpawnedFrom(a, kind, THIRTY);
}

// Bow tags the 30s ranger as it spawns, so it turns on the 2a during the main's cape, then claw specs the 30s fighter
// until leaving for the block
function* thirtySeconds(a: AttackerApi): ScriptSteps {
  yield* a.waitUntil(() => thirtySecond(a, "ranger") !== undefined || a.time > THIRTY);
  const ranger = thirtySecond(a, "ranger");
  if (ranger !== undefined) {
    yield* tagWithBow(a, ranger);
  }
  const fighter = thirtySecond(a, "fighter");
  if (fighter !== undefined) {
    yield* fightOne(a, fighter, { loadout: "claws", spec: true, done: () => a.time >= TO_THE_BLOCK });
  }
}

// Blocks a last runner that goes west and calls its end, or heads back to the fighters. One that goes east dies then
// too, which the 2a calls for the main, who can't see it. The call only matters for the 45 code, which the healer plays
// after alching its horn before stocking, since the 48 code's healers outlive the runner.
function* blockLastWest(a: AttackerApi): ScriptSteps {
  yield* a.send(a.clicks.walk(WEST_MOVEMENT_END));
  const first = yield* a.firstMovementOf(LAST_RUNNER);
  const healerAlched = a.game.players("healer").some(({ alchedOn }) => alchedOn !== null);
  if (first !== "west") {
    if (first === "east" && healerAlched) {
      a.chat(BLOCKED_END);
    }
    yield* a.send(a.clicks.walk(BY_THE_FIGHTERS));
    return;
  }
  a.note("attacker blocking");
  yield* a.waitUntilTime(BLOCK_ENDS);
  const runner = a.game.runner(LAST_RUNNER);
  if (runner !== undefined && !sameTile(runner.position, WEST_MOVEMENT_END) && healerAlched) {
    a.chat(BLOCKED_END);
  }
}

/**
 * Tags fresh rangers and bows them from beside the ranger spawn until 24.0, then fighters, leaving the 24s ranger to
 * the main. Gets 1 south-west of the fighter spawn by 30.0, bow tags the 30s ranger and claw specs the 30s fighter.
 * Then blocks a last runner that goes west and calls "46.2" for the 45 code, as for one that goes east. Claw specs the
 * last fighter, which the cape holds until 39.0.
 */
export default attackerScript({
  id: "w5-cape-2a",
  name: "Cape 2a",
  role: "attacker",
  waves: [5],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, RUN_UP_WEST_START);
    yield* runUpWest(a, BY_THE_RANGERS);
    const plan: FightPlan = {
      prefer: "ranger",
      loadout: (npc) => bowFor(a, npc),
      tagFresh: (npc) => npc.kind === "ranger",
      home: BY_THE_RANGERS,
      kiteTo: BY_THE_RANGERS,
      // only what's in bow range during the first call, so the 2a stays west
      chase: false,
    };
    yield* fightCombatNpcs(a, { ...plan, done: () => a.time >= TWENTY_FOUR });
    yield* fightCombatNpcs(a, {
      ...plan,
      prefer: "fighter",
      tagFresh: (npc) => npc.kind === "fighter",
      ready: clawsBefore(a, [THIRTY]),
      skip: (npc) => npc.kind === "ranger" && twentyFour(npc),
      done: () => a.time >= leaveForTheFighterSpawn(a),
    });
    yield* a.walkTo(BY_THE_FIGHTER_SPAWN);
    yield* thirtySeconds(a);
    yield* blockLastWest(a);
    const rest: FightPlan = {
      loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
      spec: specced,
      specFirst: true,
      ready: clawsBefore(a, [LAST_SPAWN]),
    };
    // the nearest first, which leaves no wounded 30s to wander off during the cape
    yield* fightCombatNpcs(a, { ...rest, done: () => a.time >= LAST_SPAWN });
    yield* fightCombatNpcs(a, { ...rest, prefer: "fighter" });
  },
});
