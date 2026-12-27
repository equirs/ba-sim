import type {
  AttackerApi,
  CollectorApi,
  DefenderApi,
  GameView,
  HealerApi,
  PlayerApi,
  Role,
} from "../../ba-sim/core/api";

/**
 * How a sandboxed script reaches an API member: a property read (`get`), a call that only reads (`read`), a call with
 * an effect (`act`), or a generator it delegates to with `yield*` (`step`). Reads cache for the rest of the tick, since
 * the game doesn't change between ticks.
 */
export type MemberKind = "get" | "read" | "act" | "step";

/** The members of the player API a sandboxed script reaches, by their path from the API object. */
export type Members = Readonly<Record<string, MemberKind>>;

// a function returning a generator is a step, one returning nothing an act
type KindOf<T> = T extends (...args: never[]) => infer R
  ? R extends Generator<unknown, unknown, unknown>
    ? "step"
    : [R] extends [void]
      ? "act"
      : "read"
  : "get";
type Prefixed<T, Prefix extends string> = { [K in keyof T & string as `${Prefix}${K}`]-?: KindOf<T[K]> };

/** Every member of the API, by path, so the lists below can't miss or add one. */
type MembersOf<Api extends PlayerApi> = Prefixed<Omit<Api, "game" | "me" | "clicks">, ""> &
  Prefixed<GameView, "game."> &
  Prefixed<Api["me"], "me."> &
  Prefixed<Api["clicks"], "clicks.">;

export const PLAYER_MEMBERS = {
  tick: "get",
  time: "get",
  heard: "get",
  unheardCall: "get",
  toTell: "get",
  hearCall: "step",
  note: "act",
  keepCalling: "act",
  holdCalls: "act",
  chatMessages: "get",
  chat: "act",
  callStallEnd: "act",
  mark: "act",
  unmark: "act",
  showTutorial: "act",
  ticksToArrive: "read",
  previewLandings: "read",
  previewSteps: "read",
  send: "step",
  wait: "step",
  waitUntil: "step",
  waitUntilTime: "step",
  startWalking: "step",
  shoot: "step",
  waitUntilOn: "step",
  walkTo: "step",
  drop: "step",
  dropOnArrival: "step",
  dropAndWalk: "step",
  take: "step",
  emote: "step",
  stall: "step",
  expectedStall: "step",
  wearForStall: "step",
  firstMovementOf: "step",
  "game.tick": "get",
  "game.time": "get",
  "game.wave": "get",
  "game.healerSpawn": "get",
  "game.healers": "get",
  "game.combatNpcs": "get",
  "game.combatNpcsToSpawn": "get",
  "game.combatNpcsLeft": "get",
  "game.healersToSpawn": "get",
  "game.healersOut": "get",
  "game.runnersToSpawn": "get",
  "game.healersKilled": "get",
  "game.healersTotal": "get",
  "game.healersAtOnce": "get",
  "game.fightersTotal": "get",
  "game.rangersTotal": "get",
  "game.runners": "get",
  "game.runnersKilled": "get",
  "game.runnersTotal": "get",
  "game.runnersLeft": "get",
  "game.traps": "get",
  "game.runner": "read",
  "game.healer": "read",
  "game.lastSeenHealer": "read",
  "game.lastSeenRunner": "read",
  "game.groundAt": "read",
  "game.player": "read",
  "game.players": "read",
  "game.isWalkable": "read",
  "game.eggsLoaded": "read",
  "game.stallEndsOn": "get",
  "game.nextSpawnCheckTick": "get",
  "game.nextCallChangeTick": "get",
  "game.healerSpawnCanSee": "read",
  "game.npcCanSee": "read",
  "game.lineOfSight": "read",
  "game.blocksPenance": "read",
  "me.slot": "get",
  "me.position": "get",
  "me.destination": "get",
  "me.idle": "get",
  "me.landing": "get",
  "me.launcherOpen": "get",
  "me.destroyConfirmOpen": "get",
  "me.interfacesUp": "get",
  "me.inventory": "get",
  "me.hitsplats": "get",
  "me.hitpoints": "get",
  "me.poisoned": "get",
  "me.inCombat": "get",
  "me.count": "read",
  "me.wears": "read",
  "me.capeStall": "get",
  "me.canStall": "read",
  "clicks.walk": "read",
  "clicks.again": "read",
  "clicks.take": "read",
  "clicks.repair": "read",
  "clicks.drop": "read",
  "clicks.destroy": "read",
  "clicks.emote": "read",
  "clicks.loadHopper": "read",
  "clicks.loadOneEgg": "read",
  "clicks.scenery": "read",
  "clicks.cast": "read",
  "clicks.wield": "read",
  "clicks.use": "read",
  "clicks.openLauncher": "read",
  "clicks.fire": "read",
  "clicks.closeLauncher": "read",
  "clicks.confirmDestroy": "read",
  "clicks.uriTransform": "read",
  "clicks.petRock": "read",
  "clicks.rockOption": "read",
  "clicks.continueChat": "read",
  "clicks.bondPouch": "read",
  "clicks.enterPin": "read",
  "clicks.toggleRun": "read",
  "clicks.prayer": "read",
  "clicks.read": "read",
  "clicks.feel": "read",
  "clicks.drink": "read",
  "clicks.study": "read",
  "clicks.preach": "read",
  "clicks.scan": "read",
  "clicks.capeEmote": "read",
  "clicks.closeInterface": "read",
  "clicks.ctrl": "read",
  "clicks.tell": "read",
  "clicks.chat": "read",
} as const satisfies MembersOf<PlayerApi>;

export const ATTACKER_MEMBERS = {
  ...PLAYER_MEMBERS,
  "me.weapon": "get",
  "me.specEnergy": "get",
  "me.specArmed": "get",
  "me.attackReadyOn": "get",
  "me.xpDrops": "get",
  "me.boostTicks": "read",
  "me.styleFor": "read",
  "me.specKillChance": "read",
  "clicks.takeArrows": "read",
  "clicks.attack": "read",
  "clicks.attackStyle": "read",
  "clicks.toggleSpec": "read",
} as const satisfies MembersOf<AttackerApi>;

export const COLLECTOR_MEMBERS = {
  ...PLAYER_MEMBERS,
  "me.bagEggs": "get",
  "clicks.emptyBag": "read",
  "clicks.convertEggs": "read",
} as const satisfies MembersOf<CollectorApi>;

export const DEFENDER_MEMBERS = {
  ...PLAYER_MEMBERS,
  badFood: "get",
  stock: "step",
  repair: "step",
  "clicks.stock": "read",
  "clicks.takeFood": "read",
} as const satisfies MembersOf<DefenderApi>;

export const HEALER_MEMBERS = {
  ...PLAYER_MEMBERS,
  stockPoison: "step",
  takePoison: "step",
  feed: "step",
  alchHorn: "step",
  "clicks.stockPoison": "read",
  "clicks.takePoison": "read",
  "clicks.feed": "read",
} as const satisfies MembersOf<HealerApi>;

const ROLE_MEMBERS: Readonly<Record<Role, Members>> = {
  attacker: ATTACKER_MEMBERS,
  collector: COLLECTOR_MEMBERS,
  defender: DEFENDER_MEMBERS,
  healer: HEALER_MEMBERS,
};

/** The names of the API methods that return steps, in any role. */
export const STEP_METHODS: ReadonlySet<string> = new Set(
  Object.values(ROLE_MEMBERS).flatMap((members) =>
    Object.entries(members).flatMap(([path, kind]) => (kind === "step" ? [path] : [])),
  ),
);

/** Returns the members a script in the role reaches. */
export function roleMembers(role: Role): Members {
  return ROLE_MEMBERS[role];
}
