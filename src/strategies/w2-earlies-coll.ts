import { teammateScript, tile, type EggColor, type PlayerApi, type ScriptSteps, type Tile } from "ba-sim";
import { fireWhenReady, hearEgg, heardEgg, livingCombatNpc } from "ba-sim/strats";
import {
  EAST_HOPPER,
  EAST_LAUNCHER,
  RUN_UP_WEST_START,
  WEST_HOPPER,
  WEST_LAUNCHER,
  WEST_MOVEMENT_END,
} from "ba-sim/tiles";

const BY_FIGHTER_SPAWN = tile(25, 46);
const SEARCH_RADIUS = 4;
// leaves time to load and reach the launcher before the shot
const GIVE_UP_ON_EGGS = 18.0;
const FIGHTER_SPAWN = 6.0;

function nearestCalledEgg(c: PlayerApi): Tile | undefined {
  const { x, y } = c.me.position;
  const spots: Tile[] = [];
  for (let dx = -SEARCH_RADIUS; dx <= SEARCH_RADIUS; dx++) {
    for (let dy = -SEARCH_RADIUS; dy <= SEARCH_RADIUS; dy++) {
      const spot = tile(x + dx, y + dy);
      if (c.game.groundAt(spot).some(({ kind }) => kind === heardEgg(c))) {
        spots.push(spot);
      }
    }
  }
  const distance = (spot: Tile) => Math.max(Math.abs(spot.x - x), Math.abs(spot.y - y));
  return spots.sort((p, q) => distance(p) - distance(q))[0];
}

// takes called eggs dropped by the 6s fighter into the bag
function* takeFighterEggs(c: PlayerApi, wanted: number): ScriptSteps {
  // the fighter can die and despawn while the collector blocks a runner
  const firstFighter = () => c.game.combatNpcs.some(({ kind, id }) => kind === "fighter" && id === 1);
  yield* c.waitUntil(() => firstFighter() || c.time > FIGHTER_SPAWN);
  yield* c.waitUntil(() => livingCombatNpc(c, "fighter", 1) === undefined);
  while (c.me.bagEggs < wanted && c.time < GIVE_UP_ON_EGGS) {
    const spot = nearestCalledEgg(c);
    if (spot === undefined) {
      yield* c.wait();
    } else {
      const before = c.me.bagEggs;
      yield* c.send(c.clicks.take(spot, heardEgg(c)!));
      yield* c.waitUntil(() => c.me.bagEggs > before || c.me.idle, Infinity);
    }
  }
}

// 2 reds into the west cannon, shot at a runner with the defender's at 30.0
function* westCannonRed(c: PlayerApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.send(c.clicks.walk(tile(25, 40)));
  yield* c.waitUntilTime(6.0);
  yield* c.send(c.clicks.walk(BY_FIGHTER_SPAWN));
  yield* takeFighterEggs(c, 2);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "red");
  yield* c.waitUntilTime(30.0);
  yield* c.send(c.clicks.fire("red", "runner"));
}

// stops a west 6s runner a tile short of its west movement, then makes way at 10.8
function* blockWestRunner(c: PlayerApi): ScriptSteps {
  yield* c.waitUntilTime(3.0);
  yield* c.send(c.clicks.walk(tile(25, 47)));
  // known once it moves at 9.0, which still leaves time to reach the tile first
  if ((yield* c.firstMovementOf(1)) === "west") {
    yield* c.send(c.clicks.walk(WEST_MOVEMENT_END));
    yield* c.waitUntilTime(10.8);
  }
  yield* c.send(c.clicks.walk(tile(26, 46)));
}

function* loadAndOpen(c: PlayerApi, hopper: Tile, launcher: Tile, color: EggColor): ScriptSteps {
  yield* c.send(c.clicks.loadHopper(hopper));
  yield* c.send(c.clicks.emptyBag());
  yield* c.waitUntil(() => c.game.eggsLoaded(color) > 0 || c.me.idle);
  yield* c.send(c.clicks.openLauncher(launcher));
}

// 1 blue from the east cannon at 23.4, onto a runner dying on the trap for a double kill
function* eastCannonBlue(c: PlayerApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeFighterEggs(c, 1);
  yield* loadAndOpen(c, EAST_HOPPER, EAST_LAUNCHER, "blue");
  yield* c.waitUntilTime(23.4);
  yield* c.send(c.clicks.fire("blue", "runner"));
  yield* c.waitUntilTime(36.0);
  yield* c.send(c.clicks.closeLauncher());
}

// 2 greens into the west cannon. The defender shoots the 24s runner first, then both shoot at 30.0, or once the
// defender's shot ends
function* westCannonGreen(c: PlayerApi): ScriptSteps {
  yield* blockWestRunner(c);
  yield* takeFighterEggs(c, 2);
  yield* loadAndOpen(c, WEST_HOPPER, WEST_LAUNCHER, "green");
  const [defender] = c.game.players("defender");
  yield* c.waitUntilTime(30.0);
  yield* c.waitUntil(() => defender === undefined || c.game.player(defender.slot).idle);
  yield* fireWhenReady(c, "green", "runner");
}

/**
 * Runs up the west side and takes the 6s fighter's eggs. Red loads 2 into the west cannon to shoot a runner at 30.0 with
 * the defender. Blue and green block a west 6s runner first. Blue loads 1 into the east cannon to shoot a runner at
 * 23.4. Green loads 2 into the west cannon and shoots a runner with the defender's second green.
 */
export default teammateScript({
  id: "w2-earlies-coll",
  name: "W2 earlies coll",
  role: "collector",
  waves: [2],
  *run(c) {
    c.keepCalling();
    yield* c.send(c.clicks.walk(RUN_UP_WEST_START));
    const egg = yield* hearEgg(c);
    // the team's custom, e.g. "r" for red (user)
    c.chat(egg.charAt(0));
    const methods = { "red-egg": westCannonRed, "green-egg": westCannonGreen, "blue-egg": eastCannonBlue };
    yield* methods[egg](c);
  },
});
