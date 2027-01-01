import { describe, expect, it } from "vitest";
import { testGame } from "../../../sim/test-game";
import { tile } from "../../../sim/tile";
import { actorAlong } from "../../motion/interpolate";
import type { ModelAnimations } from "../models/model-animations";
import { NpcMotions } from "./npc-motions";

const FIRST_SPAWN = 10;
const HIT: ModelAnimations = {
  indices: [],
  clips: { hit: { lengths: [30], frames: [new Float32Array()], seconds: 0.6, priority: 5 } },
};

// a fighter walking east for 4 ticks, which a claw hits on the second
function hitWhileWalking() {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  while (game.ticks < FIRST_SPAWN) {
    game.tick();
  }
  const fighter = game.combat.fighter.list[0]!;
  const start = game.ticks;
  fighter.trail.length = 0;
  const walkTo = (tick: number) => {
    game.ticks = start + tick;
    fighter.previousPosition = tile(20 + tick - 1, 40);
    fighter.position = tile(20 + tick, 40);
    fighter.trail.push({ tick: game.ticks, from: fighter.previousPosition, to: fighter.position });
  };
  game.meleeAttacks.push({ by: game.defender, target: fighter, tick: start + 2, spec: null });
  return { game, fighter, walkTo };
}

describe("a walking fighter's model", () => {
  it("stands still while it flinches, then catches up", () => {
    const { game, fighter, walkTo } = hitWhileWalking();
    const motions = new NpcMotions({ fighter: HIT });
    const xs = [1, 2, 3, 4].map((tick) => {
      walkTo(tick);
      return [0.5, 1].map((progress) => motions.motion(game, fighter, progress).at.x - 20.5);
    });
    expect(xs[0]).toEqual([expect.closeTo(0.5), 1]);
    expect(xs[1]).toEqual([1, 1]);
    expect(motions.motion(game, fighter, 1).at.x - 20.5).toBeGreaterThan(3);
  });

  it("is the same whichever tick it's first drawn on", () => {
    const { game, fighter, walkTo } = hitWhileWalking();
    const played = new NpcMotions({ fighter: HIT });
    [1, 2, 3].forEach((tick) => {
      walkTo(tick);
      played.motion(game, fighter, 0.5);
    });
    const jumped = new NpcMotions({ fighter: HIT });
    expect(jumped.motion(game, fighter, 0.5)).toEqual(played.motion(game, fighter, 0.5));
  });

  it("is where arrows and turns aim", () => {
    const { game, fighter, walkTo } = hitWhileWalking();
    const motions = new NpcMotions({ fighter: HIT });
    walkTo(1);
    walkTo(2);
    expect(motions.places(game)(fighter, 0.9).x).toBe(21.5);
    expect(actorAlong(fighter, 0.9).x).toBeCloseTo(22.4);
  });
});

describe("penance that nothing hits", () => {
  it("walk along their steps", () => {
    const { game } = testGame({ spawnCombatNpcs: true });
    const motions = new NpcMotions({});
    let steps = 0;
    while (game.ticks < 60) {
      game.tick();
      for (const npc of [...game.runners.list, ...game.healers.list, ...game.combat.ranger.list]) {
        steps += npc.trail.at(-1)?.tick === game.ticks ? 1 : 0;
        const { x, y } = motions.motion(game, npc, 0.5).at;
        const along = actorAlong(npc, 0.5);
        expect([x, y]).toEqual([expect.closeTo(along.x), expect.closeTo(along.y)]);
      }
    }
    expect(steps).toBeGreaterThan(50);
  });
});
