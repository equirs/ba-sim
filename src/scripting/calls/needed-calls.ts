import type { Role } from "../../sim/game";
import type * as BaSim from "../../ba-sim/core/api";
import { waveTick } from "../../ba-sim/core/time";
import { leftoversOutlive, WORTH_EGGS_TICKS } from "../../ba-sim/utils/cannon/leftover-penance";
import { deathAfter } from "../../ba-sim/utils/penance/reserves";

// a call and the partner's click on it land this late, too late for penance that die by then
const CALL_LANDS_TICKS = 3;
// from this change on, the attackers have usually killed their penance, and strats need no more eggs
const LATE_CALLS_FROM = 60.0;

/** What a player knows of the healers besides the ones in view. Ends are in seconds. */
export interface HealerNews {
  readonly plannedEnd: number | null;
  /** The last end the healer typed. */
  readonly calledEnd: number | null;
  /** The deaths the player saw, or all of them after the "All of the Penance Healers have been killed!" message. */
  readonly deathsSeen: number;
}

/**
 * Returns whether the partner still needs the current call, as far as the caller knows: some of the partner's penance
 * live on long enough. From 60.0 on, a collector goes by the fighters and rangers in view, since attackers can guess the
 * style. Eggs are only for leftovers then, so their call waits for the strat's end, if it has one.
 */
export function partnerNeedsCall(p: BaSim.PlayerApi, role: Role, changedOn: number, news: HealerNews | null): boolean {
  if (changedOn === 0) {
    return true;
  }
  const late = changedOn >= waveTick(LATE_CALLS_FROM);
  switch (role) {
    case "collector":
      return late ? combatInView(p) : combatLives(p);
    case "healer":
      return p.game.runnersLeft > 0;
    case "defender":
      return healersLive(p, news);
    case "attacker":
      return late && news !== null && news.plannedEnd !== null
        ? leftoversNeedEggs(p, news.plannedEnd, news.calledEnd)
        : healersLive(p, news) || p.game.runnersLeft > 0;
  }
}

function combatLives({ game }: BaSim.PlayerApi): boolean {
  // the count drops a dying one only on the tick it counts dead
  const dying = game.combatNpcs.filter((npc) => npc.dying && (npc.deadOn === null || npc.deadOn > game.tick));
  return game.combatNpcsLeft > dying.length;
}

function combatInView({ game }: BaSim.PlayerApi): boolean {
  return game.combatNpcsToSpawn > 0 || game.combatNpcs.some(({ dying }) => !dying);
}

function healersLive({ game }: BaSim.PlayerApi, news: HealerNews | null): boolean {
  const lives = (healer: BaSim.HealerView) =>
    !healer.dying && deathAfter(healer, 0, game.tick) > game.tick + CALL_LANDS_TICKS;
  const living = game.healers.filter(({ dying }) => !dying);
  const outOfView = game.healersOut - (news?.deathsSeen ?? game.healersKilled) > living.length;
  return game.healersToSpawn > 0 || outOfView || living.some(lives);
}

function leftoversNeedEggs(p: BaSim.PlayerApi, plannedEnd: number, calledEnd: number | null): boolean {
  const calledLate = calledEnd !== null && waveTick(calledEnd) > p.game.tick + WORTH_EGGS_TICKS;
  return p.game.tick >= waveTick(plannedEnd) && (calledLate || leftoversOutlive(p, WORTH_EGGS_TICKS));
}
