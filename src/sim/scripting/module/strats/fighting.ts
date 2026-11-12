import type { AttackStyle, CombatNpcView, Command, ItemKind, PlayerApi, ScriptSteps, Tile } from "../core/api";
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
const WEAPONS: Record<Loadout, ItemKind> = { claws: "dragon-claws", bow: "3rd-age-bow" };

/** What a player fights a fighter or ranger with: claws, or the 3rd age bow with the called arrows. */
export type Loadout = "claws" | "bow";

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
}

function wieldAll(a: PlayerApi, ...kinds: ItemKind[]): Command[] {
  return kinds.flatMap((kind) => a.clicks.wield(kind));
}

/** Returns the clicks that wield the loadout's gear still in the inventory and pick the called style. */
export function switchTo(a: PlayerApi, loadout: Loadout): Command[] {
  const call = a.game.attackCall;
  if (loadout === "claws") {
    return [...wieldAll(a, "dragon-claws", "void-melee-helm"), a.clicks.attackStyle(CLAW_BUTTONS[call])];
  }
  return [...wieldAll(a, "3rd-age-bow", "void-ranger-helm", ARROW_FOR_CALL[call]), a.clicks.attackStyle(RAPID)];
}

/** Returns the clicks that wield the toxic blowpipe on longrange, for tagging. */
export function switchToBlowpipe(a: PlayerApi): Command[] {
  return [...a.clicks.wield("toxic-blowpipe"), a.clicks.attackStyle(LONGRANGE)];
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
 * Attacks the npc with the loadout until it dies or the plan is done, lighting the spec bar for its first attack.
 * Switches style or arrows again after a call change.
 */
export function* fightOne(
  a: PlayerApi,
  npc: CombatNpcView,
  { loadout, spec = false, done = () => false }: { loadout: Loadout; spec?: boolean; done?: () => boolean },
): ScriptSteps {
  // a weapon switch unlights the bar
  const unlit = a.me.weapon !== WEAPONS[loadout] || !a.me.specArmed;
  const armSpec = spec && unlit && a.me.specEnergy >= CLAW_SPEC_COST ? [a.clicks.toggleSpec()] : [];
  yield* a.send(...switchTo(a, loadout), ...armSpec, a.clicks.attack(npc, { standIn: false }));
  let call = a.game.attackCall;
  while (!isGone(a, npc) && !done()) {
    if (a.game.attackCall !== call) {
      call = a.game.attackCall;
      yield* a.send(...switchTo(a, loadout), a.clicks.attack(npc, { standIn: false }));
    } else {
      yield* a.wait();
    }
  }
}

/** Fights fighters and rangers with real attacks, by the plan. */
export function* fightCombatNpcs(a: PlayerApi, plan: FightPlan = {}): ScriptSteps {
  const { done = () => false, prefer, loadout = () => "bow", spec = () => false, home } = plan;
  while (!done()) {
    const npc = nextTarget(a, prefer);
    if (npc === undefined) {
      const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home);
      yield* walkHome ? a.send(a.clicks.walk(home)) : a.wait();
    } else {
      const preferredUp = () => npc.kind !== prefer && nextTarget(a, prefer)?.kind === prefer;
      yield* fightOne(a, npc, { loadout: loadout(npc), spec: spec(npc), done: () => done() || preferredUp() });
    }
  }
}
