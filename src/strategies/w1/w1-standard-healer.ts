import { healerScript, tile, type TutorialSlide } from "ba-sim";
import { feedUpTo } from "ba-sim/utils/healer";
import { expectFood } from "ba-sim/utils/penance";
import { W1_STANDARD_FOODS } from "ba-sim/presets";

// beside the healer spawn
const TWELVE_WAIT = tile(42, 44);

/** 1 food on each healer, ezpz */
export default healerScript({
  id: "w1-standard-healer",
  name: "Standard healer",
  role: "healer",
  waves: [1],
  formats: ["DuoAtt"],
  tutorials: () => [WELCOME, WAVE_ONE_CODE],
  *run(h) {
    expectFood(h, W1_STANDARD_FOODS);
    h.keepCalling();
    yield* h.send(h.clicks.stockPoison());
    yield* h.waitUntilTime(2.4);
    yield* h.startWalking(tile(46, 36));
    yield* h.waitUntilTime(3.0);
    h.showTutorial(WELCOME);
    yield* h.waitUntilTime(6.6);
    yield* h.startWalking(tile(43, 43));
    yield* h.waitUntilTime(9.0);
    h.showTutorial(WAVE_ONE_CODE);
    yield* feedUpTo(h, 1, 1);
    yield* h.waitUntilTime(10.2);
    yield* h.startWalking(TWELVE_WAIT);
    yield* h.waitUntilTime(12.0);
    yield* feedUpTo(h, 2, 1);
  },
});

//#region tutorials

const WELCOME: TutorialSlide = {
  title: "Welcome to healer",
  body:
    "Healer is a demanding role. It requires keeping track of NPCs mentally, clicking accurately, and adapting on the spot.\n\n" +
    "As the sole healer, your team is largely there to support you, especially as the round progresses. So always remember that you can blame " +
    "your teammates if you mess up.",
  tip: "Pro healers recommend keeping your client size small and your mouse DPI low.",
};
const WAVE_ONE_CODE: TutorialSlide = {
  title: "Codes and wave 1",
  body:
    "You can kill both healers by 30.0 as long as you give them 1 food each on time.\n\n" +
    "In later waves, you follow codes, which dictate how you distribute your food.",
  tip: "The tutorial browser contains a glossary if you're not sure what 'code' (or any other term) means. There's a lot of jargon in BA.",
  anchor: "left",
  points: [{ at: { kind: "healer", id: 1 }, label: "1 food" }],
};

//#endregion
