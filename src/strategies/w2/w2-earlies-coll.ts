import { collectorScript, tile, type EggColor, type CollectorApi, type ScriptSteps, type Tile } from "ba-sim";
import { fireWhenReady, nearestEgg } from "ba-sim/utils/cannon";
import { livingCombatNpc } from "ba-sim/utils/penance";
import {
  BY_THE_FIGHTER_SPAWN,
  EAST_HOPPER,
  EAST_LAUNCHER,
  RUN_UP_WEST_START,
  WEST_HOPPER,
  WEST_LAUNCHER,
  WEST_MOVEMENT_END,
} from "ba-sim/tiles";

/**
 * Run up with attackers, prepare to grab eggs from 6s fighter as it dies. Block 6s runner if green/blue.
 * Strat then varies depending on first egg call.
 */
export default collectorScript({
  id: "w2-earlies-coll",
  name: "Earlies coll",
  role: "collector",
  waves: [2],
  formats: ["DuoAtt"],
  *run(c) {
    c.keepCalling();
    yield* c.startWalking(RUN_UP_WEST_START);
    const egg = yield* c.hearCall();
    // the team's custom, e.g. "r" for red
    c.chat(egg.charAt(0));
    const methods = { "red-egg": reds, "green-egg": greens, "blue-egg": blues };
    yield* methods[egg](c);
  },
});

// 2 reds into the west cannon, shot at runner with defender at 30.0
function* reds(c: CollectorApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.startWalking(tile(25, 40));
  yield* c.waitUntilTime(6.0);
  yield* c.startWalking(BY_THE_FIGHTER_SPAWN);
  yield* takeFighterEggs(c, 2);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "red");
  yield* c.waitUntilTime(30.0);
  yield* c.send(c.clicks.fire("red", "runner"));
}

// 2 greens, west cannon. Def shoots 24s runner first, then you both shoot at 30.0 ideally.
// if def is late, must time shot to sync with them
function* greens(c: CollectorApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeFighterEggs(c, 2);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "green");
  const [defender] = c.game.players("defender");
  yield* c.waitUntilTime(30.0);
  yield* c.waitUntil(() => defender === undefined || c.game.player(defender.slot).idle);
  yield* fireWhenReady(c, "green", "runner");
}

// 1 blue, east cannon, shot at 23.4 as runner dies. will double-kill if done correctly
function* blues(c: CollectorApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeFighterEggs(c, 1);
  yield* loadAndOpen(c, EAST_HOPPER, EAST_LAUNCHER, "blue");
  yield* c.waitUntilTime(23.4);
  yield* c.send(c.clicks.fire("blue", "runner"));
  yield* c.waitUntilTime(36.0);
  yield* c.send(c.clicks.closeLauncher());
}

const SEARCH_RADIUS = 4;
// leaves time to load and reach the launcher before the shot
const GIVE_UP_ON_EGGS = 18.0;
const FIGHTER_SPAWN = 6.0;

// takes called eggs dropped by 6s fighter
function* takeFighterEggs(c: CollectorApi, wanted: number): ScriptSteps {
  // fighter can die while you block 6s runner
  const firstFighter = () => c.game.combatNpcs.some(({ kind, id }) => kind === "fighter" && id === 1);
  yield* c.waitUntil(() => firstFighter() || c.time > FIGHTER_SPAWN);
  yield* c.waitUntil(() => livingCombatNpc(c, "fighter", 1) === undefined);
  while (c.me.bagEggs < wanted && c.time < GIVE_UP_ON_EGGS) {
    const spot = nearestEgg(c, c.heard, { radius: SEARCH_RADIUS });
    if (spot === undefined) {
      yield* c.wait();
    } else {
      const before = c.me.bagEggs;
      yield* c.send(c.clicks.take(spot, c.heard!));
      yield* c.waitUntil(() => c.me.bagEggs > before || c.me.idle, Infinity);
    }
  }
}

function* loadAndOpen(c: CollectorApi, hopper: Tile, launcher: Tile, color: EggColor): ScriptSteps {
  yield* c.send(c.clicks.loadHopper(hopper));
  yield* c.send(c.clicks.emptyBag(), ...c.clicks.again());
  yield* c.waitUntil(() => c.game.eggsLoaded(color) > 0 || c.me.idle);
  yield* c.send(c.clicks.openLauncher(launcher));
}

// block 6s runner on the last tick of its movement if it goes west
function* blockWestRunner(c: CollectorApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.startWalking(tile(25, 47));
  // known once it moves at 9.0, which still leaves time to reach the tile first
  if ((yield* c.firstMovementOf(1)) === "west") {
    yield* c.startWalking(WEST_MOVEMENT_END);
    yield* c.waitUntilTime(10.8);
  }
  yield* c.startWalking(tile(26, 46));
}
