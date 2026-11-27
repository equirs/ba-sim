import type {
  AttackStyle,
  CombatNpcView,
  Command,
  ItemKind,
  PlayerApi,
  ScriptSteps,
  Tile,
  WeaponKind,
} from "../core/api";
import { chebyshev, sameTile } from "../core/tile";
import { RUN_UP_WEST_START } from "../tiles";
import { livingCombatNpc } from "./combat-npcs";
import { heardStyle, styleReader } from "./heard-calls";
import { freshToTag, npcKey } from "./combat-tags";
import { bowFor, venatorTarget } from "./venator";

const CLAW_BUTTONS: Record<AttackStyle, number> = { accurate: 0, aggressive: 1, controlled: 2, defensive: 3 };
const ARROW_FOR_CALL: Record<AttackStyle, ItemKind> = {
  controlled: "bullet-arrow",
  accurate: "field-arrow",
  aggressive: "blunt-arrow",
  defensive: "barbed-arrow",
};
const RAPID = 1;
// the 3rd age bow's range
const BOW_RANGE = 9;
const LONGRANGE = 3;
const CLAW_SPEC_COST = 50;
// call changes from the wave's start, in ticks: the first at 30.6, then every 30 seconds
const FIRST_CALL_CHANGE = 51;
const CALL_INTERVAL = 50;
const TICK = 0.6;

const WEAPONS: Record<Loadout, WeaponKind> = {
  claws: "dragon-claws",
  "claws-only": "dragon-claws",
  bow: "3rd-age-bow",
  venator: "venator-bow",
  "dark-bow": "dark-bow",
};

/**
 * What a player fights a fighter or ranger with: claws with the melee helm and amulet, claws alone (a quick switch for a
 * spec), or a bow with the called arrows, the ranged helm and necklace. The venator bow's arrows bounce to npcs next to
 * the target, and the dark bow fires two.
 */
export type Loadout = "claws" | "claws-only" | "bow" | "venator" | "dark-bow";

/** How a player fights fighters and rangers with real attacks. */
export interface FightPlan {
  /** Stops fighting once this holds. */
  readonly done?: () => boolean;
  /** Fights this kind first, nearest first within each kind, and leaves another kind when one is up. */
  readonly prefer?: "fighter" | "ranger";
  /** Picks the loadout for the npc, the bow by default. */
  readonly loadout?: (npc: CombatNpcView) => Loadout;
  /** Lights the spec bar for the npc's first attack. */
  readonly spec?: (npc: CombatNpcView) => boolean;
  /**
   * Attacks the npc on call change ticks too, e.g. while a teammate's stall holds the call. Holds them by default.
   */
  readonly swingThroughCallChange?: (npc: CombatNpcView) => boolean;
  /** Walks to this tile while nothing is left to fight, or nothing is in range without `chase`. */
  readonly home?: Tile;
  /** Fights the npcs it specs first, turning to one as it spawns, e.g. to spec a fresh 36s ranger. */
  readonly specFirst?: boolean;
  /** Walks after npcs out of the bow's range, which leaves the player's tile. Defaults to true. */
  readonly chase?: boolean;
  /** Returns the style to attack in, the last heard style by default. */
  readonly call?: () => AttackStyle;
  /** Walks toward this tile between bow attacks, so the npcs follow the player there. */
  readonly kiteTo?: Tile;
  /** Leaves the npcs this holds for alone, e.g. one a teammate claw specs. */
  readonly skip?: (npc: CombatNpcView) => boolean;
  /** Returns the loadout to wear while nothing is up to fight, so the next attack needs no switch (e.g. `clawsBefore`). */
  readonly ready?: () => Loadout;
  /**
   * Tags the npcs this holds for with one bow attack each before anything else, while no player has hit them, e.g.
   * fresh fighters, so they come to the player.
   */
  readonly tagFresh?: (npc: CombatNpcView) => boolean;
  /**
   * Tags the npcs this holds for with one bow attack whenever no attacker is their target, e.g. fresh fighters or ones
   * wandering after the defender, and again if one is still free a few ticks later.
   */
  readonly tagWandering?: (npc: CombatNpcView) => boolean;
}

function wieldAll(a: PlayerApi, ...kinds: ItemKind[]): Command[] {
  return kinds.flatMap((kind) => a.clicks.wield(kind));
}

/**
 * Returns the clicks that wield the loadout's gear still in the inventory and pick the style, the heard one by default.
 * Without a style, the claws keep theirs and a bow its arrows.
 */
export function switchTo(a: PlayerApi, loadout: Loadout, call: AttackStyle | null = heardStyle(a)): Command[] {
  if (loadout === "claws" || loadout === "claws-only") {
    const melee: ItemKind[] = loadout === "claws" ? ["void-melee-helm", "amulet-of-rancour"] : [];
    const gear = wieldAll(a, "dragon-claws", ...melee);
    return [...gear, ...(call === null ? [] : pickStyle(a, "dragon-claws", CLAW_BUTTONS[call]))];
  }
  const arrows = call === null ? [] : [arrowsFor(call)];
  const gear = wieldAll(a, WEAPONS[loadout], "void-ranger-helm", "necklace-of-rupture", ...arrows);
  return [...gear, ...pickStyle(a, WEAPONS[loadout], RAPID)];
}

/** Wields the loadout ahead of the attack that needs it, e.g. the dark bow while waiting for a ranger to spawn. */
export function* readyLoadout(a: PlayerApi, loadout: Loadout): ScriptSteps {
  const clicks = switchTo(a, loadout);
  if (clicks.length > 0) {
    yield* a.send(...clicks);
  }
}

/** Returns the arrows that hit in the style. */
export function arrowsFor(style: AttackStyle): ItemKind {
  return ARROW_FOR_CALL[style];
}

// a fighter or ranger spawns every 6 seconds
const SPAWN_INTERVAL = 6.0;

/**
 * Returns claws from the spawn before each of the spawns until it's out, else the bow, for `FightPlan.ready`. A player
 * waiting on a spawn to claw spec has the claws on already, and goes back to the bow after the spec.
 */
export function clawsBefore(
  a: PlayerApi,
  spawns: readonly number[],
  claws: "claws" | "claws-only" = "claws",
): () => Loadout {
  return () => (spawns.some((at) => a.time >= at - SPAWN_INTERVAL && a.time <= at) ? claws : "bow");
}

/**
 * Puts on any melee gear still off, picks the style on the claws, then wields the blowpipe. Players ready a blowpipe tag
 * before a claw spec in this order (user).
 */
export function* meleeThenBlowpipe(a: PlayerApi, style: AttackStyle): ScriptSteps {
  yield* a.send(...switchTo(a, "claws", style));
  yield* a.send(...switchToBlowpipe(a));
}

/** Returns the clicks that wield the toxic blowpipe on longrange, for tagging. */
export function switchToBlowpipe(a: PlayerApi): Command[] {
  return [...a.clicks.wield("toxic-blowpipe"), ...pickStyle(a, "toxic-blowpipe", LONGRANGE)];
}

// the style click, unless the weapon is already on that style
function pickStyle(a: PlayerApi, weapon: WeaponKind, button: number): Command[] {
  return a.me.styleFor(weapon) === button ? [] : [a.clicks.attackStyle(button)];
}

/** Throws one dart at the npc with the blowpipe, and waits until it leaves the hand. */
export function* tag(a: PlayerApi, npc: CombatNpcView): ScriptSteps {
  const readyBefore = a.me.attackReadyOn;
  yield* a.send(...switchToBlowpipe(a), a.clicks.attack(npc));
  yield* a.waitUntil(() => a.me.attackReadyOn !== readyBefore || isGone(a, npc), Infinity);
}

function isGone(a: PlayerApi, { kind, id }: CombatNpcView): boolean {
  return livingCombatNpc(a, kind, id) === undefined;
}

function distanceTo(a: PlayerApi, { position }: CombatNpcView): number {
  const { x, y } = a.me.position;
  return Math.max(Math.abs(position.x - x), Math.abs(position.y - y));
}

function nextTarget(a: PlayerApi, plan: FightPlan): CombatNpcView | undefined {
  const { prefer, chase = true } = plan;
  const specFirst = (npc: CombatNpcView) => plan.specFirst === true && (plan.spec?.(npc) ?? false);
  const score = (npc: CombatNpcView) =>
    (specFirst(npc) ? 0 : 2000) + (npc.kind === prefer ? 0 : 1000) + distanceTo(a, npc);
  const reachable = (npc: CombatNpcView) =>
    !npc.dying && !(plan.skip?.(npc) ?? false) && (chase || distanceTo(a, npc) <= BOW_RANGE);
  return a.game.combatNpcs.filter(reachable).sort((p, q) => score(p) - score(q))[0];
}

/**
 * Returns whether the player's next attack starts off a call change tick. One on the tick answers the old call only
 * when the player's turn comes before the scroller's, so it waits a tick. Calls change at 30.6 and every 30 seconds
 * after; stalls aren't counted.
 */
export function swingsOffCallChange(a: PlayerApi): boolean {
  const swing = Math.max(a.tick + 1, a.me.attackReadyOn);
  return swing < FIRST_CALL_CHANGE || (swing - FIRST_CALL_CHANGE) % CALL_INTERVAL !== 0;
}

/**
 * Attacks the npc with the loadout until it dies or the plan is done, in the heard style, which it first waits for.
 * Holds any attack that would start on a call change tick, then attacks in the new call once heard; a guess at the new
 * call opts out. A spec lights the bar for an attack off the change tick. Switches style or arrows again when the style to
 * attack in changes. A loadout function is read again on the tick before each attack, which switches gear if it changed.
 */
export function* fightOne(
  a: PlayerApi,
  npc: CombatNpcView,
  {
    loadout,
    spec = false,
    done = () => false,
    call,
    holdOverCallChange = true,
    kiteTo,
  }: {
    loadout: Loadout | (() => Loadout);
    spec?: boolean;
    done?: () => boolean;
    call?: () => AttackStyle;
    holdOverCallChange?: boolean;
    kiteTo?: Tile;
  },
): ScriptSteps {
  const loadoutNow = readerOf(loadout);
  let worn = loadoutNow();
  const switchDue = () => a.me.attackReadyOn - a.tick <= 1 && loadoutNow() !== worn;
  const energyBefore = a.me.specEnergy;
  const specLeft = () => spec && a.me.specEnergy >= energyBefore && a.me.specEnergy >= CLAW_SPEC_COST;
  // a weapon switch unlights the bar
  const lit = () => a.me.weapon === WEAPONS[worn] && a.me.specArmed;
  // the heard call blanks at a call change, and a swing then would still answer the old call
  const awaitingCall = () => call === undefined && heardStyle(a) === null;
  const holding = () => holdOverCallChange && (!swingsOffCallChange(a) || awaitingCall());
  const armSpec = () => (specLeft() && !lit() && !holding() ? [a.clicks.toggleSpec()] : []);
  const attack = () => (holding() ? [] : [a.clicks.attack(npc)]);
  const kiting = () => !holding() && kitesNow(a, worn, kiteTo);
  const armWielded = () => (a.me.weapon === WEAPONS[worn] ? armSpec() : []);
  const styleNow = yield* styleReader(a, call);
  let style = styleNow();
  yield* a.send(...switchTo(a, worn, style), ...armSpec(), ...attack());
  while (!isGone(a, npc) && !done()) {
    if (styleNow() !== style || switchDue()) {
      style = styleNow();
      worn = loadoutNow();
      yield* a.send(...switchTo(a, worn, style), ...armSpec(), ...attack());
    } else if (kiting()) {
      yield* kiteStep(a, kiteTo!);
    } else if (holding() !== a.me.idle) {
      // stops a swing that would start on the call change tick, or resumes once it can't
      yield* a.send(holding() ? a.clicks.walk(a.me.position) : a.clicks.attack(npc));
    } else {
      const arm = armWielded();
      yield* arm.length > 0 ? a.send(...arm) : a.wait();
    }
  }
}

function readerOf(loadout: Loadout | (() => Loadout)): () => Loadout {
  return typeof loadout === "function" ? loadout : () => loadout;
}

// a bow user walks between attacks until the tick before the next one is ready, then clicks the npc again for it
function kitesNow(a: PlayerApi, loadout: Loadout, kiteTo: Tile | undefined): boolean {
  return kiteTo !== undefined && WEAPONS[loadout] !== "dragon-claws" && a.me.attackReadyOn - a.tick >= 2;
}

function* kiteStep(a: PlayerApi, kiteTo: Tile): ScriptSteps {
  const walking = a.me.destination !== null && sameTile(a.me.destination, kiteTo);
  yield* walking || sameTile(a.me.position, kiteTo) ? a.wait() : a.send(a.clicks.walk(kiteTo));
}

/**
 * Attacks the npc once with the loadout, the spec too if asked, and returns once the attack goes off or it dies. A bow
 * user walks toward `kiteTo` while the attack isn't ready.
 */
export function* attackOnce(
  a: PlayerApi,
  npc: CombatNpcView,
  { loadout, spec = false, kiteTo }: { loadout: Loadout | (() => Loadout); spec?: boolean; kiteTo?: Tile },
): ScriptSteps {
  const readyBefore = a.me.attackReadyOn;
  const done = () => a.me.attackReadyOn !== readyBefore;
  yield* fightOne(a, npc, { loadout, spec, done, ...(kiteTo === undefined ? {} : { kiteTo }) });
}

// bow range, plus the 2 tiles a run covers while a click lands
const CLICK_RANGE = BOW_RANGE + 2;

/**
 * Returns whether the npc is close enough that a bow attack clicked now goes off as the player runs into range, so the
 * click barely changes their path.
 */
export function withinClickRange(a: PlayerApi, npc: CombatNpcView | undefined): boolean {
  return npc !== undefined && chebyshev(a.me.position, npc.position) <= CLICK_RANGE;
}

/** Returns whether the npc spawned at the time or later, e.g. the 24s fighter or one held back by the cap. */
export function spawnedFrom({ spawnedOn }: CombatNpcView, time: number): boolean {
  return spawnedOn >= Math.round(time / TICK);
}

/**
 * Attacks the npc once with the bow, in the style given (e.g. a guess at a changing call) or the heard one, and swings
 * through a call change. A tag keeps a fresh spawn from wandering. Never claws, which take longer to swing again (user).
 */
export function* tagWithBow(a: PlayerApi, npc: CombatNpcView, style?: AttackStyle): ScriptSteps {
  const readyBefore = a.me.attackReadyOn;
  const done = () => a.me.attackReadyOn !== readyBefore;
  yield* fightOne(a, npc, {
    loadout: "bow",
    holdOverCallChange: false,
    done,
    ...(style === undefined ? {} : { call: () => style }),
  });
}

/** Tags the npc with one bow attack, then switches to claws alone and specs it, swiping until it dies. */
export function* tagThenClawSpec(a: PlayerApi, npc: CombatNpcView): ScriptSteps {
  yield* attackOnce(a, npc, { loadout: "bow" });
  yield* fightOne(a, npc, { loadout: "claws-only", spec: true });
}

/**
 * Runs up the west side to the run-up tile, then on to the tile given, but breaks off the moment the first fighter or
 * ranger spawns, so the first attack goes off as soon as it can.
 */
export function* runUpWest(a: PlayerApi, then: Tile): ScriptSteps {
  const heading = a.me.destination !== null && sameTile(a.me.destination, RUN_UP_WEST_START);
  if (!heading) {
    yield* a.send(a.clicks.walk(RUN_UP_WEST_START));
  }
  yield* a.waitUntil(() => sameTile(a.me.position, RUN_UP_WEST_START) || a.game.combatNpcs.length > 0);
  if (a.game.combatNpcs.length === 0) {
    yield* a.send(a.clicks.walk(then));
  }
}

/** Wields the dark bow, waits for the kind's last npc to spawn from its usual spawn time, and fires one attack at it. */
export function* darkBowLast(a: PlayerApi, kind: "fighter" | "ranger", spawnTime: number): ScriptSteps {
  const spawn = Math.round(spawnTime / TICK);
  const last = () => a.game.combatNpcs.find((npc) => npc.kind === kind && !npc.dying && npc.spawnedOn >= spawn);
  yield* readyLoadout(a, "dark-bow");
  yield* a.waitUntil(() => last() !== undefined || a.time > spawnTime + TICK);
  const npc = last();
  if (npc !== undefined) {
    yield* attackOnce(a, npc, { loadout: "dark-bow" });
  }
}

/** Fights fighters and rangers with real attacks, by the plan. */
export function* fightCombatNpcs(a: PlayerApi, plan: FightPlan = {}): ScriptSteps {
  const { done = () => false, home } = plan;
  const tagged = new Map<string, number>();
  // the npc being fought needs no tag
  const fresh = (fought?: CombatNpcView) => freshToTag(a, plan, tagged, fought);
  while (!done()) {
    const npc = aimedAt(a, plan, nextTarget(a, plan));
    const toTag = fresh(npc);
    if (toTag !== undefined) {
      tagged.set(npcKey(toTag), a.tick);
      const kite = plan.kiteTo === undefined ? {} : { kiteTo: plan.kiteTo };
      yield* attackOnce(a, toTag, { loadout: () => bowFor(a, toTag), ...kite });
    } else if (npc === undefined) {
      const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home);
      const clicks = [
        ...(plan.ready === undefined ? [] : switchTo(a, plan.ready())),
        ...(walkHome ? [a.clicks.walk(home!)] : []),
      ];
      yield* clicks.length > 0 ? a.send(...clicks) : a.wait();
    } else {
      const fight = fightFor(a, npc, plan);
      yield* fightOne(a, npc, { ...fight, done: () => fight.done!() || fresh(npc) !== undefined });
    }
  }
}

// a venator shot aims at the npc with the most hitpoints that it bounces to, the plan's other picks at the npc itself
function aimedAt(a: PlayerApi, plan: FightPlan, npc: CombatNpcView | undefined): CombatNpcView | undefined {
  const venator = (each: CombatNpcView) => (plan.loadout?.(each) ?? "bow") === "venator";
  if (npc === undefined || !venator(npc)) {
    return npc;
  }
  return venatorTarget(a, npc, (other) => !(plan.skip?.(other) ?? false) && venator(other));
}

// how the plan fights the npc, until it's done or a preferred kind is up
function fightFor(a: PlayerApi, npc: CombatNpcView, plan: FightPlan): Parameters<typeof fightOne>[2] {
  const { done = () => false, prefer, loadout = () => "bow", spec = () => false, call, kiteTo, chase = true } = plan;
  const next = () => nextTarget(a, plan);
  const specUp = () => plan.specFirst === true && !spec(npc) && next() !== undefined && spec(next()!);
  const preferredUp = () => specUp() || (npc.kind !== prefer && next()?.kind === prefer);
  const outOfRange = () => !chase && distanceTo(a, npc) > BOW_RANGE;
  return {
    loadout: () => loadout(npc),
    spec: spec(npc),
    holdOverCallChange: !(plan.swingThroughCallChange?.(npc) ?? false),
    done: () => done() || preferredUp() || outOfRange(),
    ...(kiteTo === undefined ? {} : { kiteTo }),
    ...(call === undefined ? {} : { call }),
  };
}

/**
 * Bows a fighter or ranger within the bow's range once an attack is ready, then walks back onto the spot, and returns
 * whether it did. Holding a tile this way keeps the player where they block healers.
 */
export function* bowFromSpot(p: PlayerApi, spot: Tile): ScriptSteps<boolean> {
  const near = p.game.combatNpcs.find((npc) => !npc.dying && chebyshev(npc.position, p.me.position) <= BOW_RANGE);
  if (near === undefined || p.me.attackReadyOn > p.tick + 1) {
    return false;
  }
  yield* attackOnce(p, near, { loadout: "bow" });
  if (!sameTile(p.me.position, spot)) {
    yield* p.send(p.clicks.walk(spot));
  }
  return true;
}
