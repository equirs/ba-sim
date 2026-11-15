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
import { sameTile } from "../core/tile";

const CLAW_BUTTONS: Record<AttackStyle, number> = { accurate: 0, aggressive: 1, controlled: 2, defensive: 3 };
const ARROW_FOR_CALL: Record<AttackStyle, ItemKind> = {
  controlled: "bullet-arrow",
  accurate: "field-arrow",
  aggressive: "blunt-arrow",
  defensive: "barbed-arrow",
};
const RAPID = 1;
const LONGRANGE = 3;
const CLAW_SPEC_COST = 50;
// call changes from the wave's start, in ticks: the first at 30.6, then every 30 seconds
const FIRST_CALL_CHANGE = 51;
const CALL_INTERVAL = 50;
/** Ticks from a swing to its last hit landing, at most: a claw spec's second pair, or an arrow from range. */
export const LANDS_WITHIN: Record<Loadout, number> = { claws: 2, bow: 3, venator: 3 };
// a claw swing's hit lands the tick after it
const CLAW_HIT_LANDS = 1;

/** Returns the ticks from a swing at the npc to its last hit landing: 1 for a claw swing, 2 for a spec, else an arrow's. */
export function landingTicks(a: PlayerApi, loadout: Loadout, npc: CombatNpcView, specLit: boolean): number {
  if (loadout === "claws") {
    return specLit ? LANDS_WITHIN.claws : CLAW_HIT_LANDS;
  }
  // a bow's hit delay is 1 + floor((3 + distance) / 6), and npcs take hits a tick after it
  return 2 + Math.floor((3 + distanceTo(a, npc)) / 6);
}
const WEAPONS: Record<Loadout, WeaponKind> = { claws: "dragon-claws", bow: "3rd-age-bow", venator: "venator-bow" };

/**
 * What a player fights a fighter or ranger with: claws with the melee helm and amulet, or a bow with the called arrows,
 * the ranged helm and necklace. The venator bow's arrows bounce to npcs next to the target.
 */
export type Loadout = "claws" | "bow" | "venator";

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
  /** Walks to this tile while nothing is left to fight. */
  readonly home?: Tile;
  /** Returns the style to attack in, the attack call by default. */
  readonly call?: () => AttackStyle;
}

function wieldAll(a: PlayerApi, ...kinds: ItemKind[]): Command[] {
  return kinds.flatMap((kind) => a.clicks.wield(kind));
}

/** Returns the clicks that wield the loadout's gear still in the inventory and pick the style, the called one by default. */
export function switchTo(a: PlayerApi, loadout: Loadout, call: AttackStyle = a.game.attackCall): Command[] {
  if (loadout === "claws") {
    const gear = wieldAll(a, "dragon-claws", "void-melee-helm", "amulet-of-rancour");
    return [...gear, ...pickStyle(a, "dragon-claws", CLAW_BUTTONS[call])];
  }
  const gear = wieldAll(a, WEAPONS[loadout], "void-ranger-helm", "necklace-of-rupture", ARROW_FOR_CALL[call]);
  return [...gear, ...pickStyle(a, WEAPONS[loadout], RAPID)];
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
  yield* a.send(...switchToBlowpipe(a), a.clicks.attack(npc, { standIn: false }));
  yield* a.waitUntil(() => a.me.attackReadyOn !== readyBefore || isGone(a, npc), Infinity);
}

/** Returns the spawned combat npc of the kind with the spawn order, if it is still alive. */
export function livingCombatNpc(a: PlayerApi, kind: "fighter" | "ranger", id: number): CombatNpcView | undefined {
  return a.game.combatNpcs.find((npc) => npc.kind === kind && npc.id === id && !npc.dying);
}

function isGone(a: PlayerApi, { kind, id }: CombatNpcView): boolean {
  return livingCombatNpc(a, kind, id) === undefined;
}

function distanceTo(a: PlayerApi, { position }: CombatNpcView): number {
  const { x, y } = a.me.position;
  return Math.max(Math.abs(position.x - x), Math.abs(position.y - y));
}

function nextTarget(a: PlayerApi, prefer: FightPlan["prefer"]): CombatNpcView | undefined {
  const score = (npc: CombatNpcView) => (npc.kind === prefer ? 0 : 1000) + distanceTo(a, npc);
  return a.game.combatNpcs.filter(({ dying }) => !dying).sort((p, q) => score(p) - score(q))[0];
}

/**
 * Returns whether the player's next attack, with hits landing within the ticks after it starts, lands before the next
 * call change. Calls change at 30.6 and every 30 seconds after; stalls aren't counted.
 */
export function landsBeforeCallChange(a: PlayerApi, landsWithin: number): boolean {
  const nextChange =
    FIRST_CALL_CHANGE + Math.max(0, Math.ceil((a.tick + 1 - FIRST_CALL_CHANGE) / CALL_INTERVAL)) * CALL_INTERVAL;
  const swing = Math.max(a.tick + 1, a.me.attackReadyOn);
  return swing + landsWithin < nextChange;
}

/**
 * Attacks the npc with the loadout until it dies or the plan is done. Holds any attack whose hits would land after a
 * call change, then attacks in the new call, since the collector calls it on time (user); a guess at the new call opts
 * out. A spec lights the bar for the first attack that lands before a call change could make it wrong. Switches style
 * or arrows again when the style to attack in changes.
 */
export function* fightOne(
  a: PlayerApi,
  npc: CombatNpcView,
  {
    loadout,
    spec = false,
    done = () => false,
    call = () => a.game.attackCall,
    holdOverCallChange = true,
  }: {
    loadout: Loadout;
    spec?: boolean;
    done?: () => boolean;
    call?: () => AttackStyle;
    holdOverCallChange?: boolean;
  },
): ScriptSteps {
  const energyBefore = a.me.specEnergy;
  const specLeft = () => spec && a.me.specEnergy >= energyBefore && a.me.specEnergy >= CLAW_SPEC_COST;
  // a weapon switch unlights the bar
  const lit = () => a.me.weapon === WEAPONS[loadout] && a.me.specArmed;
  const armSpec = () =>
    specLeft() && !lit() && landsBeforeCallChange(a, LANDS_WITHIN.claws) ? [a.clicks.toggleSpec()] : [];
  const holding = () =>
    holdOverCallChange && !landsBeforeCallChange(a, landingTicks(a, loadout, npc, lit() || specLeft()));
  const attack = () => (holding() ? [] : [a.clicks.attack(npc, { standIn: false })]);
  let style = call();
  yield* a.send(...switchTo(a, loadout, style), ...armSpec(), ...attack());
  while (!isGone(a, npc) && !done()) {
    if (call() !== style) {
      style = call();
      yield* a.send(...switchTo(a, loadout, style), ...armSpec(), ...attack());
    } else if (holding() !== a.me.idle) {
      // stops a swing that would land after the call change, or resumes once it can't
      yield* a.send(holding() ? a.clicks.walk(a.me.position) : a.clicks.attack(npc, { standIn: false }));
    } else {
      const arm = a.me.weapon === WEAPONS[loadout] ? armSpec() : [];
      yield* arm.length > 0 ? a.send(...arm) : a.wait();
    }
  }
}

/** Fights fighters and rangers with real attacks, by the plan. */
export function* fightCombatNpcs(a: PlayerApi, plan: FightPlan = {}): ScriptSteps {
  const { done = () => false, prefer, loadout = () => "bow", spec = () => false, home, call } = plan;
  while (!done()) {
    const npc = nextTarget(a, prefer);
    if (npc === undefined) {
      const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home);
      yield* walkHome ? a.send(a.clicks.walk(home)) : a.wait();
    } else {
      const preferredUp = () => npc.kind !== prefer && nextTarget(a, prefer)?.kind === prefer;
      const fight = { loadout: loadout(npc), spec: spec(npc), done: () => done() || preferredUp() };
      yield* fightOne(a, npc, call === undefined ? fight : { ...fight, call });
    }
  }
}
