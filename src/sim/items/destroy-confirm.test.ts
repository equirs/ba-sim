import { describe, expect, it } from "vitest";
import { testGame } from "../test-game";

function withVial() {
  const { game, input } = testGame();
  const player = game.defender;
  player.inventory.add("vial");
  const slot = player.inventory.slots.indexOf("vial");
  return { game, input, player, slot };
}

describe("the destroy confirm", () => {
  it("destroys the vial the tick after Yes", () => {
    const { game, input, player, slot } = withVial();
    input.push({ type: "destroy", slot });
    game.tick();
    expect(player.destroyConfirm).toEqual({ kind: "vial", destroysOn: null });
    input.push({ type: "confirm-destroy", yes: true });
    game.tick();
    expect(player.inventory.count("vial")).toBe(1);
    game.tick();
    expect(player.inventory.count("vial")).toBe(0);
    expect(player.destroyConfirm).toBeNull();
  });

  it("keeps the vial on No", () => {
    const { game, input, player, slot } = withVial();
    input.push({ type: "destroy", slot });
    game.tick();
    input.push({ type: "confirm-destroy", yes: false });
    game.tick();
    game.tick();
    expect(player.inventory.count("vial")).toBe(1);
    expect(player.destroyConfirm).toBeNull();
  });

  it("closes when the player walks, and a late Yes does nothing", () => {
    const { game, input, player, slot } = withVial();
    input.push({ type: "destroy", slot });
    game.tick();
    input.push({ type: "walk", target: { x: player.position.x, y: player.position.y + 2 } });
    game.tick();
    expect(player.destroyConfirm).toBeNull();
    input.push({ type: "confirm-destroy", yes: true });
    game.tick();
    game.tick();
    expect(player.inventory.count("vial")).toBe(1);
  });

  it("stays open for a walk clicked before the destroy on the same tick", () => {
    const { game, input, player, slot } = withVial();
    input.push({ type: "walk", target: { x: player.position.x, y: player.position.y + 2 } });
    input.push({ type: "destroy", slot });
    game.tick();
    expect(player.destroyConfirm).not.toBeNull();
  });

  it("can't drop the vial", () => {
    const { game, input, player, slot } = withVial();
    input.push({ type: "drop", slot });
    game.tick();
    expect(player.inventory.count("vial")).toBe(1);
  });
});
