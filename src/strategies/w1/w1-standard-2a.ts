import { attackerScript, type AttackerApi, type CombatNpcView, type ScriptSteps, type TutorialSlide } from "ba-sim";
import { clawsBefore, fightCombatNpcs, takeArrows, tagThenClawSpec, withinClickRange } from "ba-sim/utils/attacker";
import { eachTick, timedTutorials, type TimedTutorial } from "ba-sim/utils/basics";
import { livingCombatNpc, spawnedFrom } from "ba-sim/utils/penance";
import { FAKE_XP_DROPS_TIP, LOADOUT_TIP, RUN_UP_TUTORIAL } from "ba-sim/presets";
import { BY_THE_RANGER_SPAWN, RANGER_SPAWN, RUN_UP_WEST_START } from "ba-sim/tiles";

// last spawn, claw spec these
const LAST_SPAWN = 24.0;
const lastRanger = (npc: CombatNpcView) => npc.kind === "ranger" && spawnedFrom(npc, LAST_SPAWN);

/**
 * Grab arrows, run up west side, tag (and if not dead, spec) 6s ranger. Continue killing rangers, spec last one at 24s.
 */
export default attackerScript({
  id: "w1-standard-2a",
  name: "Standard 2a",
  role: "attacker",
  waves: [1],
  formats: ["DuoAtt"],
  tutorials: () => TUTORIALS.map(({ slide }) => slide),
  *run(m) {
    m.keepCalling();
    yield* eachTick(timedTutorials(m, TUTORIALS), killRangers(m));
  },
});

function* killRangers(m: AttackerApi): ScriptSteps {
  // claw specs on w1 don't require scb pots, they're guaranteed to kill at level 5 attacker
  yield* takeArrows(m, RUN_UP_WEST_START, ["divine-ranging"]);
  yield* m.waitUntilTime(6.0);
  yield* m.startWalking(BY_THE_RANGER_SPAWN);
  // wait until a tick before we're in tagging range to attack
  yield* m.waitUntil(() => withinClickRange(m, livingCombatNpc(m, "ranger", 1)));
  yield* tagThenClawSpec(m, livingCombatNpc(m, "ranger", 1)!);
  yield* fightCombatNpcs(m, {
    prefer: "ranger",
    loadout: (npc) => (lastRanger(npc) ? "claws-only" : "bow"),
    spec: lastRanger,
    ready: clawsBefore(m, [LAST_SPAWN], "claws-only"),
    home: BY_THE_RANGER_SPAWN,
  });
}

//#region tutorials

const WELCOME: TutorialSlide = {
  title: "Welcome to 2a",
  body:
    "People yawn when they're on 2nd attacker duty, but you're still a crucial part of the team. Your main job is to " +
    "help clean up all the fighters and rangers so that the main can stall and force.",
  tip: LOADOUT_TIP,
};
const TAG: TutorialSlide = {
  title: "Tag the 6s ranger",
  body:
    "You focus the rangers while the main kills fighters. Click the first ranger once you're about to pass the cannon. " +
    "If it's still alive, spec it so that you get an 18s ranger spawn.\n\n" +
    "Claw specs will always kill on wave 1. You don't need to switch to other melee gear or use a melee-boosting pot for this wave.",
  tip: FAKE_XP_DROPS_TIP,
  points: [{ at: { kind: "ranger", id: 1 }, label: "Tag" }],
};
const HELPING_THE_MAIN: TutorialSlide = {
  title: "Help the main out",
  body:
    "You and the main work together to clear the combat penance. If you see the main struggling with DPS, help them kill off fighters. " +
    "The main should be doing the same for you.",
};
const LAST_RANGER: TutorialSlide = {
  title: "Spec the 24s ranger",
  body:
    "Switch to your spec weapon and approach the ranger spawn before the 24s mark, then spec that last ranger ASAP. Fighters and rangers need to die by 30.0, " +
    "and their death animations are long, especially if they die while moving. You'll want to save your specs for later spawns in most waves.",
  points: [{ at: { kind: "tile", tile: RANGER_SPAWN }, label: "24s" }],
};
const TUTORIALS: readonly TimedTutorial[] = [
  { at: 3.0, slide: WELCOME },
  RUN_UP_TUTORIAL,
  { at: 8.4, slide: TAG },
  { at: 12.6, slide: HELPING_THE_MAIN },
  { at: 22.2, slide: LAST_RANGER },
];

//#endregion
