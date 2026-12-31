import { describe, expect, it } from "vitest";
import { HENKE_MAINSTACK, NORTH_OF_TRAP, SHIR_MAINSTACK } from "../../ba-sim/tiles";
import { presetWave } from "../../scripting/preset";
import { playFixed, type FixedWave } from "../../scripting/run/play-fixed";
import type { SweepResult } from "../../scripting/run/sweep";
import type { Game } from "../../sim/game";
import { sameTile, tile, type Tile } from "../../sim/tile";
import { waveTick } from "../../sim/wave/schedule";
import { preset } from "../catalog";

const TEAM = presetWave(preset("54s", 5));
const FAKE_MULTI = "fake multi, then the egg launcher";
const BLOCKED = "blocked the second runner's west crash";
const labels = (result: SweepResult) => result.notes.map((note) => note.label);

describe("W5 54s attackers", () => {
  it("spec the 36s fighter from 1 south of its spawn, and the 2a leaves right after its 36s ranger spec", () => {
    let main: Tile | undefined;
    let second: Tile | undefined;
    playFixed(TEAM, { until: 37.8 }, (game, scripted) => {
      main = game.ticks === waveTick(36.0) ? scripted.playerOf("main attacker")!.position : main;
      second = scripted.playerOf("2nd attacker")!.position;
    });
    expect(main).toEqual({ x: 24, y: 46 });
    // on the way east, since the 2a stays at (16,45) while it fights
    expect(second!.x).toBeGreaterThan(19);
  });
});

describe("W5 54s fake multi", () => {
  it("starts at 36.0 when a runner died by 30.0, and gets the defender to the egg launcher sooner", () => {
    let at43: Tile | undefined;
    const result = playFixed(TEAM, {}, (game) => {
      at43 = game.ticks === waveTick(43.2) ? game.defender.position : at43;
    });
    expect(labels(result)).toContain(FAKE_MULTI);
    expect(at43).toEqual({ x: 40, y: 33 });
    expect(result.allDeadTick).toBe(waveTick(49.8));
  });

  it("works with runners still on their way to the food at 36.0", () => {
    const result = playFixed(TEAM, { runners: "s w w w s" });
    expect(labels(result)).toContain(FAKE_MULTI);
    expect(result.allDeadTick).toBe(waveTick(49.8));
  });

  // the runners die at 69.0 and 72.6 with a fake multi
  it.each([
    { name: "the fourth runner moved east", runners: "s s s e s", end: 45.0 },
    { name: "the third runner is still bound for the mainstack", runners: "sw e sse", end: 51.0 },
  ])("is skipped when $name", ({ runners, end }) => {
    const result = playFixed(TEAM, { runners });
    expect(labels(result)).not.toContain(FAKE_MULTI);
    expect(result.allDeadTick).toBe(waveTick(end));
  });

  // 121.2 with a fake multi
  it("is skipped on a west start when the last runner went west", () => {
    const west = presetWave(preset("54s", 5), { params: { defender: { westStart: true } } });
    const result = playFixed(west, { runners: "s s s s w" });
    expect(labels(result)).not.toContain(FAKE_MULTI);
    expect(result.allDeadTick).toBe(waveTick(51.0));
  });
});

describe("W5 54s defender", () => {
  // 65.4 with a multikill at 48.0
  it("holds the multikill until 54.0 for a last runner that spawns late and goes west", () => {
    const result = playFixed(TEAM, { runners: "sw ws s s w" });
    expect(labels(result)).toContain("multikilled at 54.0 for a runner that came late");
    expect(result.allDeadTick).toBe(waveTick(57.0));
    // no "51p" while the multikill waits, so no max cape moves the check to 57.0
    expect(result.waveEndTick).toBe(waveTick(60.0));
  });

  it("drops a Henke mainstack for a first runner that goes west and south", () => {
    let henke = 0;
    let shir = 0;
    playFixed(TEAM, { runners: "ws", until: 18.0 }, (game) => {
      henke = game.ground.at(HENKE_MAINSTACK).length;
      shir = game.ground.at(SHIR_MAINSTACK).length;
    });
    expect(henke).toBeGreaterThan(0);
    expect(shir).toBe(0);
  });

  // it stops on (38,36) without the block, which rules out a fake multi
  it("blocks a second runner's west crash so it stops short of the cannon and joins the fake multi", () => {
    let at30: Tile | undefined;
    const result = playFixed(TEAM, { runners: "ss sw" }, (game) => {
      at30 = game.ticks === waveTick(30.0) ? game.runners.byId(2)?.position : at30;
    });
    expect(labels(result)).toContain(BLOCKED);
    expect(labels(result)).toContain(FAKE_MULTI);
    expect(at30).toEqual({ x: 39, y: 36 });
    expect(result.waveEndTick).toBe(waveTick(51.0));
  });

  it.each(["ss", "se"])("walks on to the trap food when the second runner's crash roll is %s", (second) => {
    let at28: Tile | undefined;
    const result = playFixed(TEAM, { runners: `ss ${second}`, until: 28.8 }, (game) => {
      at28 = game.defender.position;
    });
    expect(labels(result)).not.toContain(BLOCKED);
    expect(at28).toEqual(NORTH_OF_TRAP);
  });

  // the west start leaves 4 foods on the trap, 2 short for the 3 runners left after an east fourth runner
  it("drops the missing trap food as it steps off for the multikill", () => {
    const west = presetWave(preset("54s", 5), { params: { defender: { westStart: true } } });
    expect(playFixed(west, { runners: "s s w e" }).allDeadTick).toBe(waveTick(45.0));
  });
});

describe("W5 54s healer", () => {
  /** Returns the ticks the 24s's foods landed on, with the wave's result. */
  function feedTwentyFour(team: typeof TEAM, fixed: FixedWave, change: (game: Game) => void = () => {}) {
    const landed: number[] = [];
    const result = playFixed(team, fixed, (game) => {
      change(game);
      const eaten = game.healers.list.find(({ id }) => id === 4)?.foodsEaten ?? 0;
      if (eaten > landed.length) {
        landed.push(game.ticks);
      }
    });
    return { landed, result };
  }

  // the healer never misses the 30.0 food by itself, so this moves the 24s out of reach just before it lands
  const missThirtyFood = (tiles: number) => (game: Game) => {
    if (game.ticks === waveTick(29.4)) {
      const healer = game.healers.list.find(({ id }) => id === 4)!;
      healer.position = tile(healer.position.x - tiles, healer.position.y);
    }
  };

  it("feeds the 24s at 30.0 when it chases a defender who stopped to block", () => {
    const { landed } = feedTwentyFour(TEAM, { runners: "ss sw", until: 36.0 });
    expect(landed[2]).toBe(waveTick(30.0));
  });

  it.each(["scroller-first", "scroller-last"] as const)("lands a missed 30.0 food at 30.6, %s", (pidOrder) => {
    const team = { ...TEAM, pidOrder };
    const { landed, result } = feedTwentyFour(team, { until: 36.0 }, missThirtyFood(3));
    expect(labels(result)).toContain("landed the 24s's last first call food at 30.6");
    expect(landed).toHaveLength(3);
    expect(landed[2]).toBe(waveTick(30.6));
  });

  it("gives the 24s a second call food after missing the 30.0 and 30.6 foods, which still makes 51.0", () => {
    const { landed, result } = feedTwentyFour(TEAM, {}, missThirtyFood(5));
    expect(labels(result)).toContain("missed the 30.0 food, so the 24s took a second call food");
    expect(landed[2]).toBe(waveTick(36.0));
    expect(result.waveEndTick).toBe(waveTick(51.0));
  });

  it("saves the last food for the 18s when a red is on its way to the 24s", () => {
    const fixed = { runners: "e", healers: { 3: "d (34,-8) 2 h 4 h 5 h (20,99)" } };
    expect(playFixed(TEAM, fixed).waveEndTick).toBe(waveTick(51.0));
  });

  it("gives the 36s its last food when the 24s will die right at 51.0", () => {
    const fixed = { runners: "w", healers: { 3: "d (72,97) 33.6(48,16)" } };
    expect(playFixed(TEAM, fixed).waveEndTick).toBe(waveTick(51.0));
  });

  it("types the end after a 51p that misses 51.0, which the main holds the check to", () => {
    const typed: string[] = [];
    const fixed = { runners: "s s w", healers: { 4: "d 3 (98,10)" } };
    const result = playFixed(TEAM, fixed, (game, scripted) => {
      const seats = [scripted.playerOf("healer"), scripted.playerOf("defender")];
      const sent = game.messages.filter(
        ({ tick, from }) => tick === game.ticks && seats.some((player) => player === from),
      );
      typed.push(...sent.map(({ text }) => text));
    });
    expect(typed).toContain("51p");
    expect(typed).toContain("54");
    expect(result.waveEndTick).toBe(waveTick(54.0));
  });

  // stepping off the tile lets the runners through, and the wave ends at 90.0
  it("stays on the defender's trap food tile until the defender steps off", () => {
    let phased = false;
    let defenderLeftOn: number | null = null;
    let healerLeftOn: number | null = null;
    const result = playFixed(TEAM, { runners: "s s s e w" }, (game, scripted) => {
      const healer = scripted.playerOf("healer")!;
      const { defender } = game;
      if (game.ticks < waveTick(46.2)) {
        return;
      }
      if (game.ticks === waveTick(46.2)) {
        // the healer never ends up there by itself
        healer.position = NORTH_OF_TRAP;
      }
      phased ||= sameTile(defender.position, NORTH_OF_TRAP) && defender.phased;
      defenderLeftOn ??= sameTile(defender.position, NORTH_OF_TRAP) ? null : game.ticks;
      healerLeftOn ??= sameTile(healer.position, NORTH_OF_TRAP) ? null : game.ticks;
    });
    expect(phased).toBe(false);
    expect(defenderLeftOn).toBe(waveTick(48.6));
    expect(healerLeftOn).toBe(waveTick(49.2));
    expect(result.waveEndTick).toBe(waveTick(54.0));
  });

  it.each(["t m", "m w", "w t"])("uses a code's food on the live call on %s", (h) => {
    expect(playFixed(TEAM, { calls: { h } }).healersDeadTick).toBeLessThanOrEqual(waveTick(51.0));
  });
});
