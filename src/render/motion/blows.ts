import type { Game } from "../../sim/game";
import { flightCycles } from "./egg-flights";
import { projectilesOf } from "./projectiles";

const CYCLES_PER_TICK = 30;

/** An attack or egg aimed at an actor: the tick it starts, and the ticks from then until it lands. */
export interface Blow {
  readonly tick: number;
  readonly delay: number;
}

interface TickBlows {
  readonly tick: number;
  readonly byTarget: ReadonlyMap<object, readonly Blow[]>;
}

const NONE: readonly Blow[] = [];
// the blows of the tick last drawn, which every actor reads each frame
const latest = new WeakMap<Game, TickBlows>();

/** Returns the wave's blows on an actor, oldest first. */
export function blowsOn(game: Game, actor: object): readonly Blow[] {
  let blows = latest.get(game);
  if (blows?.tick !== game.ticks) {
    blows = { tick: game.ticks, byTarget: blowsByTarget(game) };
    latest.set(game, blows);
  }
  return blows.byTarget.get(actor) ?? NONE;
}

function blowsByTarget({ shots, meleeAttacks, cannon }: Game): Map<object, Blow[]> {
  const byTarget = new Map<object, Blow[]>();
  const add = (target: object, tick: number, landsAt = tick * CYCLES_PER_TICK) => {
    const blows = byTarget.get(target) ?? [];
    blows.push({ tick, delay: landsAt / CYCLES_PER_TICK - tick });
    byTarget.set(target, blows);
  };
  shots.forEach((shot) => projectilesOf(shot).forEach(({ target, endCycle }) => add(target, shot.tick, endCycle)));
  meleeAttacks.forEach(({ target, tick }) => add(target, tick));
  cannon.shots.forEach((shot) => add(shot.target, shot.firedOn, flightCycles(shot).end));
  byTarget.forEach((blows) => blows.sort((a, b) => a.tick - b.tick));
  return byTarget;
}
