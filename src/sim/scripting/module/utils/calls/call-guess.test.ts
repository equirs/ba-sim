import { describe, expect, it } from "vitest";
import type { HitsplatView, AttackerApi } from "../../core/api";
import { guessOrder, readCallFromGuesses } from "./call-guess";

// the main clicks at 30.0 (tick 50) and the 2a at 30.6 (tick 51), so their guesses count from ticks 51 and 52
const GUESSES = [
  { by: 1, clickedAt: 30.0 },
  { by: 2, clickedAt: 30.6 },
] as const;

function splat(by: 1 | 2, attackedOn: number, damage: number): HitsplatView {
  return { by, attackedOn, landedOn: attackedOn + 1, damage };
}

function playerSeeing(splats: HitsplatView[][], recoils: Record<number, number[]> = {}): AttackerApi {
  const shown = [...splats];
  return {
    game: {
      get combatNpcs() {
        return [{ hitsplats: shown.shift() ?? [] }];
      },
      player: (slot: number) => ({
        hitsplats: (recoils[slot] ?? []).map((landedOn) => ({ damage: 2, landedOn, poison: false })),
      }),
    },
  } as unknown as AttackerApi;
}

describe("call guesses", () => {
  it("guesses in priority order without the old call", () => {
    expect(guessOrder("aggressive")).toEqual(["accurate", "defensive", "controlled"]);
  });

  it("takes the main's guess once it hits", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(1, 51, 12)]]), "controlled", GUESSES);
    expect(call()).toBe("accurate");
  });

  it("waits while only the main's guess has missed", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(1, 51, 0)]]), "controlled", GUESSES);
    expect(call()).toBeNull();
  });

  it("takes the style neither guessed once both miss", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(1, 51, 0), splat(2, 52, 0)]]), "controlled", GUESSES);
    expect(call()).toBe("defensive");
  });

  it("rules out a guess by its attacker's recoil, before the hit lands", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(1, 51, 0)]], { 2: [53] }), "controlled", GUESSES);
    expect(call()).toBe("defensive");
  });

  it("ignores the recoil of an attack started before the guess", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(1, 51, 0)]], { 2: [52] }), "controlled", GUESSES);
    expect(call()).toBeNull();
  });

  it("ignores hits from attacks started before the guess", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(1, 50, 0), splat(2, 50, 0)]]), "controlled", GUESSES);
    expect(call()).toBeNull();
  });

  it("keeps the call after the splats leave with their npc", () => {
    const call = readCallFromGuesses(playerSeeing([[splat(2, 52, 9)], []]), "accurate", GUESSES);
    expect([call(), call()]).toEqual(["defensive", "defensive"]);
  });
});
