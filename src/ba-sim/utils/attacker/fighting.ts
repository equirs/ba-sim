import type {
  AttackStyle,
  CombatKind,
  CombatNpcView,
  Command,
  ItemKind,
  AttackerApi,
  ScriptSteps,
  Tile,
  WeaponKind,
} from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { livingCombatNpc, livingSpawnedFrom } from "../penance/combat-npcs";
import type { SpecLures } from "./spec-lures";
import type { AttackSpots, OffLimits } from "./off-limits";
import { stepOut } from "./step-out";
import { styleReader } from "../calls/heard-calls";
import { styleToTry } from "../calls/unheard-calls";
import { bowFor } from "./venator";
import { fightingBow, rangeOf, taggingBow, tagsFirst } from "./bows";
import { clawsOf, clawSwitchOf, specCostOf, type ClawFill } from "./claw-switch";
import { TICK } from "../../core/time";
import { SPAWN_INTERVAL_SECONDS, WEAPON_RANGES } from "../../mechanics";

const CLAW_BUTTONS: Record<AttackStyle, number> = { accurate: 0, aggressive: 1, controlled: 2, defensive: 3 };
const ARROW_FOR_CALL: Record<AttackStyle, ItemKind> = {
  controlled: "bullet-arrow",
  accurate: "field-arrow",
  aggressive: "blunt-arrow",
  defensive: "barbed-arrow",
};
const RAPID = 1;
/** The 3rd age bow's range on Rapid. */
export const BOW_RANGE = WEAPON_RANGES["3rd-age-bow"];
const LONGRANGE = 3;

// the claws and bows loadouts' weapons depend on what the player holds (see `weaponOf`)
const WEAPONS: Record<Loadout, WeaponKind> = {
  claws: "dragon-claws",
  "claws-only": "dragon-claws",
  bow: "3rd-age-bow",
  "tag-bow": "scorching-bow",
  venator: "venator-bow",
  "dark-bow": "dark-bow",
  msb: "magic-shortbow-i",
};

/**
 * What a player fights a fighter or ranger with:
 *
 * - `claws`: dragon claws with the melee helm and amulet. Players without them use burning claws or the magic shortbow.
 * - `claws-only`: just the claws, a quicker switch for a spec.
 * - `bow`: the fastest bow held, with the called arrows, ranged helm and necklace.
 * - `tag-bow`: the scorching bow if held, which reaches farthest, or else the same as `bow`.
 * - `venator`: the venator bow, whose arrows bounce to nearby npcs.
 * - `dark-bow`: fires two arrows.
 * - `msb`: the magic shortbow (i), whose spec fires two arrows.
 *
 * Players who also swap their cape and ring, e.g. the 2nd attacker's 5-way switch, swap those with each loadout.
 *
 * @category Weapons and gear
 */
export type Loadout = "claws" | "claws-only" | "bow" | "tag-bow" | "venator" | "dark-bow" | "msb";

/**
 * How a player fights fighters and rangers with real attacks.
 *
 * @category Whole fights
 */
export interface FightPlan {
  /** Stops fighting once this holds. */
  readonly done?: () => boolean;
  /** Fights this kind first, nearest first within each kind, and leaves another kind when one is up. */
  readonly prefer?: "fighter" | "ranger";
  /** Fights the npcs this holds for ahead of any other, and tags no other while one is up (e.g. the 6s spawns). */
  readonly first?: (npc: CombatNpcView) => boolean;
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
  /**
   * Returns the loadout to wear while nothing is up to fight, so the next attack needs no switch (e.g. `clawsBefore`).
   */
  readonly ready?: () => Loadout;
  /**
   * Tags the npcs this holds for with one bow attack each before anything else, while no player has hit them, e.g.
   * fresh fighters, so they come to the player. Without it, a plan with arrows tags fresh npcs of its `prefer` kind.
   */
  readonly tagFresh?: (npc: CombatNpcView) => boolean;
  /**
   * Tags the npcs this holds for with one bow attack whenever they target no attacker, e.g. fresh fighters. It tags
   * again if one is still free a few ticks later.
   */
  readonly tagWandering?: (npc: CombatNpcView) => boolean;
  /** Lures fighters the player claw specs from afar, ahead of fighting anything else. */
  readonly lures?: SpecLures;
  /**
   * Never stands on these tiles, and fights only npcs it can hit from the others. `inSightAtSpawnChecks` by default.
   */
  readonly offLimits?: OffLimits;
  /** Clicks a bow tag on a fresh npc this holds for once the time comes, wherever it is (e.g. `tagSpawnFirst`). */
  readonly tagAt?: { readonly time: number; readonly npc: (npc: CombatNpcView) => boolean };
}

// the melee and ranged piece of each slot the 5-way switch swaps beyond the helm and neck
const SWAPPED_PIECES: readonly (readonly [melee: ItemKind, ranged: ItemKind])[] = [
  ["infernal-max-cape", "dizanas-max-cape"],
  ["ultor-ring", "venator-ring"],
];

function wieldAll(a: AttackerApi, ...kinds: ItemKind[]): Command[] {
  return kinds.flatMap((kind) => a.clicks.wield(kind));
}

// the pieces for the style whose counterparts are worn, which leaves alone e.g. a main's worn skillcape
function swappedPieces(a: AttackerApi, style: "melee" | "ranged"): ItemKind[] {
  return SWAPPED_PIECES.filter(([melee, ranged]) => a.me.wears(style === "melee" ? ranged : melee)).map(
    ([melee, ranged]) => (style === "melee" ? melee : ranged),
  );
}

/**
 * Returns the clicks that wield the loadout's gear still in the inventory and pick the style, the heard one by default.
 * Without a style, the claws keep theirs and a bow its arrows. The target, if known, helps pick what fills the claws.
 *
 * @category Weapons and gear
 */
export function switchTo(
  a: AttackerApi,
  loadout: Loadout,
  call: AttackStyle | null = a.heard,
  target?: CombatKind,
): Command[] {
  const filled = resolved(a, loadout, target, call);
  const weapon = weaponOf(a, filled);
  const gear = wieldAll(a, weapon, ...switchGear(a, filled, call));
  if (isClaws(filled)) {
    return [...gear, ...(call === null ? [] : pickStyle(a, weapon, CLAW_BUTTONS[call]))];
  }
  return [...gear, ...pickStyle(a, weapon, RAPID)];
}

// the items a switch to the loadout wields besides its weapon
function switchGear(a: AttackerApi, loadout: Loadout, call: AttackStyle | null): ItemKind[] {
  if (isClaws(loadout)) {
    return loadout === "claws" ? ["void-melee-helm", "amulet-of-rancour", ...swappedPieces(a, "melee")] : [];
  }
  const arrows = call === null ? [] : [arrowsFor(call)];
  return ["void-ranger-helm", "necklace-of-rupture", ...swappedPieces(a, "ranged"), ...arrows];
}

// the msb's spec in place of a claws loadout, for a player whose claw spec it fills
function resolved(a: AttackerApi, loadout: Loadout, target?: CombatKind, call: AttackStyle | null = a.heard): Loadout {
  if (!isClaws(loadout)) {
    return loadout;
  }
  const wield = (fill: ClawFill, style: AttackStyle) => switchGear(a, fill === "msb" ? "msb" : loadout, style);
  return clawSwitchOf(a, { wield, call, ...(target === undefined ? {} : { target }) }) === "msb" ? "msb" : loadout;
}

/** Returns the weapon the loadout attacks with. */
export function weaponOf(a: AttackerApi, loadout: Loadout): WeaponKind {
  if (isClaws(loadout)) {
    return clawsOf(a);
  }
  return loadout === "bow" ? fightingBow(a) : loadout === "tag-bow" ? taggingBow(a) : WEAPONS[loadout];
}

/** Wields the loadout ahead of the attack that needs it, e.g. the dark bow while waiting for a ranger to spawn. */
export function* readyLoadout(a: AttackerApi, loadout: Loadout): ScriptSteps {
  const clicks = switchTo(a, loadout);
  if (clicks.length > 0) {
    yield* a.send(...clicks);
  }
}

/** Returns the arrows that hit in the style. */
export function arrowsFor(style: AttackStyle): ItemKind {
  return ARROW_FOR_CALL[style];
}

/**
 * Returns claws from the spawn before each of the spawns until it's out, else the bow, for `FightPlan.ready`. A player
 * waiting on a spawn to claw spec has the claws on already, and goes back to the bow after the spec.
 *
 * @category Weapons and gear
 */
export function clawsBefore(
  a: AttackerApi,
  spawns: readonly number[],
  claws: "claws" | "claws-only" = "claws",
): () => Loadout {
  return () => (spawns.some((at) => a.time >= at - SPAWN_INTERVAL_SECONDS && a.time <= at) ? claws : "bow");
}

/**
 * Puts on any melee gear still off, picks the style on the claws, then wields the blowpipe. Players ready a blowpipe
 * tag before a claw spec in this order.
 *
 * @category Weapons and gear
 */
export function* meleeThenBlowpipe(a: AttackerApi, style: AttackStyle): ScriptSteps {
  yield* a.send(...switchTo(a, "claws", style));
  yield* a.send(...switchToBlowpipe(a));
}

/** Returns the clicks that wield the toxic blowpipe on longrange, for tagging. */
export function switchToBlowpipe(a: AttackerApi): Command[] {
  return [...a.clicks.wield("toxic-blowpipe"), ...pickStyle(a, "toxic-blowpipe", LONGRANGE)];
}

// the style click, unless the weapon is already on that style
function pickStyle(a: AttackerApi, weapon: WeaponKind, button: number): Command[] {
  return a.me.styleFor(weapon) === button ? [] : [a.clicks.attackStyle(button)];
}

/**
 * Throws one dart at the npc with the blowpipe, and waits until it leaves the hand.
 *
 * @category Tagging
 */
export function* tag(a: AttackerApi, npc: CombatNpcView): ScriptSteps {
  const readyBefore = a.me.attackReadyOn;
  yield* a.send(...switchToBlowpipe(a), a.clicks.attack(npc));
  yield* a.waitUntil(() => a.me.attackReadyOn !== readyBefore || isGone(a, npc), Infinity);
}

function isGone(a: AttackerApi, { kind, id }: CombatNpcView): boolean {
  return livingCombatNpc(a, kind, id) === undefined;
}

/**
 * Returns whether the player's next attack starts off a call change tick. One on the tick answers the old call only
 * when the player's turn comes before the scroller's, so it waits a tick. The call timer counts a stall's delay.
 *
 * @category Single attacks
 */
export function swingsOffCallChange(a: AttackerApi): boolean {
  return Math.max(a.tick + 1, a.me.attackReadyOn) !== a.game.nextCallChangeTick;
}

/**
 * How {@link fightOne} fights an npc.
 *
 * @category Single attacks
 */
export interface FightOneOptions {
  /** What to fight with. A function is read again before each attack. */
  readonly loadout: Loadout | (() => Loadout);
  /** Whether to use a spec, if the player has the energy. */
  readonly spec?: boolean;
  readonly done?: () => boolean;
  /** Returns the style to attack in, e.g. a guess at a new call, instead of the last heard one. */
  readonly call?: () => AttackStyle;
  /** Whether to hold attacks over a call change, which is the default. */
  readonly holdOverCallChange?: boolean;
  /** A tile to walk toward between bow attacks, so the npc follows the player there. */
  readonly kiteTo?: Tile;
  /** Stops before the player lands on an off-limits tile, and steps out of a claw spec onto an allowed one. */
  readonly spots?: AttackSpots;
}

/**
 * Attacks the npc until it dies or `done` holds, in the style the player last heard. Waits for the first call if there
 * isn't one yet, and changes gear when the call or the loadout does.
 *
 * By default, holds attacks that would start on a call change tick, then waits to hear the new call. A spec goes out on
 * the first attack off that tick. Claws are only for specs, so without one left, a player with arrows fights with a
 * bow.
 *
 * @category Single attacks
 */
export function* fightOne(
  a: AttackerApi,
  npc: CombatNpcView,
  { loadout, spec = false, done = () => false, call, holdOverCallChange = true, kiteTo, spots }: FightOneOptions,
): ScriptSteps {
  const energyBefore = a.me.specEnergy;
  const specLeft = () => spec && hasSpec(a, readerOf(loadout)(), energyBefore, npc.kind);
  const readyBefore = a.me.attackReadyOn;
  const loadoutNow = () =>
    loadoutFor(a, npc, readerOf(loadout)(), { specLeft: specLeft(), firstShot: a.me.attackReadyOn === readyBefore });
  let worn = loadoutNow();
  // a tag's bow comes off as soon as the tag goes, while the player runs in
  const switchDue = () => (worn === "tag-bow" || a.me.attackReadyOn - a.tick <= 1) && loadoutNow() !== worn;
  // e.g. a stall shield took a two-handed bow off
  const weaponOff = () => a.me.weapon !== weaponOf(a, worn) && a.me.count(weaponOf(a, worn)) > 0;
  const specDone = () => isClaws(worn) && !isClaws(loadoutNow());
  // a weapon switch unlights the bar
  const lit = () => a.me.weapon === weaponOf(a, worn) && a.me.specArmed;
  // the heard call blanks at a call change, and a swing then would still answer the old call
  const awaitingCall = () => call === undefined && styleToTry(a) === null;
  const holding = () => holdOverCallChange && (!swingsOffCallChange(a) || awaitingCall());
  const armSpec = () => (specLeft() && !lit() && !holding() ? [a.clicks.toggleSpec()] : []);
  const attack = () => (holding() ? [] : [a.clicks.attack(npc)]);
  const kiteClear = () => spots === undefined || spots.walkClear(a.previewLandings(a.clicks.walk(kiteTo!)));
  const kiting = () => !holding() && kitesNow(a, worn, kiteTo) && kiteClear();
  const armWielded = () => (a.me.weapon === weaponOf(a, worn) ? armSpec() : []);
  // an attack whose path could land off-limits doesn't go out at all
  const firstClickOff = () => spots?.steppingOff(npc, rangeOf(weaponOf(a, worn))) ?? false;
  if (firstClickOff()) {
    return;
  }
  const styleNow = yield* styleReader(a, call);
  let style = styleNow();
  const regear = () => styleNow() !== style || switchDue() || weaponOff();
  yield* a.send(...switchTo(a, worn, style, npc.kind), ...armSpec(), ...attack());
  const over = () => isGone(a, npc) || done() || (spots?.steppingOff(npc) ?? false);
  while (!over()) {
    if (specDone()) {
      // out of the npc's reach right after the spec, then the bow
      worn = loadoutNow();
      yield* a.send(...switchTo(a, worn, style, npc.kind), ...stepOut(a, npc, spots));
      yield* a.waitUntil(() => a.me.destination === null || isGone(a, npc) || done(), STEP_OUT_TICKS);
      yield* a.send(...attack());
    } else if (regear()) {
      style = styleNow();
      worn = loadoutNow();
      yield* a.send(...switchTo(a, worn, style, npc.kind), ...armSpec(), ...attack());
    } else if (kiting()) {
      yield* kiteStep(a, kiteTo!);
    } else if (holding() !== a.me.idle) {
      // stops a swing that would start on the call change tick, or resumes once it can't, with the spec lit again
      yield* a.send(...(holding() ? [a.clicks.walk(a.me.position)] : [...armSpec(), a.clicks.attack(npc)]));
    } else {
      const arm = armWielded();
      yield* arm.length > 0 ? a.send(...arm) : a.wait();
    }
  }
}

/**
 * Returns the loadout for the next attack. The claws only spec: after one, or without one, the player fights with a
 * bow. One without arrows (e.g. the W2 and W3 Earlies main) keeps the claws. A first shot at an npc nobody has hit, out
 * of the bow's range, goes out with the tagging bow.
 */
function loadoutFor(
  a: AttackerApi,
  npc: CombatNpcView,
  wanted: Loadout,
  { specLeft, firstShot }: { specLeft: boolean; firstShot: boolean },
): Loadout {
  const filled = isClaws(wanted) && !specLeft && carriesArrows(a) ? bowFor(a, npc) : resolved(a, wanted, npc.kind);
  const now = livingCombatNpc(a, npc.kind, npc.id) ?? npc;
  return filled === "bow" && firstShot && tagsFirst(a, now) ? "tag-bow" : filled;
}

// the bar is still as full as before the fight, and holds enough for the loadout's spec
function hasSpec(a: AttackerApi, loadout: Loadout, energyBefore: number, target: CombatKind): boolean {
  return a.me.specEnergy >= Math.max(energyBefore, specCostOf(weaponOf(a, resolved(a, loadout, target))));
}

export const carriesArrows = (a: AttackerApi) => Object.values(ARROW_FOR_CALL).some((arrows) => a.me.count(arrows) > 0);

const isClaws = (loadout: Loadout) => loadout === "claws" || loadout === "claws-only";

// the most ticks the step out of a claw spec takes
const STEP_OUT_TICKS = 2;

function readerOf(loadout: Loadout | (() => Loadout)): () => Loadout {
  return typeof loadout === "function" ? loadout : () => loadout;
}

// a bow user walks between attacks until the tick before the next one is ready, then clicks the npc again for it
function kitesNow(a: AttackerApi, loadout: Loadout, kiteTo: Tile | undefined): boolean {
  return kiteTo !== undefined && !isClaws(loadout) && a.me.attackReadyOn - a.tick >= 2;
}

function* kiteStep(a: AttackerApi, kiteTo: Tile): ScriptSteps {
  const walking = a.me.destination !== null && sameTile(a.me.destination, kiteTo);
  yield* walking || sameTile(a.me.position, kiteTo) ? a.wait() : a.startWalking(kiteTo);
}

/**
 * Attacks the npc once with the loadout, the spec too if asked, and returns once the attack goes off or it dies. A bow
 * user walks toward `kiteTo` while the attack isn't ready.
 *
 * @category Single attacks
 */
export function* attackOnce(
  a: AttackerApi,
  npc: CombatNpcView,
  {
    loadout,
    spec = false,
    kiteTo,
    spots,
  }: { loadout: Loadout | (() => Loadout); spec?: boolean; kiteTo?: Tile; spots?: AttackSpots },
): ScriptSteps {
  const readyBefore = a.me.attackReadyOn;
  const done = () => a.me.attackReadyOn !== readyBefore;
  const optional = { ...(kiteTo === undefined ? {} : { kiteTo }), ...(spots === undefined ? {} : { spots }) };
  yield* fightOne(a, npc, { loadout, spec, done, ...optional });
}

// bow range, plus the 2 tiles a run covers while a click lands
const CLICK_RANGE = BOW_RANGE + 2;

/**
 * Returns whether the npc is close enough that a bow attack clicked now goes off as the player runs into range, so the
 * click barely changes their path.
 *
 * @category Tagging
 */
export function withinClickRange(a: AttackerApi, npc: CombatNpcView | undefined): boolean {
  return npc !== undefined && chebyshev(a.me.position, npc.position) <= CLICK_RANGE;
}

/**
 * Attacks the npc once with the bow, in the style given (e.g. a guess at a changing call) or the heard one, and swings
 * through a call change. A tag keeps a fresh spawn from wandering. Never claws, which take longer to swing again.
 *
 * @category Tagging
 */
export function* tagWithBow(a: AttackerApi, npc: CombatNpcView, style?: AttackStyle): ScriptSteps {
  const readyBefore = a.me.attackReadyOn;
  const done = () => a.me.attackReadyOn !== readyBefore;
  yield* fightOne(a, npc, {
    loadout: "bow",
    holdOverCallChange: false,
    done,
    ...(style === undefined ? {} : { call: () => style }),
  });
}

/**
 * Tags the npc with one bow attack, then switches to claws alone and specs it, and goes back to the bow.
 *
 * @category Tagging
 */
export function* tagThenClawSpec(a: AttackerApi, npc: CombatNpcView): ScriptSteps {
  yield* attackOnce(a, npc, { loadout: "bow" });
  yield* fightOne(a, npc, { loadout: "claws-only", spec: true });
}

/**
 * The bow a last spawn gets: the dark bow, or the magic shortbow, which fires its spec.
 *
 * @category Last spawns
 */
export type LastBow = "dark-bow" | "msb";

/**
 * Wields the dark bow, or the bow given, waits for the kind's last npc to spawn from its usual spawn time, and fires
 * one attack at it. With `tag`, a 3rd age bow shot goes first.
 *
 * @category Last spawns
 */
export function* darkBowLast(
  a: AttackerApi,
  kind: "fighter" | "ranger",
  spawnTime: number,
  { tag = false, bow = "dark-bow" }: { tag?: boolean; bow?: LastBow } = {},
): ScriptSteps {
  const last = () => livingSpawnedFrom(a, kind, spawnTime);
  yield* readyLoadout(a, tag ? "bow" : bow);
  yield* a.waitUntil(() => last() !== undefined || a.time > spawnTime + TICK);
  if (tag && last() !== undefined) {
    yield* attackOnce(a, last()!, { loadout: "bow" });
  }
  const npc = last();
  if (npc !== undefined) {
    yield* attackOnce(a, npc, { loadout: bow, spec: bow === "msb" });
  }
}

/**
 * Bows a fighter or ranger within the bow's range once an attack is ready, then walks back onto the spot, and returns
 * whether it did. Holding a tile this way keeps the player where they block healers.
 *
 * @category Single attacks
 */
export function* bowFromSpot(p: AttackerApi, spot: Tile): ScriptSteps<boolean> {
  const near = p.game.combatNpcs.find((npc) => !npc.dying && chebyshev(npc.position, p.me.position) <= BOW_RANGE);
  if (near === undefined || p.me.attackReadyOn > p.tick + 1) {
    return false;
  }
  yield* attackOnce(p, near, { loadout: "bow" });
  if (!sameTile(p.me.position, spot)) {
    yield* p.startWalking(spot);
  }
  return true;
}
