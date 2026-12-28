import { attackerScript, tile, type CombatNpcView, type AttackerApi, type ScriptSteps, type Tile } from "ba-sim";
import { bowFor, clawsBefore, cleanUpFrom, fightCombatNpcs, takeArrows, type FightPlan } from "ba-sim/utils/attacker";
import { chebyshev, sameTile, stopWhen } from "ba-sim/utils/basics";
import { RP_ME } from "ba-sim/utils/calls";
import { EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { holdsUpHealer, runUpWest } from "ba-sim/utils/movement";
import {
  combatCleared,
  ownHitsKill,
  seenMoves,
  spawnedFrom,
  likelyTarget,
  luredTo,
  followsMe,
  targetSlot,
} from "ba-sim/utils/penance";
import {
  badBlue,
  COLL_RENDER,
  rpOnMe,
  holdTheStand,
  mainOn,
  mayLeaveCannon,
  OPEN_LAUNCHER_AT,
  shootDuringCapes,
  toTheLauncherStand,
  TWO_A_RENDER,
} from "ba-sim/presets";
import { NORTH_WEST_OF_TRAP, RUN_UP_WEST_START, SECOND_FAR_WEST } from "ba-sim/tiles";
import { FIRST_CALL_CHANGE } from "ba-sim/mechanics";

const PLANNED_END = 78.0;
// step off trap food here for the last runner's multi
const STEP_OFF = 72.0;
// last runner gets back from the west around 70.2, be on the food by 69.0
const LEAVE_FOR_MULTI_BY = 63.6;
// ne of trap food, out of the last runner's way. stepping off west would block it
const STEP_OFF_TILE = tile(NORTH_WEST_OF_TRAP.x + 1, NORTH_WEST_OF_TRAP.y + 1);

/**
 * Grab arrows, run up west side, rangers first. Claw spec 42s and 48s rangers.
 * Render runners and clean up from west of the cannon, out of sight of the important healers so coll can fetch them. If
 * the last runner is w, stand on nw trap food and multi at 72.0.
 */
export default attackerScript({
  id: "w9-blue-2a",
  name: "Blue 2a",
  role: "attacker",
  waves: [9],
  formats: ["DuoAtt"],
  *run(a) {
    // call before taking arrows
    a.keepCalling({ firstCall: "asap" });
    let led = yield* fight(a);
    if (badBlue(a)) {
      yield* standByTheLauncher(a);
      return;
    }
    const hold = (done: () => boolean) => (led ? a.waitUntil(done, Infinity) : holdRenderSpot(a, done));
    yield* hold(() => seenMoves(a, a.game.runnersTotal).length > 0);
    if (seenMoves(a, a.game.runnersTotal)[0] !== "west") {
      // still take a late rp to the horn while coll renders
      if (
        !led &&
        (yield* stopWhen(
          () => lateLead(a),
          holdRenderSpot(a, () => false),
        ))
      ) {
        led = true;
        yield* leadToPlatform(a);
      }
      yield* hold(() => false);
      return;
    }
    if (led) {
      // let the healer feed the rp on the platform first
      yield* a.waitUntil(() => rpOnMe(a) === undefined || a.time >= LEAVE_FOR_MULTI_BY);
    }
    yield* a.walkTo(NORTH_WEST_OF_TRAP);
    a.note("2a standing on trap food");
    yield* a.waitUntilTime(STEP_OFF);
    yield* a.startWalking(STEP_OFF_TILE);
    // every kill is planned up to here
    yield* a.waitUntilTime(PLANNED_END);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});

// healer is spamming by now, so leave any later lure where it is
const WATCH_UNTIL = 57.0;

// lines up with lure tile (47,23), once main and def are on the platform
const PLATFORM = tile(47, 18);

const SPECCED_SPAWNS = [42.0, 48.0];
// leave now even if a ranger is alive, clean it up later
const LATEST_LEAVE = 51.0;
const specced = (npc: CombatNpcView) =>
  npc.kind === "ranger" && SPECCED_SPAWNS.some((at) => spawnedFrom(npc, at) && !spawnedFrom(npc, at + 6));

// returns whether you led an rp to the platform
function* fight(a: AttackerApi): ScriptSteps<boolean> {
  const plan: FightPlan = {
    prefer: "ranger",
    loadout: (npc) => (specced(npc) ? "claws" : bowFor(a, npc)),
    spec: specced,
    specFirst: true,
    ready: clawsBefore(a, SPECCED_SPAWNS),
    home: SECOND_FAR_WEST,
  };
  yield* takeArrows(a, RUN_UP_WEST_START);
  yield* runUpWest(a, SECOND_FAR_WEST);
  yield* fightCombatNpcs(a, {
    ...plan,
    chase: false,
    kiteTo: SECOND_FAR_WEST,
    done: () => a.time >= FIRST_CALL_CHANGE,
  });
  // leave once the hits in the air will kill the last one
  const lastRangerDead = () =>
    a.game.combatNpcsToSpawn === 0 &&
    !a.game.combatNpcs.some((npc) => npc.kind === "ranger" && !npc.dying && !ownHitsKill(a, npc));
  yield* fightCombatNpcs(a, { ...plan, done: () => lastRangerDead() || a.time >= LATEST_LEAVE });
  // main leaves everything to you after their 48s spec, so start with whatever is on them
  yield* fightCombatNpcs(a, {
    ...plan,
    skip: (npc) => !onMain(a, npc),
    done: () => !a.game.combatNpcs.some((npc) => onMain(a, npc)),
  });
  const leads = () =>
    !badBlue(a) && rpOnMe(a) !== undefined && mayLeaveCannon(a, TWO_A_RENDER) && (a.time < WATCH_UNTIL || lateLead(a));
  const lure = yield* stopWhen(leads, renderAndCleanUp(a));
  if (lure) {
    yield* leadToPlatform(a);
  }
  yield* fightCombatNpcs(a, {
    ...plan,
    done: () => combatCleared(a),
  });
  if (lure) {
    yield* a.walkTo(PLATFORM);
  }
  return lure;
}

function onMain(a: AttackerApi, npc: CombatNpcView): boolean {
  const main = a.game.players("attacker").find(({ name }) => name === "main attacker");
  return !npc.dying && main !== undefined && targetSlot(a, npc) === main.slot;
}

// still lead a close one to the horn until now, while coll renders by the cannon
const LATE_WATCH_UNTIL = 66.0;
const COLLECTOR_RENDER = tile(42, 33);
// any further and it takes too long to follow you around the cannon, healer feeds it there instead
const CLOSE = 4;

function lateLead(a: AttackerApi): boolean {
  const collector = a.game.players("collector")[0];
  const renders = (at: Tile | null) => at === null || chebyshev(at, COLLECTOR_RENDER) <= 2;
  const collectorRenders = collector !== undefined && renders(collector.position) && renders(collector.destination);
  const rp = rpOnMe(a);
  return (
    a.time < LATE_WATCH_UNTIL && collectorRenders && rp !== undefined && chebyshev(rp.position, a.me.position) <= CLOSE
  );
}

// chase leftovers from here, runners have their food by now
const CHASE_FROM = 63.0;
// wait or step back here if a healer on a teammate (often main) would walk through the render tile
const OUT_OF_THE_WAY = tile(36, 32);
const TO_RENDER_TILE = [tile(23, 37), tile(24, 36), tile(26, 32), OUT_OF_THE_WAY];

// render runners from west of the cannon and clean up from there, since coll may leave the cannon
function* renderAndCleanUp(a: AttackerApi): ScriptSteps {
  for (const spot of TO_RENDER_TILE) {
    yield* a.walkTo(spot);
  }
  yield* holdRenderSpot(a, () => sameTile(a.me.position, renderSpot(a)));
  yield* cleanUpFrom(a, () => renderSpot(a), CHASE_FROM);
  while (a.game.combatNpcsToSpawn > 0 && a.time < CHASE_FROM) {
    yield* stepOnto(a, renderSpot(a));
    yield* cleanUpFrom(a, () => renderSpot(a), CHASE_FROM);
  }
}

function* holdRenderSpot(a: AttackerApi, done: () => boolean): ScriptSteps {
  while (!done()) {
    yield* stepOnto(a, renderSpot(a));
  }
}

// move a tick toward the tile, or wait on it
function stepOnto(a: AttackerApi, spot: Tile): ScriptSteps {
  const heading = a.me.destination !== null && sameTile(a.me.destination, spot);

  return sameTile(a.me.position, spot) || heading ? a.wait() : a.startWalking(spot);
}

// west of the east cannon, can render the runner spawn and trap from here. out of sight of the important healers so you
// don't pull an rp
const RENDER_TILE = tile(37, 32);
// use the others if the healer would walk through the first one too. all y=32 or higher for the render
const ASIDE = [OUT_OF_THE_WAY, tile(35, 32), tile(35, 33)];
// how many steps ahead to check a lured healer, leaves time to step aside
const HEALER_LOOKAHEAD = 6;

// render tile, or the first one beside it that no healer will walk through
function renderSpot(a: AttackerApi): Tile {
  const inTheWay = (on: Tile) =>
    a.game.healers.some(
      (healer) =>
        !healer.dying &&
        !healer.zombie &&
        luredTo(a, healer) !== null &&
        !followsMe(a, healer) &&
        holdsUpHealer(a, healer, on, HEALER_LOOKAHEAD),
    );
  const spot = [RENDER_TILE, ...ASIDE].find((on) => !inTheWay(on)) ?? RENDER_TILE;
  if (!sameTile(spot, RENDER_TILE) && sameTile(a.me.position, RENDER_TILE)) {
    a.note("2a stepped out of a lured healer's way");
  }
  return spot;
}

// go south from west of the cannon, away from an rp coming from the east, so it follows instead of spraying you
const TO_PLATFORM = [tile(36, 23), tile(46, 18)];

const ONTO_COLUMN_AT = 58.8;

/**
 * Lead a 30s, 36s or 42s that's on you to the horn platform for the healer to spam. Coll or main renders runners
 * meanwhile.
 */
function* leadToPlatform(a: AttackerApi): ScriptSteps {
  a.chat(COLL_RENDER);
  a.chat(RP_ME);
  a.note(`2a led the ${(rpOnMe(a)?.id ?? 0) * 6}s to the platform`);
  for (const spot of TO_PLATFORM) {
    yield* a.walkTo(spot);
  }
  yield* a.waitUntilTime(ONTO_COLUMN_AT);
  yield* a.walkTo(PLATFORM);
}

// main takes the 8th healer from the first, or holds rps on the second and you take it instead
const MAIN_EIGHTH_TILES = [tile(43, 30), tile(42, 29)];
const MAIN_RP_HOLD = tile(40, 31);
// main has picked a tile by now, coming from (32,33)
const MAIN_PICKS_BY = 57.0;
// go to the launcher once the 8th has a target, or this many ticks after it spawns
const EIGHTH_WAIT = 2;

/**
 * Bad blue: render until main picks a tile, then stand by the east launcher with def and coll so healers gather at the
 * cannon. If main is holding rps, wait on (36,32) for the 8th first and bring it with you. Shoot reds during the cape.
 */
function* standByTheLauncher(a: AttackerApi): ScriptSteps {
  yield* holdRenderSpot(a, () => mainOn(a, [...MAIN_EIGHTH_TILES, MAIN_RP_HOLD]) || a.time >= MAIN_PICKS_BY);
  if (!mainOn(a, MAIN_EIGHTH_TILES)) {
    a.note("2a takes the 8th");
    const eighth = () => a.game.healer(a.game.healersTotal);
    const taken = () => {
      const healer = eighth();
      return (
        healer !== undefined && (likelyTarget(a, healer) !== null || a.game.tick >= healer.spawnedOn + EIGHTH_WAIT)
      );
    };
    while (!taken()) {
      yield* stepOnto(a, OUT_OF_THE_WAY);
    }
  }
  yield* toTheLauncherStand(a);
  yield* holdTheStand(a, OPEN_LAUNCHER_AT);
  yield* shootDuringCapes(a);
}
