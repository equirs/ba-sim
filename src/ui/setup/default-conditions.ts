import type { GameOptions } from "../../sim/game-options";
import { MAX_ROLE_LEVEL } from "../../sim/player/role-level";
import { DEFAULT_PRETYPED_WRONG_PINS } from "../../sim/items/bank-pin";
import { packLoadouts, unpackLoadouts } from "./loadout-ids";

/** Every setting that changes how a wave plays out. */
export type Conditions = Required<Omit<GameOptions, "fixedChoices" | "firstNpcIndex">>;

/** The conditions of a fresh page, which its fields in index.html start with. */
export const DEFAULT_CONDITIONS: Omit<Conditions, "wave" | "seed"> = {
  runnerMovements: [],
  healerControl: {},
  forcedCalls: { attacker: [], collector: [], defender: [], healer: [] },
  attackerLevel: MAX_ROLE_LEVEL,
  collectorLevel: MAX_ROLE_LEVEL,
  defenderLevel: MAX_ROLE_LEVEL,
  healerLevel: MAX_ROLE_LEVEL,
  eggConversion: "level",
  hammerEquipped: true,
  bonesKit: false,
  attackerLoadouts: {},
  attackersPotted: false,
  alwaysMaxHit: false,
  spawnRunners: true,
  spawnHealers: true,
  spawnCombatNpcs: true,
  pidOrder: "rolled",
  quickStart: true,
  pretypedWrongPins: DEFAULT_PRETYPED_WRONG_PINS,
};

/** Writes a wave's conditions as JSON: its wave and seed, and only the others that differ from the defaults. */
export function formatConditions({ wave, seed, ...rest }: GameOptions): string {
  const forcedCalls = Object.fromEntries(
    Object.entries(rest.forcedCalls ?? {}).filter(([, calls]) => calls.length > 0),
  );
  const attackerLoadouts = packLoadouts(rest.attackerLoadouts ?? {});
  const changed = Object.entries({ ...rest, forcedCalls, attackerLoadouts }).filter(
    ([name, value]) => !isDefault(name, value),
  );
  return JSON.stringify({ wave, seed, ...Object.fromEntries(changed) });
}

/** Parses exported conditions, filling in the defaults of those left out. Returns null for text that isn't conditions. */
export function parseConditions(text: string): Conditions | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { wave, seed, runnerMovements = [] } = value as Record<string, unknown>;
  const valid = Number.isInteger(wave) && Number.isSafeInteger(seed) && Array.isArray(runnerMovements);
  if (!valid) {
    return null;
  }
  const conditions = value as GameOptions;
  return { ...DEFAULT_CONDITIONS, ...conditions, attackerLoadouts: unpackLoadouts(conditions.attackerLoadouts) };
}

function isDefault(name: string, value: unknown): boolean {
  const fallback: unknown = name === "forcedCalls" ? {} : DEFAULT_CONDITIONS[name as keyof typeof DEFAULT_CONDITIONS];
  return JSON.stringify(value) === JSON.stringify(fallback);
}
