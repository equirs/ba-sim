import { describe, expect, it } from "vitest";
import { fittingScripts } from "../script-library/team-picks";
import { SEAT_ROLES, type Seat } from "../sim/player/scroll-order";
import { SCRIPTS } from "./catalog";

const WAVES = Array.from({ length: 10 }, (_, i) => i + 1);

describe("built-in script names", () => {
  // names leave out the wave, since the pickers only list the picked wave's scripts
  it.each(WAVES)("are distinct within each seat's scripts for wave %i", (wave) => {
    for (const seat of Object.keys(SEAT_ROLES) as Seat[]) {
      const names = fittingScripts(SCRIPTS, seat, wave, "AAHCD").map((info) => info.name);
      expect(names).toEqual([...new Set(names)]);
      expect(names.filter((name) => /^W\d/.test(name))).toEqual([]);
    }
  });
});
