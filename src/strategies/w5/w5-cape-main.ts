import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps } from "ba-sim";
import { bowFor, clawsBefore, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { waveTick } from "ba-sim/utils/basics";
import { lastTypedTime } from "ba-sim/utils/calls";
import { runUpWest } from "ba-sim/utils/movement";
import { seenMoves, spawnedFrom } from "ba-sim/utils/penance";
import { holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn, which keeps the main from reluring healers
const BY_THE_RANGERS = tile(18, 44);
// the main claw specs the 24s ranger, and the 2a kills the 24s fighter
const TWENTY_FOUR = 24.0;
// the herblore cape goes on by then at the latest
const CAPE_ON = 27.0;
// stops a walk or kite first, since a cape started while moving stalls a tick longer
const STAND_STILL = 29.4;
// the stall starts on the call change tick, so the first call holds until 39.0
const CAPE_CLICK = 30.0;
const CAPE_END = 39.0;
// moves the 45.0 check to 46.2
const NUFFS_CLICK = 44.4;
const NUFFS_CHECK = 46.2;
const USUAL_END = 45.0;
const LAST_RUNNER = 5;

const twentyFour = (npc: CombatNpcView) => spawnedFrom(npc, TWENTY_FOUR) && !spawnedFrom(npc, CAPE_CLICK);
// the 6s and 12s fighters see the defender's mid start by the west logs, so the main tags them first
const SIX = 6.0;
const EIGHTEEN = 18.0;
const earlyFighter = (npc: CombatNpcView) =>
  npc.kind === "fighter" && spawnedFrom(npc, SIX) && !spawnedFrom(npc, EIGHTEEN);
const twentyFourRanger = (npc: CombatNpcView) => npc.kind === "ranger" && twentyFour(npc);
// the cape holds the last spawns until 39.0
const lastRanger = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, CAPE_END);

// the last time typed in friends chat by the role, e.g. the healers' end "48" or the 2a's blocked runner's "46.2"
function typedEnd(m: AttackerApi, role: "healer" | "attacker"): number | null {
  return lastTypedTime(m, role);
}

// A last runner that goes east, or west into the 2a's block, reaches the trap food two ticks after the multikill and dies
// at 46.2, which the 2a calls. Healers called past 45.0 or a runner past the block need the check forced.
function* forceWaveEnd(m: AttackerApi): ScriptSteps {
  const direction = seenMoves(m, LAST_RUNNER)[0];
  const blocked = typedEnd(m, "attacker") === NUFFS_CHECK;
  const healersLate = (typedEnd(m, "healer") ?? 0) > USUAL_END;
  if (!healersLate && blocked && m.me.canStall("nuffs-study")) {
    yield* m.stall("nuffs-study");
    yield* m.waitUntilTime(NUFFS_CHECK);
  }
  if (healersLate || (direction !== undefined && direction !== "south")) {
    // the healers are out of view from the ranger spawn
    const healersEnd = () => {
      const end = typedEnd(m, "healer");
      return end === null ? null : waveTick(end);
    };
    yield* holdWaveEndCheck(m, undefined, healersEnd);
  }
}

function* wearCape(m: AttackerApi): ScriptSteps {
  const wield = m.clicks.wield("herblore-cape");
  if (wield.length > 0) {
    yield* m.send(...wield);
  }
}

/**
 * Tags fresh fighters and bows them from beside the ranger spawn, so they come over to the rangers. Claw specs the 24s
 * ranger, wears the herblore cape once that's done (27.0 at the latest), and stands still to emote at 30.0, which
 * holds the first call until 39.0. Claw specs the last ranger and kills rangers after the cape. At 44.4 it studies
 * Nuff's certificate for a last runner due at 46.2, or forces the check when the healers' typed end comes later.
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
      // only what's in bow range during the first call, so the main stays west
      chase: false,
    };
    // rangers wait while an early fighter is untagged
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
      // the 24s ranger alone while it's up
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
