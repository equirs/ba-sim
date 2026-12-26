import { attackerScript, tile, type AttackerApi, type Role, type ScriptSteps } from "ba-sim";
import { TICK, waveTick } from "ba-sim/utils/basics";
import { heardChat, lastTypedTime } from "ba-sim/utils/calls";
import { guaranteedInterface, endWithLobbyWalk, holdWaveEndCheck, outlastsStall } from "ba-sim/utils/wave-end";
import { mainWestSpecs } from "ba-sim/presets";
import { EAST_LAUNCHER } from "ba-sim/tiles";
import { STALL_TICKS } from "ba-sim/mechanics";

const CAPE_REDS = { launcher: EAST_LAUNCHER, shooters: 3 };

// a max cape clicked then moves the check to 51.0; forcing items hold it for a 54.0 if the 51.0 misses
const FIFTY_ONE_CAPE = 45.6;
// with the guaranteed interface the main capes a tick sooner, since its second holds the check a tick past the stall
const FORCED_FIFTY_ONE_CAPE = 45.0;
// where the main heads after the last claw spec, which brings a 36s that relures onto them into the reds' range
const TOWARD_THE_CANNON = tile(38, 31);
// the cape goes on then, a tick ahead of the first emote, and a walk still going stops, since a cape started while
// moving stalls a tick longer
const STOP_FOR_THE_CAPE = 44.4;
const USUAL_END = 54.0;

/**
 * Takes arrows and runs up to west of the ranger spawn, out of the healers' sight. Bows fighters first and rangers
 * otherwise, from there during the first call, and claw specs the 30s fighter and the 36s fighter, from beside its spawn,
 * with the melee switch. Then heads for (38,31) by the cannon, which brings a 36s that relures onto it into the reds'
 * range. On a "51p" call it max capes at 45.6 and holds the check with forcing items until the last death, which the
 * healer types when it comes after 51.0. Without one, it holds the check to a typed end past 54.0.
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
    // the healer types the end when the healers outlive 54.0, or 51.0 after a 51p
    const healersEnd = () => {
      const end = lastTypedTime(m, "healer");
      return end === null ? null : waveTick(end);
    };
    if (heardFiftyOne(m)) {
      yield* fiftyOneCape(m);
      yield* holdWaveEndCheck(m, undefined, healersEnd);
    } else {
      // the healer types a later end, else the wave ends on the 54.0 check with the main walking into the lobby
      const later = () => (lastTypedTime(m, "healer") ?? 0) > USUAL_END;
      const waiting = m.waitUntil(() => later() || m.game.healersKilled === m.game.healersTotal, Infinity);
      yield* endWithLobbyWalk(m, waiting, { plannedEnd: USUAL_END, holds: later });
      if (m.game.healersKilled < m.game.healersTotal) {
        yield* holdWaveEndCheck(m, undefined, healersEnd);
      }
    }
  },
});

// waits until 45.0. When a cape will follow, it wears the cape at 44.4 and stops a walk still going then
function* standByForTheCape(m: AttackerApi): ScriptSteps {
  while (m.time < FORCED_FIFTY_ONE_CAPE - TICK / 2) {
    const setUp = heardFiftyOne(m) && m.time >= STOP_FOR_THE_CAPE - TICK / 2;
    const stop = setUp && m.ticksToArrive() > 0 ? [m.clicks.walk(m.me.position)] : [];
    const clicks = setUp ? [...stop, ...m.clicks.wield("infernal-max-cape")] : [];
    yield* clicks.length > 0 ? m.send(...clicks) : m.wait();
  }
}

// the collector's or defender's call that the 36s healer is on them, so the reds can bring a 51.0
function heardFiftyOne(m: AttackerApi): boolean {
  const from = (role: Role) => heardChat(m, "51p", { role, channel: "friends" });
  return from("collector") || from("defender");
}

// The guaranteed interface goes with the cape when the healers look set to outlive the 51.0 check, counting the reds
// the collector, defender and 2nd attacker dupe during it. The defender's fake multi takes the runners. A forced cape
// goes at 45.0, so the check its second holds a tick past the stall is still 51.0, else the cape waits for 45.6.
function* fiftyOneCape(m: AttackerApi): ScriptSteps {
  const outlasts = () => outlastsStall(m, STALL_TICKS["max-cape"], { reds: CAPE_REDS, runnersDieWithin: () => true });
  if (!outlasts()) {
    yield* m.waitUntilTime(FIFTY_ONE_CAPE);
  }
  yield* m.stall("max-cape", ...(outlasts() ? guaranteedInterface(m) : []));
}
