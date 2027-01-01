import { beforeEach, describe, expect, it } from "vitest";
import type { Game } from "../sim/game";
import { testGame } from "../sim/test-game";
import type { ScrollerInterfaces } from "../sim/wave/scroller-interfaces";
import { queueMarks } from "./queue-row";

describe("the Queue row", () => {
  let game: Game;
  let interfaces: ScrollerInterfaces;

  beforeEach(() => {
    ({ game } = testGame());
    ({ interfaces } = game.schedule);
  });

  const states = () => queueMarks(game).map(({ state }) => state);

  it("shows at least two marks", () => {
    expect(states()).toEqual(["empty", "empty"]);
    interfaces.clickPrayer(false);
    expect(states()).toEqual(["open", "empty"]);
  });

  it("shows an open note with its second behind it", () => {
    interfaces.read("scrawled-note");
    expect(states()).toEqual(["open", "second"]);
  });

  it("shows a stall's prayers and events in the order they joined", () => {
    interfaces.read("scrawled-note");
    interfaces.close();
    interfaces.clickPrayer(true);
    interfaces.queueBreak("death", game.ticks);
    interfaces.clickPrayer(true);
    expect(states()).toEqual(["second", "box", "event", "box"]);
  });

  it("merges events in a row, except one still to come", () => {
    (["shot", "death", "shot"] as const).forEach((event) => interfaces.queueBreak(event, game.ticks));
    interfaces.queueBreak("hit", game.ticks + 5);
    expect(queueMarks(game)).toEqual([
      {
        state: "event",
        title: "Egg fired ×2, death",
      },
      { state: "incoming", title: "Hit at 3.0s" },
    ]);
  });
});
