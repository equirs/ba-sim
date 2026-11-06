import { describe, expect, it } from "vitest";
import { testGame } from "./test-game";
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
  it("show once the open interface holding them is dismissed", () => {
    const { game } = testGame({ spawnHealers: false });
    game.tick();
    game.schedule.stall(game.ticks, 5, "open-interface");
    killAllRunners(game);
    game.tick();
    expect(killMessage(game)).toBeUndefined();
    game.schedule.dismissOpenInterface(game.ticks);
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
