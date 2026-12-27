import { attackerScript, tile, type AttackerApi, type Role, type ScriptSteps } from "ba-sim";
import { TICK, waveTick } from "ba-sim/utils/basics";
import { heardChat, lastTypedTime } from "ba-sim/utils/calls";
import { guaranteedInterface, endWithLobbyWalk, holdWaveEndCheck, outlastsStall } from "ba-sim/utils/wave-end";
import { mainWestSpecs } from "ba-sim/presets";
import { EAST_LAUNCHER } from "ba-sim/tiles";
import { STALL_TICKS } from "ba-sim/mechanics";
// go here after the last spec, brings a 36s that relures on you into red range
const TOWARD_THE_CANNON = tile(38, 31);
const USUAL_END = 54.0;

/**
 * Grab arrows, camp west of the ranger spawn during the first call. Fighters first, claw spec the 30s and 36s, then
 * head to (38,31).
 * On "51p", max cape at 45.6 and force the end check. Otherwise only force it if healer types an end past 54.0.
 */
export default attackerScript({
  id: "w5-54s-main",
  name: "54s main",
  role: "attacker",
  waves: [5],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* mainWestSpecs(m);
    yield* m.startWalking(TOWARD_THE_CANNON);
    yield* standByForTheCape(m);
    // healer types this if healers outlive 54.0 (51.0 after a 51p)
    const healersEnd = () => {
      const end = lastTypedTime(m, "healer");
      return end === null ? null : waveTick(end);
    };
    if (heardFiftyOne(m)) {
      yield* fiftyOneCape(m);
      yield* holdWaveEndCheck(m, undefined, healersEnd);
    } else {
      // if no later end is typed, wave ends on the 54.0 check, so walk into the lobby
      const later = () => (lastTypedTime(m, "healer") ?? 0) > USUAL_END;
      const waiting = m.waitUntil(() => later() || m.game.healersKilled === m.game.healersTotal, Infinity);
      yield* endWithLobbyWalk(m, waiting, { plannedEnd: USUAL_END, holds: later });
      if (m.game.healersKilled < m.game.healersTotal) {
        yield* holdWaveEndCheck(m, undefined, healersEnd);
      }
    }
  },
});

// with the guaranteed interface you can cape a tick sooner, it holds the check a tick past the stall
const FORCED_FIFTY_ONE_CAPE = 45.0;
// cape on a tick before the first emote, and stop moving since caping while moving stalls a tick longer
const STOP_FOR_THE_CAPE = 44.4;

// wait until 45.0. if caping, equip it at 44.4 and stop moving
function* standByForTheCape(m: AttackerApi): ScriptSteps {
  while (m.time < FORCED_FIFTY_ONE_CAPE - TICK / 2) {
    const setUp = heardFiftyOne(m) && m.time >= STOP_FOR_THE_CAPE - TICK / 2;
    const stop = setUp && m.ticksToArrive() > 0 ? [m.clicks.walk(m.me.position)] : [];
    const clicks = setUp ? [...stop, ...m.clicks.wield("infernal-max-cape")] : [];
    yield* clicks.length > 0 ? m.send(...clicks) : m.wait();
  }
}

// coll or def has the 36s on them, reds can bring a 51.0
function heardFiftyOne(m: AttackerApi): boolean {
  const from = (role: Role) => heardChat(m, "51p", { role, channel: "friends" });
  return from("collector") || from("defender");
}

const CAPE_REDS = { launcher: EAST_LAUNCHER, shooters: 3 };
// max cape here moves the check to 51.0, force for a 54.0 if that misses
const FIFTY_ONE_CAPE = 45.6;

// Use the guaranteed interface with the cape if healers look like they'll outlive the 51.0 check, counting the reds
// duped during it. Then cape at 45.0 so the check is still 51.0, otherwise wait until 45.6.
function* fiftyOneCape(m: AttackerApi): ScriptSteps {
  const outlasts = () => outlastsStall(m, STALL_TICKS["max-cape"], { reds: CAPE_REDS, runnersDieWithin: () => true });
  if (!outlasts()) {
    yield* m.waitUntilTime(FIFTY_ONE_CAPE);
  }
  yield* m.stall("max-cape", ...(outlasts() ? guaranteedInterface(m) : []));
}
