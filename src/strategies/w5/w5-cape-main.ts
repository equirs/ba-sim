import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { waveTick } from "ba-sim/utils/basics";
import { lastTypedTime } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves, spawnedFrom } from "ba-sim/utils/penance";
import { holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn, keeps you from reluring healers
const BY_THE_RANGERS = tile(18, 44);
// main specs the 24s ranger, 2a kills the 24s fighter
const TWENTY_FOUR = 24.0;
// herblore cape on by now at the latest
const CAPE_ON = 27.0;
// stop moving first, caping while moving stalls a tick longer
const STAND_STILL = 29.4;
// stall on the call change tick to hold the first call until 39.0
const CAPE_CLICK = 30.0;
const CAPE_END = 39.0;
// moves the 45.0 check to 46.2
const NUFFS_CLICK = 44.4;

const twentyFour = (npc: CombatNpcView) => spawnedFrom(npc, TWENTY_FOUR) && !spawnedFrom(npc, CAPE_CLICK);
// 6s and 12s fighters can see the def's mid start by the west logs, so tag them first
const SIX = 6.0;
const EIGHTEEN = 18.0;
const earlyFighter = (npc: CombatNpcView) =>
  npc.kind === "fighter" && spawnedFrom(npc, SIX) && !spawnedFrom(npc, EIGHTEEN);
const twentyFourRanger = (npc: CombatNpcView) => npc.kind === "ranger" && twentyFour(npc);
// your cape delays the last spawns until 39.0
const lastRanger = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, CAPE_END);

/**
 * Camp beside the ranger spawn, tag fighters to bring them over. Claw spec the 24s ranger.
 * Herblore cape on by 27.0, emote at 30.0 to hold the first call until 39.0. Claw spec the last ranger after.
 * Nuff's at 44.4 if the last runner is due at 46.2, or force the check if healers end later.
 */
export default attackerScript({
  id: "w5-cape-main",
  name: "Cape main",
  role: "attacker",
  waves: [5],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* takeArrows(m, RUN_UP_WEST_START);
    yield* runUpWest(m, BY_THE_RANGERS);
    const plan: FightPlan = {
      prefer: "fighter",
      loadout: (npc) => (twentyFourRanger(npc) ? "claws" : bowFor(m, npc)),
      spec: twentyFourRanger,
      specFirst: true,
      ready: clawsBefore(m, [TWENTY_FOUR]),
      tagFresh: (npc) => npc.kind === "fighter" && !twentyFour(npc),
      home: BY_THE_RANGERS,
      kiteTo: BY_THE_RANGERS,
      // only shoot what's in range during the first call, stay west
      chase: false,
    };
    // leave rangers until early fighters are tagged
    const untagged = () =>
      m.game.combatNpcs.some((npc) => earlyFighter(npc) && !npc.dying && npc.hitsplats.length === 0);
    yield* fightCombatNpcs(m, {
      ...plan,
      skip: (npc) => npc.kind === "ranger" && untagged(),
      done: () => m.time >= TWENTY_FOUR,
    });
    const rangerLeft = () => m.game.combatNpcs.some((npc) => !npc.dying && twentyFourRanger(npc));
    yield* fightCombatNpcs(m, {
      ...plan,
      prefer: "ranger",
      ready: () => "bow",
      // only the 24s ranger while it's up
      skip: (npc) => (npc.kind === "fighter" && twentyFour(npc)) || (rangerLeft() && !twentyFour(npc)),
      done: () => m.time >= CAPE_ON || (m.time > TWENTY_FOUR && !rangerLeft()),
    });
    yield* wearCape(m);
    yield* fightCombatNpcs(m, { ...plan, done: () => m.time >= STAND_STILL });
    yield* m.send(m.clicks.walk(m.me.position));
    yield* m.waitUntilTime(CAPE_CLICK);
    yield* m.expectedStall("herblore-cape");
    yield* m.waitUntilTime(CAPE_END);
    const rangers: FightPlan = {
      prefer: "ranger",
      loadout: (npc) => (lastRanger(npc) ? "claws" : bowFor(m, npc)),
      spec: lastRanger,
      specFirst: true,
    };
    yield* fightCombatNpcs(m, { ...rangers, done: () => m.time >= NUFFS_CLICK });
    yield* forceWaveEnd(m);
    yield* fightCombatNpcs(m, rangers);
  },
});

function* wearCape(m: AttackerApi): ScriptSteps {
  const wield = m.clicks.wield("herblore-cape");
  if (wield.length > 0) {
    yield* m.send(...wield);
  }
}

const NUFFS_CHECK = 46.2;
const USUAL_END = 45.0;

// A last runner that's e or blocked w misses the multi and dies at 46.2, 2a calls it. If healers end past 45.0 or a
// runner got past the block, force the check.
function* forceWaveEnd(m: AttackerApi): ScriptSteps {
  const direction = seenMoves(m, m.game.runnersTotal)[0];
  const blocked = typedEnd(m, "attacker") === NUFFS_CHECK;
  const healersLate = (typedEnd(m, "healer") ?? 0) > USUAL_END;
  if (!healersLate && blocked && m.me.canStall("nuffs-study")) {
    yield* m.stall("nuffs-study");
    yield* m.waitUntilTime(NUFFS_CHECK);
  }
  if (healersLate || (direction !== undefined && direction !== "south")) {
    // can't see healers from the ranger spawn
    const healersEnd = () => {
      const end = typedEnd(m, "healer");
      return end === null ? null : waveTick(end);
    };
    yield* holdWaveEndCheck(m, undefined, healersEnd);
  }
}

// last time typed by the role, e.g. healer's "48" or 2a's "46.2" for a blocked runner
function typedEnd(m: AttackerApi, role: "healer" | "attacker"): number | null {
  return lastTypedTime(m, role);
}
