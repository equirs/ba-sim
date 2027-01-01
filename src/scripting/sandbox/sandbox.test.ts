import { beforeAll, describe, expect, it } from "vitest";
import { Clicks } from "../api/clicks";
import { AttackerApi, AttackerClicks, AttackerView } from "../api/attacker-api";
import { CollectorApi, CollectorClicks, CollectorView } from "../api/collector-api";
import { DefenderApi, DefenderClicks } from "../api/defender-api";
import { HealerApi, HealerClicks } from "../api/healer-api";
import { GameView } from "../views/game-view";
import { PlayerView } from "../views/player-view";
import { PlayerApi } from "../api/player-api";
import { listedTutorials, scriptOf, type ScriptInfo } from "../script-info";
import { recordedCommands, recordWave, ScriptedGame, type Recording } from "../run/scripted-game";
import { ATTACKER_MEMBERS, COLLECTOR_MEMBERS, DEFENDER_MEMBERS, HEALER_MEMBERS, PLAYER_MEMBERS } from "./members";
import { loadNativeScript } from "./native-script";
import { loadSandbox, type Sandbox } from "./sandbox";
import { SCRIPTS } from "../../strategies/catalog";
import { builtInSource } from "../../strategies/sources";

// the def block wave 1 strat, which kills every runner with a multikill at 24.0
const DEF_BLOCK = `
import { defenderScript, tile } from "ba-sim";
import { chebyshev } from "ba-sim/utils/basics";

const EAST_TRAP = tile(45, 34);
const SHIR_MAINSTACK = tile(35, 43);
const TRAIL = tile(39, 39);
const WEST_OF_RUNNER_SPAWN = tile(35, 47);

export default defenderScript({
  id: "cave-block",
  name: "Def block",
  role: "defender",
  waves: [1],
  *run(d) {
    yield* d.stock();
    yield* d.startWalking(EAST_TRAP);
    yield* d.dropOnArrival(2, SHIR_MAINSTACK);
    yield* d.waitUntil(() => chebyshev(d.me.position, TRAIL) <= 1);
    yield* d.drop(1, d.badFood);
    yield* d.dropOnArrival(4, WEST_OF_RUNNER_SPAWN);
    yield* d.walkTo(WEST_OF_RUNNER_SPAWN);
    d.note("west of the runner spawn");
    yield* d.waitUntilTime(14.4);
    yield* d.walkTo(EAST_TRAP);
    d.note("on the trap");
    yield* d.waitUntilTime(24.0);
    yield* d.startWalking(tile(47, 34));
  },
});
`;

// a defender who reacts to the trap and the runners every tick, with a parameter and a note
const DEFENDER = `
import { defenderScript, tile, type Tile } from "ba-sim";

const MAINSTACK: Tile = tile(36, 40);

export default defenderScript({
  id: "sample",
  name: "Sample",
  role: "defender",
  waves: [6],
  params: { stockClick: { kind: "seconds", label: "Stock click", default: 0.6 } },
  *run(d, { stockClick }) {
    yield* d.waitUntilTime(stockClick);
    yield* d.stock();
    yield* d.walkTo(MAINSTACK);
    yield* d.drop(3);
    while (d.game.runnersLeft > 0 && d.time < 90) {
      yield* d.waitUntil(() => d.game.traps.east.needsRepair || d.game.runners.some((r) => r.dying), 50);
      if (d.game.traps.east.needsRepair) {
        yield* d.walkTo(tile(46, 26));
        yield* d.repair();
        d.note("repaired at " + d.time.toFixed(1));
      }
      if (d.me.count(d.call) > 0) {
        yield* d.walkTo(MAINSTACK);
        yield* d.send(...d.clicks.drop(1, d.call));
      } else {
        yield* d.wait(5);
      }
    }
  },
});
`;

// a collector who walks off once a runner dies or 30 ticks pass, on any wave
const COLLECTOR = `
import { collectorScript, tile } from "ba-sim";

export default collectorScript({
  id: "collector",
  name: "Collector",
  role: "collector",
  waves: [1, 6],
  *run(c) {
    yield* c.waitUntil(() => c.game.runnersKilled > 0, 30);
    yield* c.walkTo(tile(30, 30));
  },
});
`;

const OPTIONS = { wave: 6, seed: 1, hammerEquipped: true, defenderLevel: 5, runnerMovements: [] };

let sandbox: Sandbox;
beforeAll(async () => {
  sandbox = await loadSandbox();
});

function defenderOnly(body: string): string {
  return `import { defenderScript } from "ba-sim";
export default defenderScript({ id: "t", name: "T", role: "defender", waves: [1], *run(d) { ${body} } });`;
}

function play(defender: ScriptInfo, collector: ScriptInfo, wave: number, seed: number): Recording {
  const scripts = { collector: scriptOf(collector), defender: scriptOf(defender) };
  return recordWave({ ...OPTIONS, wave, seed }, { scripts });
}

describe("sandbox", () => {
  const scripts = [
    ["def block", DEF_BLOCK, 1],
    ["reactive", DEFENDER, 6],
  ] as const;
  const cases = scripts.flatMap(([name, source, wave]) =>
    [1, 2, 3, 4, 5, 6].map((seed) => [name, seed, source, wave] as const),
  );
  it.each(cases)("clicks the same as the script run natively (%s, seed %i)", (_, seed, source, wave) => {
    const native = play(loadNativeScript(source), loadNativeScript(COLLECTOR), wave, seed);
    const sandboxed = play(sandbox.script(source), sandbox.script(COLLECTOR), wave, seed);
    expect(sandboxed.ticks).toBe(native.ticks);
    for (const seat of ["defender", "collector"] as const) {
      expect([...recordedCommands(sandboxed, seat)]).toEqual([...recordedCommands(native, seat)]);
    }
    expect(sandboxed.notes).toEqual(native.notes);
    // the run got somewhere: the collector walked off
    expect(recordedCommands(native, "collector").size).toBeGreaterThan(0);
  });

  it("kills every runner with the def block, as natively", () => {
    const recording = recordWave(
      { ...OPTIONS, wave: 1 },
      { scripts: { defender: scriptOf(sandbox.script(DEF_BLOCK)) } },
    );
    expect(recording.allRunnersDead).toBe(true);
    expect(recording.notes.map((note) => note.label)).toEqual(["west of the runner spawn", "on the trap"]);
  });

  it("reads a script's info, without run", () => {
    const { run, ...info } = sandbox.script(DEFENDER);
    expect(typeof run).toBe("function");
    expect(info).toEqual({
      id: "sample",
      name: "Sample",
      role: "defender",
      waves: [6],
      params: { stockClick: { kind: "seconds", label: "Stock click", default: 0.6 } },
    });
  });

  it("reads whether a defender script uses the jogre bones kit", () => {
    const kit = defenderOnly("yield* d.wait();").replace("waves: [1],", "waves: [1], bonesKit: true,");
    expect(sandbox.script(kit)).toMatchObject({ bonesKit: true });
    expect(sandbox.script(defenderOnly("yield* d.wait();"))).not.toHaveProperty("bonesKit");
    expect(() => sandbox.script(kit.replace("bonesKit: true", 'bonesKit: "yes"'))).toThrow(/bonesKit/);
  });

  it("reads a script's healer codes, and refuses a swap without a spray or an egg", () => {
    const swap = '{ text: "2(14) 2(15) 4", firstEgg: "green-egg" }';
    const codes = defenderOnly("yield* d.wait();").replace(
      "waves: [1],",
      `waves: [1], codes: [{ text: "2 2 4", swaps: [${swap}] }],`,
    );
    expect(sandbox.script(codes)).toMatchObject({ codes: [{ text: "2 2 4", swaps: [{ firstEgg: "green-egg" }] }] });
    expect(() => sandbox.script(codes.replace('firstEgg: "green-egg"', 'firstEgg: "green"'))).toThrow(/codes/);
  });

  it("bridges every member of the script API", () => {
    const hostOnly = ["constructor", "operate", "waitFor", "notes", "dueCalls", "holdsForFirstCall", "observe"];
    hostOnly.push("withTrueIds", "trueTarget");
    const members = (type: { prototype: object }, prefix = "") =>
      Object.getOwnPropertyNames(type.prototype)
        .filter((name) => !hostOnly.includes(name))
        .map((name) => prefix + name);
    const player = [
      ...members(PlayerApi),
      ...members(GameView, "game."),
      ...members(PlayerView, "me."),
      ...members(Clicks, "clicks."),
    ];
    const attacker = [...members(AttackerApi), ...members(AttackerView, "me."), ...members(AttackerClicks, "clicks.")];
    const collector = [
      ...members(CollectorApi),
      ...members(CollectorView, "me."),
      ...members(CollectorClicks, "clicks."),
    ];
    const defender = [...members(DefenderApi), ...members(DefenderClicks, "clicks.")];
    const healer = [...members(HealerApi), ...members(HealerClicks, "clicks.")];
    expect(Object.keys(PLAYER_MEMBERS).sort()).toEqual(player.sort());
    expect(Object.keys(ATTACKER_MEMBERS).sort()).toEqual([...player, ...attacker].sort());
    expect(Object.keys(COLLECTOR_MEMBERS).sort()).toEqual([...player, ...collector].sort());
    // a defender's own drop overrides the player's
    expect(Object.keys(DEFENDER_MEMBERS).sort()).toEqual([...new Set([...player, ...defender])].sort());
    expect(Object.keys(HEALER_MEMBERS).sort()).toEqual([...player, ...healer].sort());
  });

  it("keeps scripts from the host, the network and the clock", () => {
    const probe = `d.note([typeof __host, typeof host, typeof api, typeof fetch, typeof Date, typeof process].join(" "));`;
    const { notes } = recordWave(OPTIONS, {
      scripts: { defender: scriptOf(sandbox.script(defenderOnly(probe))) },
    });
    expect(notes.map((note) => note.label)).toEqual(["undefined undefined undefined undefined undefined undefined"]);
  });

  it("rolls the same random numbers every run", () => {
    const rolls = () =>
      recordWave(OPTIONS, {
        scripts: {
          defender: scriptOf(sandbox.script(defenderOnly(`d.note(String(Math.random()));`))),
        },
      }).notes[0]!.label;
    expect(rolls()).toBe(rolls());
  });

  it("stops a script that runs too long between ticks, and plays on", () => {
    const recording = recordWave(
      { ...OPTIONS, wave: 1 },
      {
        scripts: {
          defender: scriptOf(sandbox.script(defenderOnly(`yield* d.wait(2); for (;;) {}`))),
        },
      },
    );
    expect(recording.failures.map(({ failure }) => failure.message)).toEqual(["InternalError: interrupted"]);
    expect(recording.ticks).toBeGreaterThan(2);
  });

  it.each([
    ["w5-cape-def", 5],
    ["w6-60s-def", 6],
    ["w10-reg-def", 10],
  ] as const)("plays a copy of %s, helpers and all, as the built-in script does", async (id, wave) => {
    const builtIn = SCRIPTS.find((info) => info.id === id)!;
    const copy = (await builtInSource(id)).replace(`id: "${id}"`, `id: "copy"`);
    const options = { ...OPTIONS, wave, seed: 3 };
    const played = (info: ScriptInfo) =>
      recordedCommands(recordWave(options, { scripts: { defender: scriptOf(info) } }), "defender");
    expect(played(sandbox.script(copy))).toEqual(played(builtIn));
  });

  it("marks tiles from the sandbox until the script ends", () => {
    const script = defenderOnly(`d.mark(tile(30, 30), "here", "red"); yield* d.wait(3);`).replace(
      "import { defenderScript }",
      "import { defenderScript, tile }",
    );
    const game = new ScriptedGame(OPTIONS, [{ seat: "defender", script: scriptOf(sandbox.script(script)) }]);
    game.tick();
    expect(game.marksAt(1)).toEqual([{ seat: "defender", tile: { x: 30, y: 30 }, label: "here", color: "#ffff00" }]);
    while (game.game.ticks < 5) {
      game.tick();
    }
    expect(game.marksAt(5)).toEqual([]);
    game.dispose();
  });

  it("shows a listed tutorial from the sandbox, past the script's end", () => {
    const slide = '{ title: "Opening", body: "Stock up." }';
    const show = `d.showTutorial(${slide}, { ticks: 3, points: [{ at: { kind: "player", slot: 5 } }] });`;
    const listed = defenderOnly(show).replace("waves: [1],", `waves: [1], tutorials: [${slide}],`);
    const info = sandbox.script(listed);
    expect(info).toMatchObject({ tutorials: [{ title: "Opening" }] });
    const game = new ScriptedGame(OPTIONS, [{ seat: "defender", script: scriptOf(info) }]);
    const defender = game.tutorials.find(({ seat }) => seat === "defender")!;
    const index = game.game.participants.findIndex(({ player }) => player === game.game.defender);
    expect(defender.shown).toMatchObject([{ from: 1, to: 4, points: [{ at: { kind: "player", index } }] }]);
    game.dispose();
    expect(() => sandbox.script(listed.replace(`[${slide}]`, "[{}]"))).toThrow(/tutorials/);
  });

  it("lists tutorials declared below the script", () => {
    const listed = defenderOnly("d.showTutorial(OPENING);").replace(
      "waves: [1],",
      "waves: [1], tutorials: () => [OPENING],",
    );
    const source = `${listed}\nconst OPENING = { title: "Opening", body: "Stock up." };`;
    expect(sandbox.script(source).tutorials).toEqual([{ title: "Opening", body: "Stock up." }]);
    expect(listedTutorials(loadNativeScript(source))).toEqual([{ title: "Opening", body: "Stock up." }]);
    expect(() => sandbox.script(source.replace("() => [OPENING]", "() => [{}]"))).toThrow(/tutorials/);
  });

  it("stops a script that yields something other than commands", () => {
    const recording = recordWave(OPTIONS, {
      scripts: {
        defender: scriptOf(sandbox.script(defenderOnly(`yield [{ type: "drop", slot: 99 }];`))),
      },
    });
    expect(recording.failures[0]!.failure.message).toMatch(/^a script yielded something other than commands/);
  });

  it("passes host errors to the script, which can catch them", () => {
    const recording = recordWave(OPTIONS, {
      scripts: {
        defender: scriptOf(
          sandbox.script(defenderOnly(`try { d.game.groundAt(null); } catch (e) { d.note("caught " + e.message); }`)),
        ),
      },
    });
    expect(recording.notes[0]!.label).toMatch(/^caught /);
  });

  it("keeps a script's code inside its module", () => {
    expect(() => sandbox.script(`}); globalThis.leaked = 1; ((() => {`)).toThrow();
  });

  it("refuses scripts that import other modules or don't export a script info", () => {
    expect(() => sandbox.script(`import { readFile } from "fs"; export default readFile;`)).toThrow(
      /can only import "ba-sim"/,
    );
    const internal = `import { tile } from "ba-sim/core/tile"; export default tile;`;
    expect(() => sandbox.script(internal)).toThrow(
      /can only import "ba-sim", "ba-sim\/mechanics", "ba-sim\/tiles", .* or "ba-sim\/presets"/,
    );
    expect(() => loadNativeScript(internal)).toThrow(/can only import/);
    expect(() =>
      sandbox.script(`export default { id: "x", name: "X", role: "pilot", waves: [1], params: {} };`),
    ).toThrow(/needs a role/);
  });
});
