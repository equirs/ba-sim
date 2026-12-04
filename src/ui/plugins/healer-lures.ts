import type { HealerControl, HealerRule, LureTarget, PlayerLure } from "../../sim/penance/healers/healer-control";

// the letters for the players a healer can be lured onto. 2 is the 2nd attacker, or the 2nd healer in a duo heal
const PLAYER_LETTERS: Readonly<Record<string, PlayerLure>> = {
  m: "main",
  "2": "second",
  h: "healer",
  c: "collector",
  d: "defender",
};
const ANY = "x";

/**
 * Parses healer lures like "c1d h": a word per healer in spawn order, whose letters alternate the players and runners it
 * targets, starting with a player. Players go by letter (m, 2, h, c, d) and runners by spawn order (1-9), and x
 * leaves a pick rolled. A healer whose word picks nothing gets no rule.
 */
export function parseHealerLures(text: string): HealerControl | undefined {
  const byId: Record<number, HealerRule> = {};
  text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((word) => word !== "")
    .forEach((word, index) => {
      const lures = [...word].map((letter, i) => (i % 2 === 0 ? playerLure(letter) : runnerLure(letter)));
      if (lures.some((lure) => lure !== null)) {
        byId[index + 1] = { lures };
      }
    });
  return Object.keys(byId).length === 0 ? undefined : { byId };
}

/** Writes the lures the way {@link parseHealerLures} reads them, with x for healers and picks left rolled. */
export function formatHealerLures(control: HealerControl | undefined): string {
  const byId = control?.byId ?? {};
  const last = Math.max(0, ...Object.keys(byId).map(Number));
  return Array.from({ length: last }, (_, i) => {
    const lures = byId[i + 1]?.lures ?? [];
    return lures.length === 0 ? ANY : lures.map(letterOf).join("");
  }).join(" ");
}

function playerLure(letter: string): LureTarget {
  return PLAYER_LETTERS[letter] ?? null;
}

function runnerLure(letter: string): LureTarget {
  const id = Number(letter);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function letterOf(lure: LureTarget): string {
  if (typeof lure === "number") {
    return String(lure);
  }
  return Object.entries(PLAYER_LETTERS).find(([, player]) => player === lure)?.[0] ?? ANY;
}
