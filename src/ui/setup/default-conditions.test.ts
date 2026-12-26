import { describe, expect, it } from "vitest";
import { readPage } from "../../../html-includes.js";
import type { GameOptions } from "../../sim/game-options";
import { DEFAULT_CONDITIONS, formatConditions, parseConditions } from "./default-conditions";

const DEFAULTS: GameOptions = { wave: 3, seed: 1794595682264, ...DEFAULT_CONDITIONS };

const page = readPage("index.html");

describe("formatConditions", () => {
  it("writes only the wave and seed of a wave with the defaults", () => {
    expect(formatConditions(DEFAULTS)).toBe('{"wave":3,"seed":1794595682264}');
  });

  it("adds the conditions that aren't defaults, with only the roles whose calls are forced", () => {
    const forcedCalls = { ...DEFAULT_CONDITIONS.forcedCalls, collector: ["red-egg"] as const };
    const changed = { runnerMovements: ["s", "ws"], attackersPotted: true, forcedCalls };
    expect(JSON.parse(formatConditions({ ...DEFAULTS, ...changed }))).toEqual({
      wave: 3,
      seed: 1794595682264,
      ...changed,
      forcedCalls: { collector: ["red-egg"] },
    });
  });
});

describe("parseConditions", () => {
  it("fills in the defaults of the conditions left out", () => {
    expect(parseConditions('{"wave": 3, "seed": 5}')).toEqual({ ...DEFAULTS, seed: 5 });
    expect(parseConditions('{"wave": 3, "seed": 5, "quickStart": false}')).toMatchObject({ quickStart: false });
  });

  it("rejects text that isn't conditions", () => {
    expect(parseConditions("not json")).toBeNull();
    expect(parseConditions('{"wave": 3}')).toBeNull();
    expect(parseConditions('{"wave": 3, "seed": 1.5}')).toBeNull();
    expect(parseConditions('{"wave": 3, "seed": 1, "runnerMovements": "s"}')).toBeNull();
  });
});

describe("DEFAULT_CONDITIONS", () => {
  const field = (name: string) => page.match(new RegExp(`<(?:input|select)\\b[^>]*data-setting="${name}"[^>]*>`))![0];
  const checked = (name: string) => / checked\b/.test(field(name));
  const picked = (name: string) => {
    const options = page.slice(page.indexOf(field(name))).split("</select>")[0]!;
    const [, value, label] = options.match(/<option(?: value="([^"]*)")? selected>([^<]*)/)!;
    return value ?? label;
  };

  it("match the checkboxes of a fresh page", () => {
    const { hammerEquipped, bonesKit, attackersPotted, alwaysMaxHit } = DEFAULT_CONDITIONS;
    const { spawnRunners, spawnHealers, spawnCombatNpcs, quickStart } = DEFAULT_CONDITIONS;
    const names = ["hammer", "bones-kit", "attackers-potted", "always-max-hit"];
    const spawns = ["spawn-runners", "spawn-healers", "spawn-combat", "quick-start"];
    expect(names.map(checked)).toEqual([hammerEquipped, bonesKit, attackersPotted, alwaysMaxHit]);
    expect(spawns.map(checked)).toEqual([spawnRunners, spawnHealers, spawnCombatNpcs, quickStart]);
  });

  it("match the pickers of a fresh page", () => {
    const { attackerLevel, collectorLevel, defenderLevel, healerLevel } = DEFAULT_CONDITIONS;
    const levels = [attackerLevel, collectorLevel, defenderLevel, healerLevel];
    expect(["attacker-level", "collector-level", "level", "healer-level"].map(picked)).toEqual(levels.map(String));
    expect(picked("egg-conversion")).toBe(DEFAULT_CONDITIONS.eggConversion);
    expect(picked("pid-order")).toBe(DEFAULT_CONDITIONS.pidOrder);
    expect(picked("pretyped-wrong-pins")).toBe(String(DEFAULT_CONDITIONS.pretypedWrongPins));
    expect(picked("healer-roam")).toBe("random");
  });
});
