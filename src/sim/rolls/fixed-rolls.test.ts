import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Game } from "../game";
import type { GameOptions } from "../game-options";
import { FOODS } from "../items/items";
import { testGame } from "../test-game";
import { tile } from "../tile";
import type { FixedChoices, NpcChoice } from "./fixed-choices";
import { checkChoicesUsed } from "./unused-choices";

const IN_SIGHT = tile(38, 43);

// a game with a main and a collector in sight of the healer spawn along with the defender
function fixedGame(healer: readonly NpcChoice[] = [], options: Partial<GameOptions> = {}): Game {
  const { game } = testGame({ fixedChoices: { healers: { 1: healer } }, ...options });
  game.addPlayer(IN_SIGHT, "attacker", new InputQueue(), { scroller: true, name: "Main", seat: "main attacker" });
  game.addPlayer(IN_SIGHT, "collector", new InputQueue(), { name: "Collector", seat: "collector" });
  game.defender.position = IN_SIGHT;
  return game;
}

function tickUntil(game: Game, done: () => boolean): void {
  for (let i = 0; i < 60 && !done(); i++) {
    game.tick();
  }
  expect(done()).toBe(true);
}

function targetOf(game: Game) {
  tickUntil(game, () => game.healers.list[0]?.target != null);
  return game.healers.list[0]!.target;
}

describe("a healer's fixed choices", () => {
  it("default to the last player in scroll order", () => {
    const game = fixedGame();
    expect(targetOf(game)).toEqual({ kind: "player", player: game.defender });
  });

  it("target the chosen player", () => {
    const game = fixedGame([{ kind: "player", player: "main" }]);
    expect(targetOf(game)).toEqual({ kind: "player", player: game.participants[0]!.player });
  });

  it("fail when the chosen player is out of sight", () => {
    const game = fixedGame([{ kind: "player", player: "main" }]);
    game.participants[0]!.player.position = tile(16, 16);
    expect(() => targetOf(game)).toThrow("healer 1 can't target the main: it only sees Collector, Defender");
  });

  it("fail when it targets someone before a roam", () => {
    const game = fixedGame([{ kind: "roam", to: tile(30, 30) }]);
    expect(() => targetOf(game)).toThrow("healer 1 can't roam to 30,30: it targets a player first");
  });

  it("fail when it picks a runner instead of a second player", () => {
    const main: NpcChoice = { kind: "player", player: "main" };
    const game = fixedGame([main, main]);
    expect(() => tickUntil(game, () => false)).toThrow("healer 1 can't target the main: it targets a runner first");
  });

  it("fail for a healer the wave doesn't have", () => {
    expect(() => testGame({ fixedChoices: { healers: { 3: [] } } })).toThrow("wave 1 has no healer 3");
  });
});

describe("a fixed roam", () => {
  const sprayDefender: NpcChoice = { kind: "player", player: "defender" };
  const sprayed = (game: Game) => () => game.healers.list[0]?.lastSprayed === "player";

  it("starts once the healer is idle", () => {
    const game = fixedGame([sprayDefender, { kind: "roam", to: tile(30, 30) }], { spawnRunners: false });
    tickUntil(game, sprayed(game));
    game.tick();
    expect(game.healers.list[0]!.destination).toEqual(tile(30, 30));
  });

  it("waits for its tick", () => {
    const roam: NpcChoice = { kind: "roam", to: tile(30, 30), on: 40 };
    const game = fixedGame([sprayDefender, roam], { spawnRunners: false });
    tickUntil(game, () => game.ticks === 39);
    expect(game.healers.list[0]!.destination).not.toEqual(tile(30, 30));
    game.tick();
    expect(game.healers.list[0]!.destination).toEqual(tile(30, 30));
  });

  it("fails if the healer wasn't idle on its tick", () => {
    const game = fixedGame([sprayDefender, { kind: "roam", to: tile(30, 30), on: 1 }], { spawnRunners: false });
    expect(() => tickUntil(game, () => game.ticks === 40)).toThrow("it wasn't idle then");
  });
});

describe("a fighter's fixed choices", () => {
  const main: NpcChoice = { kind: "player", player: "main" };
  const roam: NpcChoice = { kind: "roam", to: tile(40, 40) };

  function fighterGame(fighter: readonly NpcChoice[]) {
    const options = { fixedChoices: { fighters: { 1: fighter } }, spawnCombatNpcs: true };
    const game = fixedGame([], options);
    const spawned = () => game.combat.fighter.list[0];
    return { game, spawned };
  }

  it("roam until its first target", () => {
    const { game, spawned } = fighterGame([roam, main]);
    tickUntil(game, () => spawned()?.destination.x === 40);
    expect(spawned()!.target).toBeNull();
    game.participants[0]!.player.position = spawned()!.position;
    tickUntil(game, () => spawned()!.target !== null);
    expect(spawned()!.target).toBe(game.participants[0]!.player);
  });

  it("can't roam after a target, or target runners", () => {
    expect(() => fighterGame([main, roam])).toThrow("fighter 1 only roams before its first target");
    expect(() => fighterGame([main, { kind: "runner", runner: 1 }])).toThrow("fighter 1 can't target runners");
  });
});

describe("unused choices", () => {
  it("only fail once they can't happen anymore", () => {
    const game = fixedGame([{ kind: "player", player: "main" }], { runnerMovements: ["w"] });
    expect(() => checkChoicesUsed(game)).not.toThrow();
    game.waveEndTick = game.ticks;
    expect(() => checkChoicesUsed(game)).toThrow('runner 1 moving "w"; healer 1 to target the main');
  });

  it("fail for calls after the wave's last one", () => {
    const game = fixedGame([], { forcedCalls: { defender: ["tofu", "worms"] } });
    game.waveEndTick = game.ticks;
    expect(() => checkChoicesUsed(game)).toThrow("the defender call worms");
  });
});

describe("fixed defaults", () => {
  it("rotate through every call", () => {
    const { rolls } = fixedGame();
    const calls = [rolls.call("healer", FOODS)];
    while (calls.length < 6) {
      calls.push(
        rolls.call(
          "healer",
          FOODS.filter((food) => food !== calls.at(-1)),
        ),
      );
    }
    expect(calls).toEqual([...FOODS, ...FOODS]);
  });

  it("alternate splashes that hurt with ones that don't", () => {
    const { rolls } = fixedGame();
    expect([rolls.splash(), rolls.splash(), rolls.splash()]).toEqual([true, false, true]);
  });

  it("sidestep to the first open tile", () => {
    const game = fixedGame();
    tickUntil(game, () => game.healers.list.length > 0);
    const healer = game.healers.list[0]!;
    // the players stand to the north
    healer.position = tile(IN_SIGHT.x, IN_SIGHT.y - 1);
    const south = tile(IN_SIGHT.x, IN_SIGHT.y - 2);
    expect(game.rolls.healerSide([IN_SIGHT, south], healer)).toEqual(south);
  });
});

describe("fixed hits", () => {
  const rolls = { attackRoll: 19999, maxHit: 40 };
  const defenceRoll = 9999;

  // rolls hits on the wave's first fighter
  function hits(fixedChoices: FixedChoices) {
    const { game } = testGame({ fixedChoices, spawnCombatNpcs: true });
    tickUntil(game, () => game.combat.fighter.list.length > 0);
    const npc = game.combat.fighter.list[0]!;
    return {
      game,
      hit: () => game.rolls.playerHit(rolls, defenceRoll, npc),
      spec: () => game.rolls.clawSpec(rolls, defenceRoll, npc),
    };
  }

  it("average to the game's odds", () => {
    // 3 in 4 swings land
    const average = hits({});
    expect(average.hit()).toBe(15);
    expect(average.spec()).toEqual([28, 14, 8, 6]);
  });

  it("can all hit the max or miss", () => {
    expect(hits({ playerHits: "max" }).hit()).toBe(40);
    const miss = hits({ playerHits: "miss" });
    expect(miss.hit()).toBe(0);
    expect(miss.spec()).toEqual([0, 0, 0, 0]);
  });

  it("miss the chosen npc once for each time it's listed", () => {
    const fighter = { kind: "fighter", id: 1 } as const;
    const { hit, spec } = hits({ misses: [fighter, { kind: "ranger", id: 1 }, fighter] });
    expect([hit(), spec(), hit()]).toEqual([0, [0, 0, 0, 0], 15]);
  });

  it("fail when a listed miss never happens", () => {
    const { game } = hits({ misses: [{ kind: "fighter", id: 1 }] });
    game.combat.fighter.kill(game.combat.fighter.list[0]!, game.ticks);
    expect(() => checkChoicesUsed(game)).toThrow("choices never used: a miss on fighter 1");
  });
});
