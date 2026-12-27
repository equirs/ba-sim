import type { AttackerApi, AttackStyle, Slot } from "../../core/api";
import { TICK, waveTick } from "../../core/time";

/** The styles in the order attackers guess them. */
export const GUESS_ORDER: readonly AttackStyle[] = ["accurate", "aggressive", "defensive", "controlled"];
const RECOIL = 2;

/**
 * An attacker's guess at a changed call.
 * The click timing depends on whether or not the attacker is the scroller.
 *
 * @category Guessing calls
 */
export interface CallGuess {
  readonly by: Slot;
  /** The wave time of the click, e.g. 30.0. */
  readonly clickedAt: number;
}

/**
 * Returns the styles a call can change to, in the order attackers customarily guess them.
 *
 * @category Guessing calls
 */
export function guessOrder(previous: AttackStyle): AttackStyle[] {
  return GUESS_ORDER.filter((style) => style !== previous);
}

/**
 * Returns a reader of the changed call, which finds it from the splats of the guesses without reading the call. The nth
 * guess takes the nth style of {@link guessOrder}. A splat above 0 indicates a correct guess, whereas a 0 or a recoil
 * splat means the guess was wrong; eventually the correct guess is known by process of elimination. Read it every tick,
 * since splats disappear with their npc.
 *
 * @category Guessing calls
 */
export function readCallFromGuesses(
  a: AttackerApi,
  previous: AttackStyle,
  guesses: readonly CallGuess[],
): () => AttackStyle | null {
  const styles = guessOrder(previous);
  let known: AttackStyle | null = null;
  return () => {
    if (known !== null) {
      return known;
    }
    const splats = a.game.combatNpcs.flatMap(({ hitsplats }) => hitsplats);
    let left = styles;
    guesses.forEach(({ by, clickedAt }, i) => {
      // the click applies a tick later
      const from = waveTick(clickedAt) + 1;
      const results = splats.filter((splat) => splat.by === by && splat.attackedOn >= from);
      // a wrong attack recoils 2 on the attacker a tick after it starts, before its 0 lands. A penance hit of 2 reads
      // the same, as it would in game
      const recoiled = a.game
        .player(by)
        .hitsplats.some(({ landedOn, damage, poison }) => landedOn > from && damage === RECOIL && !poison);
      if (results.some(({ damage }) => damage > 0)) {
        left = [styles[i]!];
      } else if (recoiled || results.length > 0) {
        left = left.filter((style) => style !== styles[i]);
      }
    });
    known = left.length === 1 ? left[0]! : null;
    return known;
  };
}

// how long attackers wait for the collector to call before guessing
const UNTOLD_TICKS = 2;

/**
 * Returns a reader of the style to attack in: the one heard, or a guess after a call change where the collector cannot
 * call. The main guesses the first style of {@link guessOrder} and the 2nd attacker the second, until the splats reveal
 * the correct style. Start it once a style is heard.
 *
 * @example
 * ```ts
 * const call = guessedCall(a, "accurate");
 * a.note(`attacking in ${call()}`);
 * ```
 *
 * @category Guessing calls
 */
export function guessedCall(a: AttackerApi, first: AttackStyle): () => AttackStyle {
  let previous = first;
  let untoldSince: number | null = null;
  let guess: { mine: AttackStyle; read: () => AttackStyle | null } | null = null;
  return () => {
    const heard = a.heard;
    if (heard !== null) {
      previous = heard;
      untoldSince = null;
      guess = null;
      return heard;
    }
    untoldSince ??= a.game.tick;
    if (a.game.tick - untoldSince < UNTOLD_TICKS) {
      return previous;
    }
    if (guess === null) {
      const [main, second] = a.game.players("attacker");
      const guesses = [main, second].flatMap((attacker, i) =>
        attacker === undefined ? [] : [{ by: attacker.slot, clickedAt: a.time + i * TICK }],
      );
      const nth = second !== undefined && second.slot === a.me.slot ? 1 : 0;
      guess = { mine: guessOrder(previous)[nth]!, read: readCallFromGuesses(a, previous, guesses) };
    }
    return guess.read() ?? guess.mine;
  };
}
