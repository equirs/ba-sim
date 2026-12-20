import { DEATH_TIME_COLOR, deathTime, POISON_COUNT_COLOR, type HealerInfoOptions } from "../../render/healer-info";
import { npcLabel } from "../../render/npc-label";
import type { Game } from "../../sim/game";
import type { Healer } from "../../sim/penance/healers/healer";
import { HEALTH_SCALE, healthRatio } from "../../sim/penance/hits";
import type { MenuTarget, SuffixRun } from "./menu-options";

export const HEALER = "Penance Healer";
const LABEL_COLOR = "#ffffff";

/**
 * Returns a menu line's target for the healer with the id. With menu info on, it has the healer's health, and the other
 * options add their info after the name, e.g. "Penance Healer #3 x2 61.2".
 */
export function healerTarget(game: Game, id: number, info: HealerInfoOptions | null): MenuTarget {
  const healer = game.healers.list.find((healer) => healer.id === id);
  if (info === null || healer === undefined) {
    return { name: HEALER, kind: "npc" };
  }
  const health = barHealth(healer);
  return {
    name: HEALER,
    kind: "npc",
    ...(health === undefined ? {} : { health }),
    suffix: suffix(healer, game.ticks, info),
  };
}

// the client knows no health before the first health bar, so Monster Menu HP leaves the line alone
function barHealth(healer: Healer): number | undefined {
  const hit = healer.lastHit;
  return hit === null ? undefined : healthRatio(hit.hitpoints, healer.maxHitpoints) / HEALTH_SCALE;
}

function suffix(healer: Healer, ticks: number, info: HealerInfoOptions): SuffixRun[] {
  const runs: SuffixRun[] = [];
  const label = npcLabel(healer, info.healerLabel);
  if (label !== null) {
    runs.push({ text: info.healerLabel === "index" ? `#${label}` : label, color: LABEL_COLOR });
  }
  if (info.showPoisonCounts && healer.foodsEaten > 0) {
    runs.push({ text: `x${healer.foodsEaten}`, color: POISON_COUNT_COLOR });
  }
  const time = info.showHealerDeathTimes ? deathTime(healer, ticks) : null;
  if (time !== null) {
    runs.push({ text: time, color: DEATH_TIME_COLOR });
  }
  return runs;
}
