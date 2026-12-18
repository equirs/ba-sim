import type { CombatNpcView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev, sameTile } from "../../core/tile";
import { freshToTag, npcKey } from "./combat-tags";
import { attackOnce, BOW_RANGE, fightOne, switchTo, weaponOf, type FightPlan, type Loadout } from "./fighting";
import { rangeOf } from "./bows";
import { bowFor, venatorTarget } from "./venator";
import { leftoversOutOfView, searchForLeftovers } from "./leftovers";
import { AttackSpots } from "./off-limits";

// fighters and rangers on a teammate who isn't an attacker go first, most of all the defender's and healer's, who tend
// to stay east and out of the attackers' view (user)
const TEAMMATE_RANK = { defender: 0, healer: 0, collector: 1 } as const;
const UNRANKED = 2;

function teammateRank(a: PlayerApi, { target }: CombatNpcView): number {
  const role = target === null ? null : a.game.player(target).role;
  return role === null || role === "attacker" ? UNRANKED : TEAMMATE_RANK[role];
}

function nextTarget(a: PlayerApi, plan: FightPlan): CombatNpcView | undefined {
  const { prefer, chase = true } = plan;
  const specFirst = (npc: CombatNpcView) => plan.specFirst === true && (plan.spec?.(npc) ?? false);
  const score = (npc: CombatNpcView) =>
    (specFirst(npc) ? 0 : 8000) +
    teammateRank(a, npc) * 2000 +
    (npc.kind === prefer ? 0 : 1000) +
    chebyshev(a.me.position, npc.position);
  const reachable = (npc: CombatNpcView) =>
    !npc.dying && !(plan.skip?.(npc) ?? false) && (chase || chebyshev(a.me.position, npc.position) <= BOW_RANGE);
  return a.game.combatNpcs.filter(reachable).sort((p, q) => score(p) - score(q))[0];
}

/** Fights fighters and rangers with real attacks, by the plan. */
export function* fightCombatNpcs(a: PlayerApi, plan: FightPlan = {}): ScriptSteps {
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
  readonly #a: PlayerApi;
  readonly #plan: FightPlan;
  readonly #spots: AttackSpots | undefined;
  readonly #tagged = new Map<string, number>();
  // a spec that doesn't kill leaves the npc to the bow, since the next spec is for a later spawn (user)
  readonly #specced = new Set<string>();
  // the npc the last attack click went to, which the player keeps walking after until another click
  #attacking: CombatNpcView | undefined;

  constructor(a: PlayerApi, plan: FightPlan) {
    this.#a = a;
    this.#spots = plan.offLimits === undefined ? undefined : new AttackSpots(a, plan.offLimits);
    this.#plan = this.#spots === undefined ? plan : this.#offLimitsPlan(plan, this.#spots);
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
    const npc = aimedAt(a, this.#plan, nextTarget(a, this.#plan));
    const toTag = this.#fresh(npc);
    const spot = this.#spotAway(toTag ?? npc, toTag !== undefined);
    if (spot !== null) {
      this.#attacking = undefined;
      yield* walkOn(a, spot);
    } else if (toTag !== undefined) {
      yield* this.#tag(toTag);
    } else if (npc === undefined) {
      yield* standBy(a, this.#plan, this.#spots);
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

  *#tag(npc: CombatNpcView): ScriptSteps {
    this.#tagged.set(npcKey(npc), this.#a.tick);
    this.#attacking = npc;
    const kite = this.#plan.kiteTo === undefined ? {} : { kiteTo: this.#plan.kiteTo };
    yield* attackOnce(this.#a, npc, { loadout: () => bowFor(this.#a, npc), ...kite, ...this.#withSpots });
  }

  *#fight(npc: CombatNpcView): ScriptSteps {
    const fight = fightFor(this.#a, npc, this.#plan);
    this.#attacking = npc;
    const energy = this.#a.me.specEnergy;
    const spec = fight.spec === true && !this.#specced.has(npcKey(npc));
    const lureDue = () => this.#plan.lures?.due(this.#a) ?? false;
    const tagDue = () => this.#timedTag() !== undefined;
    const stop = () => fight.done!() || this.#fresh(npc) !== undefined || lureDue() || tagDue();
    yield* fightOne(this.#a, npc, { ...fight, spec, done: stop, ...this.#withSpots });
    if (this.#a.me.specEnergy < energy) {
      this.#specced.add(npcKey(npc));
    }
  }

  // the range of the next attack on the npc by the plan: a claw spec's, else its bow's, since claws only spec (user)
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

function* walkOn(a: PlayerApi, to: Tile): ScriptSteps {
  yield* a.me.destination !== null && sameTile(a.me.destination, to) ? a.wait() : a.send(a.clicks.walk(to));
}

// the ticks a tag gets to land before it's clicked again
const TAG_RETRY = 4;

const isClaws = (loadout: Loadout) => loadout === "claws" || loadout === "claws-only";

// with nothing up to fight, searches for leftovers out of view, or wears the plan's ready loadout and walks home. A
// plan that stays put (no chase) leaves the search to a later one.
function* standBy(a: PlayerApi, { ready, home, chase = true, offLimits }: FightPlan, spots?: AttackSpots): ScriptSteps {
  if (chase && leftoversOutOfView(a)) {
    return yield* searchForLeftovers(a, offLimits);
  }
  const homeClear = () => spots === undefined || spots.walkClear(a.previewLandings(a.clicks.walk(home!)));
  const walkHome = home !== undefined && a.me.idle && !sameTile(a.me.position, home) && homeClear();
  const clicks = [...(ready === undefined ? [] : switchTo(a, ready())), ...(walkHome ? [a.clicks.walk(home)] : [])];
  yield* clicks.length > 0 ? a.send(...clicks) : a.wait();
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
  const teammateUp = () => next() !== undefined && teammateRank(a, next()!) < teammateRank(a, npc);
  const preferredUp = () => specUp() || teammateUp() || (npc.kind !== prefer && next()?.kind === prefer);
  const outOfRange = () => !chase && chebyshev(a.me.position, npc.position) > BOW_RANGE;
  return {
    loadout: () => loadout(npc),
    spec: spec(npc),
    holdOverCallChange: !(plan.swingThroughCallChange?.(npc) ?? false),
    done: () => done() || preferredUp() || outOfRange(),
    ...(kiteTo === undefined ? {} : { kiteTo }),
    ...(call === undefined ? {} : { call }),
  };
}
