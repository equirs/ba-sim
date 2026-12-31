import { describe, expect, it } from "vitest";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { Seat } from "../../sim/player/scroll-order";
import { sameTile, tile, type Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const TEAM = presetWave(preset("Yolo", 5));
// the healer stocks worms and tofu, so tofu as the second call is a good yolo
const GOOD = { calls: { h: "w t" } };
const BAD = { calls: { h: "w m" } };

/** Returns the seat's tile at the time. */
function tileAt(time: number, seat: Seat, fixed: FixedWave): Tile {
  let at: Tile | undefined;
  playFixed(TEAM, { ...fixed, until: time }, (_, scripted) => {
    at = scripted.playerOf(seat)!.position;
  });
  return at!;
}

describe("W5 Yolo healer", () => {
  it.each([
    { h: "w", name: "worms and 10 tofu", stock: { "poisoned-worms": 15, "poisoned-tofu": 10, "poisoned-meat": 0 } },
    { h: "m", name: "meat and 10 tofu", stock: { "poisoned-worms": 0, "poisoned-tofu": 10, "poisoned-meat": 15 } },
    { h: "t", name: "tofu and 10 worms", stock: { "poisoned-worms": 10, "poisoned-tofu": 15, "poisoned-meat": 0 } },
  ] as const)("stocks 15 $name when the first call is $h", ({ h, stock }) => {
    let carried = {};
    playFixed(TEAM, { calls: { h }, until: 7.2 }, (_, scripted) => {
      const { inventory } = scripted.playerOf("healer")!;
      carried = Object.fromEntries((Object.keys(stock) as (keyof typeof stock)[]).map((f) => [f, inventory.count(f)]));
    });
    expect(carried).toEqual(stock);
  });

  it("steps up to (45,41) right after the 6s's first food", () => {
    expect(tileAt(13.2, "healer", GOOD)).toEqual({ x: 45, y: 41 });
  });

  it.each([
    { name: "calls a bad yolo", fixed: BAD, called: true },
    { name: "doesn't call a good one", fixed: GOOD, called: false },
  ])("$name", ({ fixed, called }) => {
    const typed: string[] = [];
    playFixed(TEAM, { ...fixed, until: 42.0 }, (game, scripted) => {
      const healer = scripted.playerOf("healer");
      const sent = game.messages.filter(({ from, channel }) => from === healer && channel === "friends");
      typed.push(...sent.map(({ text }) => text.toLowerCase()));
    });
    expect(typed.includes("bad")).toBe(called);
  });
});

describe("W5 Yolo", () => {
  it("multikills with a last west runner the collector blocked", () => {
    const { failures, allDeadTick } = playFixed(TEAM, { runners: "es s w s w" });
    expect(failures).toEqual([]);
    expect(allDeadTick).toBeLessThan(waveTick(48.0));
  });

  it("has the defender step 2 north at 36.0 for an east runner on its way, after a bad yolo", () => {
    expect(tileAt(36.6, "defender", { ...BAD, runners: "s s s e s" })).toEqual({ x: 46, y: 37 });
  });

  it("has the defender go straight to the repair without one", () => {
    expect(tileAt(36.6, "defender", BAD)).toEqual({ x: 45, y: 33 });
  });

  it("has the defender and collector lure the 36s to the east side of the cannon after a bad yolo", () => {
    const arrived = new Set<string>();
    playFixed(TEAM, { ...BAD, until: 44.4 }, (game) => {
      for (const { role, player } of game.participants) {
        if (sameTile(player.position, tile(40, 31))) {
          arrived.add(role);
        }
      }
    });
    expect([...arrived].sort()).toEqual(["collector", "defender"]);
  });
});
