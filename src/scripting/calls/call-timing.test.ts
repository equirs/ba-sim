import { describe, expect, it } from "vitest";
import type { Command } from "../../sim/commands/commands";
import type { GameOptions } from "../../sim/game-options";
import type { Seat } from "../../sim/player/scroll-order";
import { testGame } from "../../sim/test-game";
import { tile, type Tile } from "../../sim/tile";
import type { AttackerScript, DefenderScript, HealerScript, RoleScript, Script } from "../script";
import { recordedCommands, ScriptedGame } from "../run/scripted-game";

// the ticks a seat's commands of the type applied on, over the wave's first ticks
function ticksOf(seat: Seat, script: RoleScript, type: Command["type"], options: Partial<GameOptions> = {}): number[] {
  const scripted = new ScriptedGame({ ...testGame(options).game.options }, [{ seat, script }]);
  for (let i = 0; i < 12; i++) {
    scripted.tick();
  }
  scripted.dispose();
  const commands = [...recordedCommands(scripted.recording(), seat)];
  return commands.filter(([, sent]) => sent.some((command) => command.type === type)).map(([tick]) => tick);
}

describe("the first call", () => {
  it("goes before any other click from a wave 4 defender once the call shows, which clicks a tick later", () => {
    const stockAt = (time: number): DefenderScript =>
      function* (d) {
        d.keepCalling();
        yield* d.waitUntilTime(time);
        yield* d.send(d.clicks.stock());
        yield* d.wait(20);
      };
    const [told] = ticksOf("defender", stockAt(0.6), "tell", { wave: 4 });
    expect(told).toBe(2);
    expect(ticksOf("defender", stockAt(0.6), "interact", { wave: 4 })).toEqual([told! + 1]);
    // a quick start's tick 0 has no call to make yet, and the call on tick 2 drops the stock, which goes again with it
    expect(ticksOf("defender", stockAt(0), "interact", { wave: 4 })).toEqual([1, 2]);
  });

  it("comes once a wave 1 defender holds food", () => {
    const stock: DefenderScript = function* (d) {
      d.keepCalling();
      yield* d.send(d.clicks.stock());
      yield* d.wait(20);
    };
    const [stocked] = ticksOf("defender", stock, "interact");
    const [told] = ticksOf("defender", stock, "tell");
    expect(stocked).toBe(1);
    expect(told).toBeGreaterThan(stocked! + 1);
  });

  it("comes from a collector the tick after its first click", () => {
    const walk: Script = function* (c) {
      c.keepCalling();
      yield* c.send(c.clicks.walk(c.me.position));
      yield* c.wait(20);
    };
    expect(ticksOf("collector", walk, "tell", { quickStart: false })).toEqual([2]);
  });

  it("comes from an attacker once it holds arrows, or at once when it calls first", () => {
    const arrows = (firstCall: "role" | "asap"): AttackerScript =>
      function* (a) {
        a.keepCalling({ firstCall });
        yield* a.send(a.clicks.takeArrows());
        yield* a.wait(20);
      };
    const [took] = ticksOf("main attacker", arrows("role"), "interact");
    expect(ticksOf("main attacker", arrows("role"), "tell")[0]).toBeGreaterThan(took! + 1);
    expect(ticksOf("main attacker", arrows("asap"), "tell")).toEqual([2]);
  });
});

describe("a later call", () => {
  // returns the ticks a defender calls on after the first call change, during a repair that lasts through the tick, if given
  function laterCalls(repairUntil: number | null): number[] {
    const script: DefenderScript = function* (d) {
      d.keepCalling();
      yield* d.wait(60);
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [{ seat: "defender", script }]);
    while (scripted.game.ticks < 60) {
      if (scripted.game.ticks === 48 && repairUntil !== null) {
        const trap = scripted.game.traps.east;
        scripted.playerOf("defender")!.activity = { kind: "repair", trap, finishesOn: repairUntil };
      }
      scripted.tick();
    }
    scripted.dispose();
    const commands = [...recordedCommands(scripted.recording(), "defender")];
    return commands
      .filter(([tick, sent]) => tick >= 50 && sent.some(({ type }) => type === "tell"))
      .map(([tick]) => tick);
  }

  it("goes out once, when the call changes", () => {
    expect(laterCalls(null)).toEqual([52]);
  });

  it("waits for a repair to finish", () => {
    expect(laterCalls(54)).toEqual([55]);
  });
});

describe("a drop before the call is heard", () => {
  it("stops the player on a tile until the call comes, then drops and walks on", () => {
    const to = tile(40, 33);
    const defender: DefenderScript = function* (d) {
      yield* d.stock();
      yield* d.startWalking(to);
      yield* d.wait(2);
      yield* d.drop(1);
    };
    // a healer who calls late
    const healer: HealerScript = function* (h) {
      yield* h.wait(8);
      h.keepCalling({ firstCall: "asap" });
      yield* h.wait(20);
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [
      { seat: "defender", script: defender },
      { seat: "healer", script: healer },
    ]);
    const positions: Tile[] = [{ ...scripted.playerOf("defender")!.position }];
    for (let i = 0; i < 20; i++) {
      scripted.tick();
      positions.push({ ...scripted.playerOf("defender")!.position });
    }
    scripted.dispose();
    const commands = [...recordedCommands(scripted.recording(), "defender")];
    const [dropOn, dropped] = commands.find(([, sent]) => sent.some(({ type }) => type === "drop"))!;
    expect(dropped).toEqual([expect.objectContaining({ type: "drop" }), { type: "walk", target: to }]);
    // it stood still for the ticks before the drop
    expect(new Set(positions.slice(dropOn - 3, dropOn).map(({ x, y }) => `${x},${y}`)).size).toBe(1);
  });
});
