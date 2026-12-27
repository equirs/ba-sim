import { describe, expect, it } from "vitest";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { StallKnowledge, stallEndCall } from "./stall-knowledge";
import { TeamPlans } from "../run/team-plans";

// the scroller stalls from tick 48 to 53, over the call change on 51
function stalled(viewerAt = tile(45, 34), plans: TeamPlans | null = null) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  const scroller = game.addPlayer(tile(20, 40), "attacker", new InputQueue(), { scroller: true });
  const viewer = game.addPlayer(viewerAt, "defender", new InputQueue());
  while (game.ticks < 48) {
    game.tick();
  }
  game.scrollerStall = "herblore-cape";
  game.schedule.stall(48, 5);
  const knowledge = new StallKnowledge(game, viewer, plans);
  knowledge.observe();
  return { game, scroller, knowledge };
}

describe("stall knowledge", () => {
  it("doesn't know the end of a stall it didn't see start", () => {
    const { knowledge } = stalled();
    expect(knowledge.endsOn).toBeNull();
    expect(knowledge.nextCallChange).toBe(51);
  });

  it("knows the end of a stall it saw start", () => {
    const { knowledge } = stalled(tile(22, 40));
    expect(knowledge.endsOn).toBe(53);
    expect(knowledge.nextCallChange).toBe(53);
  });

  it("knows the end of a stall the team expects", () => {
    const plans = new TeamPlans();
    plans.expectStall(48);
    expect(stalled(tile(45, 34), plans).knowledge.endsOn).toBe(53);
  });

  it("learns the end from the scroller's call, which holds the call change", () => {
    const { game, scroller, knowledge } = stalled();
    game.messages.push({ tick: 48, text: "31.8", to: null, from: scroller, channel: "friends" });
    expect(knowledge.endsOn).toBe(53);
    expect(knowledge.nextCallChange).toBe(53);
  });

  it("calls a stall's end only when it holds a call change", () => {
    const { game } = testGame({ spawnHealers: false, spawnRunners: false });
    const scroller = game.addPlayer(tile(20, 40), "attacker", new InputQueue(), { scroller: true });
    while (game.ticks < 40) {
      game.tick();
    }
    expect(stallEndCall(game, scroller, "mind-shield")).toBeNull();
    expect(stallEndCall(game, scroller, "achievement-cape")).toBe("43.8");
  });
});
