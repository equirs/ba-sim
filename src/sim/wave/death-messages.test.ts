import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";
import { waveStamp } from "./schedule";

const killAllRunners = (game: ReturnType<typeof testGame>["game"]) => {
  game.runners.spawnIfRoom(game);
  const runner = game.runners.list[0]!;
  for (let i = 0; i < game.runners.counts.total; i++) {
    game.runners.kill(game, runner);
  }
};
const killMessage = (game: ReturnType<typeof testGame>["game"]) =>
  game.messages.find(({ text }) => text.includes("have been killed"));

describe("penance death messages", () => {
  it("break the open interface, and wait behind a queued one until the scroller closes it", () => {
    const { game } = testGame({ spawnHealers: false });
    game.addPlayer(tile(24, 46), "attacker", new InputQueue(), { scroller: true });
    game.tick();
    game.schedule.readForcingItem("scrawled-note");
    game.schedule.readForcingItem("stone-tablet");
    killAllRunners(game);
    game.tick();
    // the death closes the tablet and the note's second, and leaves the tablet's
    expect(game.schedule.interfaces.up).toBe(1);
    expect(killMessage(game)).toBeUndefined();
    game.schedule.closeInterface();
    game.tick();
    expect(killMessage(game)).toMatchObject({ tick: game.ticks });
  });

  it("show on the tick a locator orb closes the last queued interface", () => {
    const { game } = testGame({ spawnHealers: false });
    game.addPlayer(tile(24, 46), "attacker", new InputQueue(), { scroller: true });
    game.tick();
    game.schedule.readForcingItem("scrawled-note");
    game.schedule.readForcingItem("stone-tablet");
    game.schedule.closeInterface();
    killAllRunners(game);
    game.tick();
    // Feel closes the note's second, then the orb closes the tablet's as the queue opens it
    game.schedule.closeInterface();
    game.schedule.interfaces.queueBreak("hit", game.ticks);
    game.tick();
    expect(killMessage(game)).toMatchObject({ tick: game.ticks });
  });

  it("show on the tick of the death with no stall", () => {
    const { game } = testGame({ spawnHealers: false });
    game.tick();
    killAllRunners(game);
    expect(killMessage(game)).toMatchObject({ tick: game.ticks });
  });

  it("wait for a stall to end and show that time, while the real time stays available", () => {
    const { game } = testGame({ spawnHealers: false });
    game.tick();
    game.schedule.stall(game.ticks, 3);
    const died = game.ticks;
    killAllRunners(game);
    game.tick();
    game.tick();
    expect(killMessage(game)).toBeUndefined();
    game.tick();
    const shownOn = died + 3;
    expect(killMessage(game)).toMatchObject({ tick: shownOn });
    expect(killMessage(game)!.text).toContain(waveStamp(shownOn));
    expect(game.runners.allDeadTick).toBe(died);
  });
});
