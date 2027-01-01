import { BufferGeometry, Float32BufferAttribute, Mesh } from "three";
import { describe, expect, it } from "vitest";
import { InputQueue } from "../../../sim/controller";
import { testGame } from "../../../sim/test-game";
import { tile } from "../../../sim/tile";
import { LazyModels } from "../models/lazy-models";
import { toClips } from "../models/model-animations";
import { AttackGraphics, launchOf } from "./attack-graphics";

const TICK = 10;

// the number of graphics shown on an attacker at a time in ticks, once their files load
async function setUp() {
  const { game } = testGame({ spawnCombatNpcs: true });
  const player = game.addPlayer(tile(24, 40), "attacker", new InputQueue());
  // as long as the ranger's arrow landing
  const clips = toClips({ play: { lengths: [25], frames: [[0, 0, 0]] } });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0], 3));
  const models = new LazyModels(() => Promise.resolve({ geometry, animations: { indices: [0], clips } }));
  const graphics = new AttackGraphics(models);
  await Promise.resolve();
  const shown = (ticks: number) => {
    graphics.update(game, new Map([[player, new Mesh(geometry)]]), ticks);
    return graphics.group.children.filter((child) => child instanceof Mesh && child.visible).length;
  };
  return { game, player, shown };
}

describe("attack graphics", () => {
  it("flash an arrow's launch on its shooter as the attack starts", async () => {
    const { game, player, shown } = await setUp();
    game.shots.push({
      by: player,
      from: player.position,
      target: game.defender,
      distance: 1,
      tick: TICK,
      kind: "arrow",
      arrow: "field-arrow",
    });
    expect([TICK, TICK + 0.8, TICK + 0.9].map(shown)).toEqual([1, 1, 0]);
  });

  it("show a ranger's arrow on the player from when it lands", async () => {
    const { game, player, shown } = await setUp();
    while (game.ticks < TICK) {
      game.tick();
    }
    const ranger = game.combat.ranger.list[0]!;
    const shot = { by: ranger, from: ranger.position, target: player, distance: 1, tick: TICK } as const;
    game.shots.push({ ...shot, kind: "arrow", arrow: "ranger-arrow" });
    // 41 cycles and then 10 of flight
    expect([TICK, TICK + 1.69, TICK + 1.71, TICK + 2.5, TICK + 2.6].map(shown)).toEqual([0, 0, 1, 1, 0]);
  });

  it("show the claw spec 10 cycles in, and nothing for a normal swipe", async () => {
    const { game, player, shown } = await setUp();
    game.meleeAttacks.push({ by: player, target: player, tick: TICK, spec: "dragon-claws" });
    game.meleeAttacks.push({ by: player, target: player, tick: TICK + 2, spec: null });
    expect([TICK + 0.3, TICK + 0.4, TICK + 2.1].map(shown)).toEqual([0, 1, 0]);
  });

  it("use the dark bow's own launch for a pair of arrows", () => {
    const { defender } = testGame().game;
    const shot = { by: defender, from: tile(0, 0), target: defender, distance: 1, tick: 0 } as const;
    const file = (arrows: number) => launchOf({ ...shot, kind: "dark-bow", arrow: "blunt-arrow", arrows })?.file;
    expect([file(2), file(1)]).toEqual(["launch-double-blunt-arrow", "launch-blunt-arrow"]);
  });
});
