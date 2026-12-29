import { describe, expect, it } from "vitest";
import { pushStall } from "../../scripting/api/test-stalls";
import { InputQueue } from "../controller";
import { previewMovement } from "../player/prediction";
import { testGame } from "../test-game";
import { tile } from "../tile";
import type { StallName } from "./stalls";

const START = tile(18, 25);
const FAR_EAST = tile(40, 25);

// a player who runs east from the tick before the stall, which starts on the tick given
function runner(
  startsOn: number,
  { stall = "shrink", scroller = true }: { stall?: StallName; scroller?: boolean } = {},
) {
  const { game } = testGame();
  const input = new InputQueue();
  const player = game.addPlayer(START, "attacker", input, { scroller });
  while (game.ticks < startsOn - 2) {
    game.tick();
  }
  input.push({ type: "walk", target: FAR_EAST });
  game.tick();
  pushStall(input, player, stall);
  // returns the tiles moved on each tick from the stall's first
  const steps = (ticks: number) =>
    Array.from({ length: ticks }, () => {
      game.tick();
      return player.stepsThisTick.length;
    });
  return { game, input, player, steps };
}

describe("walking through a stall", () => {
  it.each<StallName>(["shrink", "nuffs-study", "mind-shield"])("never pauses for the %s with nothing due", (stall) => {
    expect(runner(5, { stall }).steps(5)).toEqual([2, 2, 2, 2, 2]);
  });

  it("walks on through a spawn check", () => {
    expect(runner(9).steps(5)).toEqual([2, 2, 2, 2, 2]);
  });

  it("pauses from the tick before a call change until the stall's last tick", () => {
    expect(runner(50).steps(5)).toEqual([0, 0, 0, 2, 2]);
    expect(runner(49).steps(5)).toEqual([2, 0, 0, 2, 2]);
    expect(runner(47).steps(5)).toEqual([2, 2, 2, 2, 2]);
    expect(runner(51, { stall: "mind-shield" }).steps(3)).toEqual([0, 2, 2]);
    expect(runner(51, { stall: "nuffs-study" }).steps(4)).toEqual([0, 0, 2, 2]);
  });

  it("pauses for a hit", () => {
    const { game, player, steps } = runner(3);
    player.health.queue({ amount: 0, landsOn: game.ticks + 2, style: "damage" });
    expect(steps(5)).toEqual([2, 0, 0, 2, 2]);
  });

  it("pauses from the tick a ranger fires, before the arrow lands", () => {
    const { game, player, steps } = runner(3);
    expect(steps(1)).toEqual([2]);
    player.health.queue({ amount: 0, landsOn: game.ticks + 3, style: "damage", rangedFiredOn: game.ticks + 1 });
    expect(steps(4)).toEqual([0, 0, 2, 2]);
  });

  it("pauses for a healer's poison", () => {
    const { game, player, steps } = runner(3);
    expect(steps(1)).toEqual([2]);
    player.health.poison.poison(10, game.ticks + 1);
    expect(steps(4)).toEqual([0, 0, 2, 2]);
  });

  it("only pauses the scroller for a call change", () => {
    expect(runner(49, { scroller: false }).steps(5)).toEqual([2, 2, 2, 2, 2]);
  });

  it("drops a walk clicked during the stall", () => {
    const { game, input, player, steps } = runner(3);
    steps(3);
    input.push({ type: "walk", target: START });
    game.tick();
    expect(player.position).toEqual(tile(28, 25));
    expect(player.destination).toEqual(FAR_EAST);
  });

  it("previews the pauses ahead", () => {
    const { game, input, player, steps } = runner(49);
    steps(1);
    const { landings } = previewMovement(game, player, input.peek());
    const walked = landings.map(() => {
      game.tick();
      return player.position;
    });
    expect(landings).toEqual(walked);
    expect(landings.slice(0, 3)).toEqual([tile(22, 25), tile(22, 25), tile(24, 25)]);
  });
});
