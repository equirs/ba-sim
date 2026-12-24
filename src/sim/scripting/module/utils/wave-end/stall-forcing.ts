import type { Command, HealerView, ItemKind, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { poisonEstimate, poisonHit, regenOn, type PoisonEstimate } from "../penance/poison";
import { combatDiesWithin, dyingRunnersDieWithin, penanceLeftToSpawn } from "./wave-end";

const RED_DAMAGE = 3;
// a shooter's gap between shots, from the egg's flight and a tick to click again
const SHOT_INTERVAL = 6;
const MOST_TICKS = 100;

/**
 * Returns the clicks that read the note and the tablet. Sent with a stall, they queue both seconds, which carry the force
 * through it, since nothing read during the stall counts.
 *
 * @example
 * ```ts
 * yield* d.stall("strength-cape", ...guaranteedInterface(d));
 * ```
 *
 * @category Forcing in a stall
 */
export function guaranteedInterface(m: PlayerApi): Command[] {
  return [...m.clicks.read("scrawled-note"), ...m.clicks.read("stone-tablet")];
}

/**
 * Tells the new call, if any, with the first click and emotes the cape with {@link guaranteedInterface}, so its second
 * interface holds the check. A carried cape goes on a tick ahead of the emote, as mains do.
 *
 * @category Forcing in a stall
 */
export function* capeWithGuaranteedInterface(m: PlayerApi, cape: Extract<ItemKind, `${string}-cape`>): ScriptSteps {
  const tell = m.toTell === null ? [] : [m.clicks.tell(m.toTell)];
  if (m.me.wears(cape)) {
    yield* m.send(...tell, ...guaranteedInterface(m), m.clicks.capeEmote());
    return;
  }
  yield* m.send(...tell, ...m.clicks.wield(cape));
  yield* m.send(...guaranteedInterface(m), m.clicks.capeEmote());
}

/**
 * What else the main counts on when guessing whether a stall outlasts the wave.
 *
 * @category Forcing in a stall
 */
export interface StallGuess {
  readonly runnersDieWithin?: (m: PlayerApi, ticks: number) => boolean;
  /**
   * The team's red eggs during the stall, from shooters at the launcher on the healer nearest it. The stall holds the
   * egg count, so each shooter fires again as its last egg lands, while any reds are loaded.
   */
  readonly reds?: { readonly launcher: Tile; readonly shooters: number };
  /** The healers the guess counts, e.g. leaving out the ones the healer player feeds, whose calls tell their end. */
  readonly counts?: (healer: HealerView) => boolean;
}

/**
 * Returns whether the main expects penance alive on the check that a stall of the ticks, clicked now, holds them to. The
 * guess uses what players see: health bars, poison, eggs in flight and dying runners, plus the reds the team will fire
 * during the stall, but no food. It's false while penance are left to spawn, since that check brings them out.
 *
 * @example
 * ```ts
 * const reds = { launcher: EAST_LAUNCHER, shooters: 3 };
 * yield* d.stall("max-cape", ...(outlastsStall(d, 8, { reds }) ? guaranteedInterface(d) : []));
 * ```
 *
 * @category Forcing in a stall
 */
export function outlastsStall(m: PlayerApi, ticks: number, guess: StallGuess = {}): boolean {
  if (penanceLeftToSpawn(m)) {
    return false;
  }
  const within = ticks + 1;
  const runnersDieWithin = guess.runnersDieWithin ?? dyingRunnersDieWithin;
  // a poison death on the check's tick still ends the wave then, but a food kill counts a tick after the death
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
