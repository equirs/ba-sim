/**
 * How a sandboxed script reaches an API member: a property read (`get`), a call that only reads (`read`), a call with
 * an effect (`act`), or a generator it delegates to with `yield*` (`step`). Reads cache for the rest of the tick, since
 * the game doesn't change between ticks.
 */
export type MemberKind = "get" | "read" | "act" | "step";

/** The members of the player API a sandboxed script reaches, by their path from the API object. */
export type Members = Readonly<Record<string, MemberKind>>;

export const PLAYER_MEMBERS: Members = {
  tick: "get",
  time: "get",
  call: "get",
  note: "act",
  ticksToArrive: "read",
  send: "step",
  wait: "step",
  waitUntil: "step",
  waitUntilTime: "step",
  startWalking: "step",
  waitUntilOn: "step",
  walkTo: "step",
  drop: "step",
  dropOnArrival: "step",
  dropAndWalk: "step",
  take: "step",
  emote: "step",
  stall: "step",
  firstMovementOf: "step",
  "game.tick": "get",
  "game.time": "get",
  "game.wave": "get",
  "game.call": "get",
  "game.runners": "get",
  "game.runnersKilled": "get",
  "game.runnersLeft": "get",
  "game.traps": "get",
  "game.runner": "read",
  "game.groundAt": "read",
  "game.healerSpawnCanSee": "read",
  "me.position": "get",
  "me.destination": "get",
  "me.idle": "get",
  "me.inventory": "get",
  "me.count": "read",
  "clicks.walk": "read",
  "clicks.take": "read",
  "clicks.stock": "read",
  "clicks.repair": "read",
  "clicks.drop": "read",
  "clicks.emote": "read",
  "clicks.stall": "read",
  "clicks.toggleRun": "read",
};

export const DEFENDER_MEMBERS: Members = {
  ...PLAYER_MEMBERS,
  badFood: "get",
  dropCall: "step",
  dropBad: "step",
  dropBadOn: "step",
  dropCallOnArrival: "step",
  stock: "step",
  repair: "step",
};
