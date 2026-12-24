import type { CombatNpcView, AttackerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { freshToTag, npcKey } from "./combat-tags";
import { attackOnce, fightOne, switchTo, weaponOf, type FightPlan, type Loadout } from "./fighting";
import { rangeOf } from "./bows";
import { bowFor, venatorTarget } from "./venator";
import { LeftoverSearch, leftoversOutOfView } from "./leftovers";
import { AttackSpots } from "./off-limits";
import { TeammateChase, teammateRank } from "./teammate-chase";
import { livingCombatNpc } from "../penance/combat-npcs";

function nextTarget(a: AttackerApi, plan: FightPlan, chase: TeammateChase): CombatNpcView | undefined {
  const { prefer, first = () => false } = plan;
  const specFirst = (npc: CombatNpcView) => plan.specFirst === true && (plan.spec?.(npc) ?? false);
  const score = (npc: CombatNpcView) =>
    (first(npc) ? 0 : 16000) +
    (specFirst(npc) ? 0 : 8000) +
    teammateRank(a, npc) * 2000 +
    (npc.kind === prefer ? 0 : 1000) +
    chebyshev(a.me.position, npc.position);
  const reachable = (npc: CombatNpcView) => !npc.dying && !(plan.skip?.(npc) ?? false) && chase.chases(npc);
  return a.game.combatNpcs.filter(reachable).sort((p, q) => score(p) - score(q))[0];
}

/**
 * Fights fighters and rangers with real attacks, by the plan.
 *
 * @category Whole fights
 */
export function* fightCombatNpcs(a: AttackerApi, plan: FightPlan = {}): ScriptSteps {
  const { done = () => false } = plan;
  const fight = new CombatFight(a, plan);
  while (!done()) {
    const tick = a.tick;
    yield* fight.step();
    // e.g. a fight that stopped before its first click
    if (a.tick === tick) {
      yield* a.wait();
    }
  }
}

// one fight's state across its steps
class CombatFight {
  readonly #a: AttackerApi;
  readonly #plan: FightPlan;
  readonly #spots: AttackSpots | undefined;
  readonly #tagged = new Map<string, number>();
  readonly #search: LeftoverSearch;
  readonly #chase: TeammateChase;
  // a spec that doesn't kill leaves the npc to the bow, since the next spec is for a later spawn
  readonly #specced = new Set<string>();
  // the npc the last attack click went to, which the player keeps walking after until another click
  #attacking: CombatNpcView | undefined;

  constructor(a: AttackerApi, plan: FightPlan) {
    this.#a = a;
    this.#search = new LeftoverSearch(a);
    this.#spots = plan.offLimits === undefined ? undefined : new AttackSpots(a, plan.offLimits);
    this.#plan = this.#spots === undefined ? plan : this.#offLimitsPlan(plan, this.#spots);
    this.#chase = new TeammateChase(a, this.#plan);
  }

  *step(): ScriptSteps {
    const a = this.#a;
    const stop = this.#stopOffLimits();
    if (stop !== null) {
      this.#attacking = undefined;
      return yield* a.send(a.clicks.walk(stop));
    }
    const lure = this.#plan.lures?.step(a) ?? null;
    if (lure !== null) {
      return yield* lure;
    }
    const timed = this.#timedTag();
    if (timed !== undefined) {
      return yield* this.#tag(timed);
    }
    const npc = aimedAt(a, this.#plan, nextTarget(a, this.#plan, this.#chase));
    const toTag = this.#fresh(npc);
    const spot = this.#spotAway(toTag ?? npc, toTag !== undefined);
    if (spot !== null) {
      this.#attacking = undefined;
      yield* walkOn(a, spot);
    } else if (toTag !== undefined) {
      yield* this.#tag(toTag);
    } else if (npc === undefined) {
      yield* standBy(a, this.#plan, this.#search, this.#spots);
    } else {
      yield* this.#fight(npc);
    }
  }

  // Where to walk to before the player lands off-limits: its own tile to stop, or out of an off-limits tile underfoot,
  // e.g. with a healer spawn coming
  #stopOffLimits(): Tile | null {
    const spots = this.#spots;
    if (spots === undefined || !spots.steppingOff(this.#attacking)) {
      return null;
    }
    return (spots.offHere() ? spots.escape() : null) ?? this.#a.me.position;
  }

  // the plan's timed tag once it's due, retried a few ticks after a click that didn't hit
  #timedTag(): CombatNpcView | undefined {
    const { tagAt } = this.#plan;
    if (tagAt === undefined || this.#a.time < tagAt.time) {
      return undefined;
    }
    const retry = (npc: CombatNpcView) => this.#a.tick - (this.#tagged.get(npcKey(npc)) ?? -TAG_RETRY) >= TAG_RETRY;
    const npc = this.#a.game.combatNpcs.find(
      (each) => tagAt.npc(each) && !each.dying && each.hitsplats.length === 0 && retry(each),
    );
    const range = npc === undefined ? 0 : rangeOf(weaponOf(this.#a, bowFor(this.#a, npc)));
    return npc !== undefined && (this.#spots?.attackPathClear(npc, range) ?? true) ? npc : undefined;
  }

  // the npc being fought needs no tag
  #fresh(fought?: CombatNpcView): CombatNpcView | undefined {
    return freshToTag(this.#a, this.#plan, this.#tagged, fought);
  }

  get #withSpots(): { spots?: AttackSpots } {
    return this.#spots === undefined ? {} : { spots: this.#spots };
  }

  // the plan's spots, else the chase's for an npc it chases only because it's on a teammate
  #spotsFor(npc: CombatNpcView): { spots?: AttackSpots } {
    const spots = this.#spots ?? (this.#chase.onTeammate(npc) ? this.#chase.spots : undefined);
    return spots === undefined ? {} : { spots };
  }

  *#tag(npc: CombatNpcView): ScriptSteps {
    this.#tagged.set(npcKey(npc), this.#a.tick);
    this.#attacking = npc;
    const kite = this.#plan.kiteTo === undefined ? {} : { kiteTo: this.#plan.kiteTo };
    yield* attackOnce(this.#a, npc, { loadout: () => bowFor(this.#a, npc), ...kite, ...this.#withSpots });
  }

  *#fight(npc: CombatNpcView): ScriptSteps {
    const fight = fightFor(this.#a, npc, this.#plan, this.#chase);
    this.#attacking = npc;
    const energy = this.#a.me.specEnergy;
    const spec = fight.spec === true && !this.#specced.has(npcKey(npc));
    const lureDue = () => this.#plan.lures?.due(this.#a) ?? false;
    const tagDue = () => this.#timedTag() !== undefined;
    // e.g. a safety spec after a low first hit, which a fresh fight arms
    const specTurnedOn = () => !spec && (this.#plan.spec?.(npc) ?? false) && !this.#specced.has(npcKey(npc));
    const stop = () => fight.done!() || this.#fresh(npc) !== undefined || lureDue() || tagDue() || specTurnedOn();
    yield* fightOne(this.#a, npc, { ...fight, spec, done: stop, ...this.#spotsFor(npc) });
    if (this.#a.me.specEnergy < energy) {
      this.#specced.add(npcKey(npc));
    }
  }

  // the range of the next attack on the npc by the plan: a claw spec's, else its bow's, since claws only spec
  #rangeFor(plan: FightPlan, npc: CombatNpcView): number {
    const loadout = plan.loadout?.(npc) ?? "bow";
    const clawSpec = isClaws(loadout) && (plan.spec?.(npc) ?? false) && !this.#specced.has(npcKey(npc));
    const bow = isClaws(loadout) ? bowFor(this.#a, npc) : loadout;
    return rangeOf(weaponOf(this.#a, clawSpec ? loadout : bow));
  }

  // The plan with the npcs no allowed tile reaches skipped. A claw spec no allowed tile beside the npc reaches goes to
  // the bow instead.
  #offLimitsPlan(plan: FightPlan, spots: AttackSpots): FightPlan {
    const reaches = (npc: CombatNpcView) => spots.spot(npc, this.#rangeFor(plan, npc)) !== null;
    const bowReaches = (npc: CombatNpcView) =>
      spots.spot(npc, rangeOf(weaponOf(this.#a, bowFor(this.#a, npc)))) !== null;
    return {
      ...plan,
      skip: (npc) => (plan.skip?.(npc) ?? false) || (!reaches(npc) && !bowReaches(npc)),
      spec: (npc) => (plan.spec?.(npc) ?? false) && reaches(npc),
      loadout: (npc) => (reaches(npc) ? (plan.loadout?.(npc) ?? "bow") : bowFor(this.#a, npc)),
    };
  }

  // the allowed tile to attack the npc from, when it isn't the player's own. Tags go out with the bow
  #spotAway(npc: CombatNpcView | undefined, tag: boolean): Tile | null {
    if (this.#spots === undefined || npc === undefined) {
      return null;
    }
    const range = tag ? rangeOf(weaponOf(this.#a, bowFor(this.#a, npc))) : this.#rangeFor(this.#plan, npc);
    // an attack click follows a moving npc, where a walk to a spot beside it meets it on the tile it steps to
    if (this.#spots.attackPathClear(npc, range)) {
      return null;
    }
    const spot = this.#spots.spot(npc, range);
    return spot === null || sameTile(spot, this.#a.me.position) ? null : spot;
  }
}

function* walkOn(a: AttackerApi, to: Tile): ScriptSteps {
  yield* a.me.destination !== null && sameTile(a.me.destination, to) ? a.wait() : a.send(a.clicks.walk(to));
}

// the ticks a tag gets to land before it's clicked again
const TAG_RETRY = 4;

const isClaws = (loadout: Loadout) => loadout === "claws" || loadout === "claws-only";

// with nothing up to fight, searches for leftovers out of view, or wears the plan's ready loadout and walks home. A
// plan that stays put (no chase) leaves the search to a later one.
function* standBy(
  a: AttackerApi,
  { ready, home, chase = true, offLimits }: FightPlan,
  search: LeftoverSearch,
  spots?: AttackSpots,
): ScriptSteps {
  if (chase && leftoversOutOfView(a)) {
    return yield* search.step(offLimits);
  }
  const homeClear = () => spots === undefined || spots.walkClear(a.previewLandings(a.clicks.walk(home!)));
  const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home) && homeClear();
  const clicks = [...(ready === undefined ? [] : switchTo(a, ready())), ...(walkHome ? [a.clicks.walk(home)] : [])];
  yield* clicks.length > 0 ? a.send(...clicks) : a.wait();
}

// a venator shot aims at the npc with the most hitpoints that it bounces to, the plan's other picks at the npc itself
function aimedAt(a: AttackerApi, plan: FightPlan, npc: CombatNpcView | undefined): CombatNpcView | undefined {
  const venator = (each: CombatNpcView) => (plan.loadout?.(each) ?? "bow") === "venator";
  if (npc === undefined || !venator(npc)) {
    return npc;
  }
  return venatorTarget(a, npc, (other) => !(plan.skip?.(other) ?? false) && venator(other));
}

// how the plan fights the npc, until it's done or a preferred kind is up
function fightFor(
  a: AttackerApi,
  npc: CombatNpcView,
  plan: FightPlan,
  chase: TeammateChase,
): Parameters<typeof fightOne>[2] {
  const {
    done = () => false,
    prefer,
    first = () => false,
    loadout = () => "bow",
    spec = () => false,
    call,
    kiteTo,
  } = plan;
  let nextOn = -1;
  let nextNpc: CombatNpcView | undefined;
  // the done check reads it several times a tick
  const next = () => {
    if (nextOn !== a.tick) {
      nextOn = a.tick;
      nextNpc = nextTarget(a, plan, chase);
    }
    return nextNpc;
  };
  const firstUp = () => !first(npc) && next() !== undefined && first(next()!);
  const specUp = () => plan.specFirst === true && !spec(npc) && next() !== undefined && spec(next()!);
  const teammateUp = () => next() !== undefined && teammateRank(a, next()!) < teammateRank(a, npc);
  const preferredUp = () => firstUp() || specUp() || teammateUp() || (npc.kind !== prefer && next()?.kind === prefer);
  const now = () => livingCombatNpc(a, npc.kind, npc.id) ?? npc;
  const outOfRange = () => !chase.chases(now());
  // kiting home between shots loses an npc that walks away after a teammate
  const kites = kiteTo !== undefined && !chase.onTeammate(npc);
  return {
    loadout: () => loadout(npc),
    spec: spec(npc),
    holdOverCallChange: !(plan.swingThroughCallChange?.(npc) ?? false),
    done: () => done() || preferredUp() || outOfRange(),
    ...(kites ? { kiteTo } : {}),
    ...(call === undefined ? {} : { call }),
  };
}
