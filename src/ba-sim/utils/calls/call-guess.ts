import type { AttackerApi, AttackStyle, Slot } from "../../core/api";
import { TICK, waveTick } from "../../core/time";

/** The styles in the order attackers guess them. */
export const GUESS_ORDER: readonly AttackStyle[] = ["accurate", "aggressive", "defensive", "controlled"];
const RECOIL = 2;

/**
 * An attacker's guess at a changed call, which it attacks in from its click on.
 *
 * @category Guessing calls
 */
export interface CallGuess {
  readonly by: Slot;
  /** The wave time of the click, e.g. 30.0. */
  readonly clickedAt: number;
}

/**
 * Returns the styles a call can change to, in the order attackers guess them.
 *
 * @category Guessing calls
 */
export function guessOrder(previous: AttackStyle): AttackStyle[] {
  return GUESS_ORDER.filter((style) => style !== previous);
}

/**
 * Returns a reader of the changed call, which finds it from the splats of the guesses without reading the call. The
 * nth guess takes the nth style of {@link guessOrder}. A splat above 0 shows a right guess, and a 0 or the attacker's
 * recoil a wrong one, so with every guess wrong the style none took is left. Read it every tick, since splats leave with their npc.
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

// how long attackers wait for the collector to tell a changed call before guessing it
const UNTOLD_TICKS = 2;

/**
 * Returns a reader of the style to attack in: the one heard, or after a call change the collector doesn't tell, e.g.
 * while they shoot, a guess. The main guesses the first style of {@link guessOrder} and the 2nd attacker the second,
 * until the splats show the call. Start it once a style is heard.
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
