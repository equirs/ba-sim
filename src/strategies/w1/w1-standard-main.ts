import { attackerScript, type AttackerApi, type CombatNpcView, type ScriptSteps, type TutorialSlide } from "ba-sim";
import {
  clawsBefore,
  fightCombatNpcs,
  takeArrows,
  tagThenClawSpec,
  withinClickRange,
  type FightPlan,
} from "ba-sim/utils/attacker";
import { eachTick, timedTutorials, type TimedTutorial } from "ba-sim/utils/basics";
import { livingCombatNpc, spawnedFrom } from "ba-sim/utils/penance";
import { endWithLobbyWalk } from "ba-sim/utils/wave-end";
import { FAKE_XP_DROPS_TIP, LOADOUT_TIP, RUN_UP_TUTORIAL } from "ba-sim/presets";
import { FIGHTER_CAVE, FIGHTER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// last spawn, claw spec these
const LAST_SPAWN = 24.0;
const lastFighter = (npc: CombatNpcView) => npc.kind === "fighter" && spawnedFrom(npc, LAST_SPAWN);

/**
 * Grab arrows, run up west side. Tag 6s fighter (claw spec if it doesn't die), kill fighters, claw spec last one at 24s.
 * Wave ends naturally, just end it with movement.
 */
export default attackerScript({
  id: "w1-standard-main",
  name: "Standard main",
  role: "attacker",
  waves: [1],
  formats: ["DuoAtt"],
  tutorials: () => TUTORIALS.map(({ slide }) => slide),
  *run(m) {
    m.keepCalling();
    yield* eachTick(timedTutorials(m, TUTORIALS), killFighters(m));
  },
});

function* killFighters(m: AttackerApi): ScriptSteps {
  // claw specs on w1 don't require scb pots, they're guaranteed to kill at level 5 attacker
  yield* takeArrows(m, RUN_UP_WEST_START, ["divine-ranging"]);
  yield* m.waitUntilTime(6.0);
  yield* m.startWalking(FIGHTER_CAVE);
  // wait until a tick before we're in tagging range to attack
  yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "fighter", 1)));
  yield* tagThenClawSpec(m, livingCombatNpc(m, "fighter", 1)!);
  const plan: FightPlan = {
    prefer: "fighter",
    loadout: (npc) => (lastFighter(npc) ? "claws-only" : "bow"),
    spec: lastFighter,
    ready: clawsBefore(m, [LAST_SPAWN], "claws-only"),
    home: FIGHTER_CAVE,
  };
  yield* endWithLobbyWalk(m, fightCombatNpcs(m, plan));
}

//#region tutorials

const WELCOME: TutorialSlide = {
  title: "Welcome to main",
  body:
    "As the scroller of your team, you're responsible for starting and ending waves on time. This intimidates new players, " +
    "but it's not so hard once you get into the rhythm of it. You also don't need to be a decked-out maxed main like the default setup shows.",
  tip: LOADOUT_TIP,
};
const TAG: TutorialSlide = {
  title: "Tag the 6s fighter",
  body:
    "Normally you want to tag the 6s rangers since they can be hit 1t sooner, but on wave 1, killing both the 6s spawns is critical.\n\n" +
    "Click the first fighter once you're about to pass the cannon. If it's still alive, spec it so that you get an 18s fighter spawn.\n\n" +
    "Claw specs will always kill on wave 1. You don't need to switch to other melee gear or use a melee-boosting pot for this wave.",
  tip: FAKE_XP_DROPS_TIP,
  points: [{ at: { kind: "fighter", id: 1 }, label: "Tag" }],
};
const HELPING_THE_2A: TutorialSlide = {
  title: "Help the 2a out",
  body:
    "You and the 2a work together to clear the combat penance. If you see the 2a struggling with DPS, help them kill off rangers. " +
    "The 2a should be doing the same for you.",
};
const LAST_FIGHTER: TutorialSlide = {
  title: "Spec the 24s fighter",
  body:
    "Switch to your spec weapon and approach the fighter spawn before the 24s mark, then spec that last fighter ASAP. Fighters and rangers need to die by 30.0, " +
    "and their death animations are long, especially if they die while moving. You'll want to save your specs for later spawns in most waves.",
  points: [{ at: { kind: "tile", tile: FIGHTER_SPAWN }, label: "24s" }],
};
const WAVE_END: TutorialSlide = {
  title: "Move at the wave end",
  body:
    "Wave 1 ends on a natural 30.0, so you don't need to force it.\n\n" +
    "You want to be moving when it ends, so that your character automatically starts moving towards the ladder into the next wave as you spawn out.",
};
const TUTORIALS: readonly TimedTutorial[] = [
  { at: 3.0, slide: WELCOME },
  RUN_UP_TUTORIAL,
  { at: 8.4, slide: TAG },
  { at: 12.6, slide: HELPING_THE_2A },
  { at: 21.6, slide: LAST_FIGHTER },
  { at: 26.4, slide: WAVE_END },
];

//#endregion
