import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import { fightWestThenDarkBow, holdWaveEndCheck, spawnedFrom, type WestFight } from "ba-sim/strats";

// the fighters the main claw specs spawn then
const SPECCED_SPAWNS = [30.0, 36.0];
const FIGHT: WestFight = {
  kind: "fighter",
  home: tile(16, 44),
  specs: SPECCED_SPAWNS,
  // the last fighter, hit from x=26 (user)
  lastSpawn: 42.0,
  darkBowTile: tile(26, 38),
  leaveForDarkBow: 37.2,
  latestLeave: 39.0,
  // a bow shot brings the 30s fighter closer before its spec
  tagFresh: (npc) =>
    npc.kind === "fighter" && spawnedFrom(npc, SPECCED_SPAWNS[0]!) && !spawnedFrom(npc, SPECCED_SPAWNS[1]!),
};
// beside the healer player's spot, reached from the south-west so the main doesn't phase them (user)
const BY_THE_HEALER = tile(46, 41);
// the strength cape's stall, clicked then, holds the wave for a 66.0 end (user)
const CAPE_AT = 56.4;
// the later cape, once the call has changed, which leaves the interfaces it puts up standing
const LATE_CAPE_AT = 60.0;
const CAPE = "strength-cape";
const TICK = 0.6;

type Cape = "strength-cape" | "woodcutting-cape";
// the stalls of the capes clicked at 56.4 end then: 15 and 20 ticks
const CAPE_ENDS: readonly [Cape, number][] = [
  ["strength-cape", 66.0],
  ["woodcutting-cape", 69.0],
];
// a later end gets the strength cape after the call change instead, which ended more waves by 72.0 (200 seeds)
const LONGEST_CAPE_END = 69.0;

// the latest end the healer player called, e.g. 69 for "69+", or 0
function calledEnd(m: PlayerApi): number {
  const ends = healerCalls(m)
    .filter((text) => text.endsWith("+"))
    .map((text) => Number(text.slice(0, -1)));
  return Math.max(0, ...ends);
}

function healerCalls(m: PlayerApi): string[] {
  return m.chatMessages.filter(({ role }) => role === "healer").map(({ text }) => text);
}

/**
 * Returns when to cape late, or null to cape at 56.4: on the last spawn the healer player called (e.g. "60sp"), or on the
 * call change for an end they called past the woodcutting cape's (e.g. "72+") (user).
 */
function lateCape(m: PlayerApi): number | null {
  const spawn = healerCalls(m).find((text) => text.endsWith("sp"));
  if (spawn !== undefined) {
    return Math.max(LATE_CAPE_AT, Number(spawn.slice(0, -2)));
  }
  return calledEnd(m) > LONGEST_CAPE_END + TICK / 2 ? LATE_CAPE_AT : null;
}

/**
 * Returns the cape whose stall ends nearest after the end the healer player called (e.g. "69+"), so the reds go on
 * through it, or the strength cape (user).
 */
function capeFor(m: PlayerApi): Cape {
  const end = calledEnd(m);
  const fits = CAPE_ENDS.filter(([cape, at]) => at >= end - TICK / 2 && m.me.canStall(cape));
  return (fits[0] ?? CAPE_ENDS.filter(([cape]) => m.me.canStall(cape)).at(-1)!)[0];
}

// the note and the tablet, whose second interface comes after a stall and holds the check (user)
function guaranteedInterface(m: PlayerApi) {
  return [...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet")];
}

/**
 * Stalls with the strength cape, or a longer one when the healer player called a late end. A late or longer cape, or one
 * while fighters or rangers keep the 2nd attacker off the cannon, also puts up the guaranteed interface after the call
 * change, which would break it (user). A late spawn's call capes on the spawn instead.
 */
function* cape(m: PlayerApi): ScriptSteps {
  yield* m.waitUntilTime(CAPE_AT);
  const late = lateCape(m);
  if (late === null) {
    const cape = capeFor(m);
    const cleaningUp = m.game.combatNpcs.some(({ dying }) => !dying);
    yield* m.send(...m.clicks.wield(cape), m.clicks.capeEmote());
    if (cleaningUp || cape !== CAPE) {
      m.note(`${cape} with the guaranteed interface`);
      yield* m.waitUntilTime(LATE_CAPE_AT);
      yield* m.send(...guaranteedInterface(m));
    }
  } else {
    m.note(`late cape at ${late.toFixed(1)}`);
    yield* m.waitUntilTime(late);
    const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
    yield* m.send(...tell, ...m.clicks.wield(CAPE), ...guaranteedInterface(m), m.clicks.capeEmote());
  }
  yield* m.waitUntil(() => m.me.idle, Infinity);
}

/**
 * Wave 7 X. Takes arrows and runs up the west side, killing fighters out of the healers' sight in the first call. Claw
 * specs the 30s and 36s fighters and dark bows the 42s fighter, then walks over beside the healer player and stalls with
 * the strength cape for a 66.0 end, or later when the wave runs late, forcing the wave end on the last death.
 */
export default teammateScript({
  id: "w7-x-main",
  name: "W7 X main",
  role: "attacker",
  waves: [7],
  *run(m) {
    m.keepCalling();
    yield* fightWestThenDarkBow(m, FIGHT);
    yield* m.walkTo(BY_THE_HEALER);
    yield* cape(m);
    yield* holdWaveEndCheck(m);
  },
});
