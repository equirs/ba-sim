import type { Command, HealerView, ItemKind, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { poisonEstimate, poisonHit, regenOn, type PoisonEstimate } from "../penance/poison";
import { combatDiesWithin, dyingRunnersDieWithin, penanceLeftToSpawn } from "./wave-end";
import { RED_DAMAGE } from "../../mechanics";

/** How many ticks apart a shooter's shots are: the egg's flight, plus a tick to click again. */
export const SHOT_INTERVAL = 6;
const MOST_TICKS = 100;

/**
 * Returns the clicks that read the note and the tablet. When sent with a stall, both of their second interfaces queue
 * up and carry the force through it. Reading them during the stall does nothing.
 *
 * @example
 * ```ts
 * yield* d.stall("strength-cape", ...guaranteedInterface(d));
 * ```
 *
 * @category Stalling
 */
export function guaranteedInterface(m: PlayerApi): Command[] {
  return [...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet")];
}

/**
 * Emotes the cape with {@link guaranteedInterface}, so the second interface holds the check. A cape in the inventory
 * goes on a tick before the emote, as mains do, along with the horn call for a new call.
 *
 * @category Stalling
 */
export function* capeWithGuaranteedInterface(m: PlayerApi, cape: Extract<ItemKind, `${string}-cape`>): ScriptSteps {
  if (m.me.wears(cape)) {
    yield* m.send(...guaranteedInterface(m), m.clicks.emote("skill-cape"));
    return;
  }
  const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
  yield* m.send(...tell, ...m.clicks.wield(cape));
  yield* m.send(...guaranteedInterface(m), m.clicks.emote("skill-cape"));
}

/**
 * What else to consider when guessing whether a stall outlasts the wave.
 *
 * @category Stalling
 */
export interface StallGuess {
  readonly runnersDieWithin?: (m: PlayerApi, ticks: number) => boolean;
  /**
   * The launcher and the number of teammates shooting reds from it during the stall, at the healer nearest to it. The
   * stall holds the egg count, so if any reds are loaded, each shooter fires again as their last egg lands.
   */
  readonly reds?: { readonly launcher: Tile; readonly shooters: number };
  /**
   * Returns whether to count the healer, e.g. to leave out ones the healer player is feeding, since they call when
   * those die.
   */
  readonly counts?: (healer: HealerView) => boolean;
}

/**
 * Returns whether the main expects penance to still be alive on the check that a stall of this many ticks, clicked now,
 * would delay. The guess uses what players can see: health bars, poison, eggs in flight and dying runners. It adds the
 * reds the team will fire during the stall, but no food. Returns false while penance are left to spawn, since that
 * check brings them out.
 *
 * @example
 * ```ts
 * const reds = { launcher: EAST_LAUNCHER, shooters: 3 };
 * yield* d.stall("max-cape", ...(outlastsStall(d, 8, { reds }) ? guaranteedInterface(d) : []));
 * ```
 *
 * @category Stalling
 */
export function outlastsStall(m: PlayerApi, ticks: number, guess: StallGuess = {}): boolean {
  if (penanceLeftToSpawn(m)) {
    return false;
  }
  const within = ticks + 1;
  const runnersDieWithin = guess.runnersDieWithin ?? dyingRunnersDieWithin;
  // a poison death on the check's tick still ends the wave then, but a kill by food counts a tick after the death
  const healerLives = lastHealerDeath(m, ticks, guess) > m.game.tick + within;
  return healerLives || !runnersDieWithin(m, within - 1) || !combatDiesWithin(m, within);
}

interface Played {
  readonly view: HealerView;
  readonly estimate: PoisonEstimate;
  readonly launcherDistance: number;
}

function lastHealerDeath(m: PlayerApi, ticks: number, { reds, counts = () => true }: StallGuess): number {
  const start = m.game.tick + 1;
  const healers: Played[] = m.game.healers
    .filter((healer) => !healer.dying && counts(healer))
    .map((view) => ({
      view,
      estimate: poisonEstimate(view),
      launcherDistance: reds === undefined ? 0 : chebyshev(view.position, reds.launcher),
    }));
  const living = () => healers.filter(({ estimate }) => estimate.hitpoints > 0);
  const volleyDamage = reds === undefined || m.game.eggsLoaded("red") === 0 ? 0 : reds.shooters * RED_DAMAGE;
  for (let tick = start; tick < start + MOST_TICKS; tick++) {
    for (const { view, estimate } of living()) {
      poisonHit(estimate, tick);
      // regeneration comes as negative damage
      estimate.hitpoints -= eggsLanding(view, tick) + regenOn(view, tick);
    }
    const volley = tick < start + ticks && (tick - start) % SHOT_INTERVAL === 0;
    const nearest = living().sort((a, b) => a.launcherDistance - b.launcherDistance)[0];
    if (volley && nearest !== undefined) {
      nearest.estimate.hitpoints -= volleyDamage;
    }
    if (living().length === 0) {
      return tick;
    }
  }
  return start + MOST_TICKS;
}

function eggsLanding({ eggHits }: HealerView, tick: number): number {
  return eggHits.filter(({ landsOn }) => landsOn === tick).reduce((sum, { damage }) => sum + damage, 0);
}
