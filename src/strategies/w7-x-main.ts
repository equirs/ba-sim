import { teammateScript, tile, type PlayerApi, type ScriptSteps } from "ba-sim";
import {
  fightWestThenDarkBow,
  guaranteedInterface,
  healersOut,
  holdWaveEndCheck,
  spawnedFrom,
  type WestFight,
} from "ba-sim/strats";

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
// the last click that still holds the 60.6 call change (user)
const LATEST_CAPE = 60.0;
const ON_TIME = 66.0;
// a 54s lured onto the healer player usually means the wave runs past 66.0 (user)
const LURED_FIFTY_FOUR_END = 69.0;
const FIFTY_FOUR = 54.0;
const TICK = 0.6;

type Cape = "strength-cape" | "woodcutting-cape" | "cooking-cape";
// the capes' stalls in ticks, longest first, since a longer stall dupes more reds and holds the call longer
const CAPES: readonly [Cape, number][] = [
  ["cooking-cape", 25],
  ["woodcutting-cape", 20],
  ["strength-cape", 15],
];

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

// the last spawn the healer player called (e.g. "60sp"), on which the main capes, so the stall doesn't hold it back
function calledSpawn(m: PlayerApi): number | null {
  const spawn = healerCalls(m).find((text) => text.endsWith("sp"));
  return spawn === undefined ? null : Math.max(LATEST_CAPE, Number(spawn.slice(0, -2)));
}

function fiftyFourOnHealer(m: PlayerApi): boolean {
  const player = m.game.players("healer")[0]?.position;
  return m.game.healers.some(
    ({ spawnedOn, dying, target }) =>
      !dying &&
      spawnedOn >= Math.round(FIFTY_FOUR / TICK) &&
      target?.kind === "player" &&
      player !== undefined &&
      target.position.x === player.x &&
      target.position.y === player.y,
  );
}

/** Returns the end the main expects from what it sees: the healer player's late call, and a 54s lured onto them. */
function expectedEnd(m: PlayerApi): number {
  return Math.max(ON_TIME, calledEnd(m), fiftyFourOnHealer(m) ? LURED_FIFTY_FOUR_END : 0);
}

interface CapePlan {
  readonly cape: Cape;
  readonly click: number;
  readonly forced: boolean;
}

/**
 * Picks the longest cape whose stall doesn't pass the expected end, clicked so the check it holds comes on that end,
 * from 56.4 up to 60.0, the last click that extends the call (user). E.g. strength at 56.4 for 66.0, woodcutting for
 * 69.0, cooking for 72.0 and cooking at 59.4 for 75.0. While a healer is still to spawn, a stall over the 60.0 check would
 * hold it back, so the click waits for 60.0, and a called last spawn (e.g. "60sp") gets it on the spawn. A wave that looks
 * to outlast the stall, or fighters or rangers still alive, put up the guaranteed interface too.
 */
function capePlan(m: PlayerApi): CapePlan {
  const cleaningUp = m.game.combatNpcs.some(({ dying }) => !dying);
  const end = expectedEnd(m);
  const spawn = calledSpawn(m) ?? (healersOut(m) < m.game.healersTotal ? LATEST_CAPE : null);
  const earliest = spawn ?? CAPE_AT;
  const held = CAPES.filter(([cape]) => m.me.canStall(cape));
  const clickFor = ([, ticks]: [Cape, number]) => end - TICK * (ticks + 1);
  const [cape, ticks] = held.find((each) => clickFor(each) >= earliest - TICK / 2) ?? held.at(-1)!;
  const click = Math.min(Math.max(clickFor([cape, ticks]), earliest), Math.max(LATEST_CAPE, earliest));
  return { cape, click, forced: cleaningUp || spawn !== null || end > ON_TIME + TICK / 2 };
}

/**
 * Capes by the plan, which it reads again each tick until the click is a tick off, wearing the cape a tick ahead of the
 * emote (user).
 */
function* cape(m: PlayerApi): ScriptSteps {
  yield* m.waitUntilTime(CAPE_AT - TICK);
  let locked: CapePlan | null = null;
  for (;;) {
    const plan: CapePlan = locked ?? capePlan(m);
    if (plan.click <= m.time + TICK + TICK / 2) {
      locked = plan;
    }
    if (m.me.inventory.includes(plan.cape)) {
      const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
      yield* m.send(...tell, ...m.clicks.wield(plan.cape));
      continue;
    }
    if (m.time >= plan.click - TICK / 2) {
      // read on the emote's tick, e.g. a fighter dead by then
      const forced = capePlan(m).forced;
      m.note(`${plan.cape} at ${m.time.toFixed(1)}${forced ? " with the guaranteed interface" : ""}`);
      yield* m.send(...(forced ? guaranteedInterface(m) : []), m.clicks.capeEmote());
      break;
    }
    yield* m.wait();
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
