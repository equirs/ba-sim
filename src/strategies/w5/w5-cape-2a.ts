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

// beside the ranger spawn, 1s of the main
const BY_THE_RANGERS = tile(17, 45);
// 2a kills the 24s fighter, main kills the 24s ranger
const TWENTY_FOUR = 24.0;
const BY_THE_FIGHTER_SPAWN = tile(FIGHTER_SPAWN.x - 1, FIGHTER_SPAWN.y - 1);
const THIRTY = 30.0;
// main's cape delays the last spawns until here
const LAST_SPAWN = 39.0;

// save specs for the last two fighters
const specced = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, THIRTY);
const twentyFour = (npc: CombatNpcView) => spawnedFrom(npc, TWENTY_FOUR) && !spawnedFrom(npc, THIRTY);

/**
 * Camp beside the ranger spawn, rangers first until 24.0, then fighters. Leave the 24s ranger to the main.
 * Be at the fighter spawn by 30.0, tag the 30s ranger, claw spec the 30s fighter. Block the last runner if it's w and
 * call "46.2" for the 45 code (same if it's e). Claw spec the last fighter at 39.0.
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
      // only shoot what's in range during the first call, stay west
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
    // nearest first so a wounded 30s doesn't wander off during the cape
    yield* fightCombatNpcs(a, { ...rest, done: () => a.time >= LAST_SPAWN });
    yield* fightCombatNpcs(a, { ...rest, prefer: "fighter" });
  },
});

// last click that still gets you there by 30.0, with a tick to spare
function leaveForTheFighterSpawn(a: AttackerApi): number {
  return THIRTY - TICK * (Math.ceil(chebyshev(a.me.position, BY_THE_FIGHTER_SPAWN) / 2) + 2);
}

const TO_THE_BLOCK = 32.4;

// tag the 30s ranger as it spawns so it's on you during the cape, then claw spec the 30s fighter until it's time to
// block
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

function thirtySecond(a: AttackerApi, kind: "fighter" | "ranger"): CombatNpcView | undefined {
  return livingSpawnedFrom(a, kind, THIRTY);
}

// go beside the fighter spawn if the last runner wasn't w
const BY_THE_FIGHTERS = tile(25, 47);
// w movement ends by now, so a blocked runner has stopped short
const BLOCK_ENDS = 36.0;
// when a blocked or e last runner dies, main forces the check to this with Nuff's
const BLOCKED_END = "46.2";

// Block the last runner if it's w, otherwise go back to fighters. If it's blocked or e, call its end for the main, who
// can't see it. Only matters for the 45 code, which you know by the healer alching their horn. With the 48 code,
// healers outlive the runner.
function* blockLastWest(a: AttackerApi): ScriptSteps {
  yield* a.startWalking(WEST_MOVEMENT_END);
  const first = yield* a.firstMovementOf(a.game.runnersTotal);
  const healerAlched = a.game.players("healer").some(({ alchedOn }) => alchedOn !== null);
  if (first !== "west") {
    if (first === "east" && healerAlched) {
      a.chat(BLOCKED_END);
    }
    yield* a.startWalking(BY_THE_FIGHTERS);
    return;
  }
  a.note("attacker blocking");
  yield* a.waitUntilTime(BLOCK_ENDS);
  const runner = a.game.runner(a.game.runnersTotal);
  if (runner !== undefined && !sameTile(runner.position, WEST_MOVEMENT_END) && healerAlched) {
    a.chat(BLOCKED_END);
  }
}
