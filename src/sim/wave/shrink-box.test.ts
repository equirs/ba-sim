import { describe, expect, it } from "vitest";
import type { Command } from "../commands/commands";
import { hurtPlayer } from "../health/hurt-player";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";

const SHRINK_TICKS = 3;

// a main who drinks the shrink-me-quick on the tick given, with the ticks after it played by `play`
function shrinkOn(tick: number) {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(tile(18, 25), "attacker", input, { scroller: true });
  while (game.ticks < tick - 1) {
    game.tick();
  }
  const play = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
  };
  play({ type: "drink", slot: player.inventory.slots.indexOf("shrink-me-quick") });
  const playStall = () => {
    while (game.ticks < tick + SHRINK_TICKS) {
      play();
    }
  };
  const open = () => game.schedule.interfaces.open?.kind ?? null;
  return { game, player, play, playStall, open };
}

describe("the shrink-me-quick's message box", () => {
  it("opens as the stall ends and stays until a click closes it", () => {
    const { play, playStall, open } = shrinkOn(3);
    expect(open()).toBeNull();
    playStall();
    expect(open()).toBe("shrink");
    play();
    expect(open()).toBe("shrink");
    play({ type: "close-interface" });
    expect(open()).toBeNull();
  });

  it("holds the spawn check until it closes", () => {
    const { game, play, playStall } = shrinkOn(6);
    playStall();
    while (game.ticks < 18) {
      play();
    }
    expect(game.schedule.lastSpawnCheck).toBeNull();
    play({ type: "walk", target: tile(30, 25) });
    expect(game.schedule.lastSpawnCheck).toBe(19);
  });

  it("lets the player walk on while it's open", () => {
    const { player, play, playStall, open } = shrinkOn(3);
    playStall();
    play({ type: "walk", target: tile(30, 25) });
    play({ type: "drink", slot: player.inventory.slots.indexOf("shrink-me-quick") });
    for (let i = 0; i < SHRINK_TICKS; i++) {
      play();
    }
    expect(open()).toBe("shrink");
    const { position } = player;
    play();
    expect(player.position).not.toEqual(position);
  });

  it("closes at once after a call change, hit or penance death in the stall", () => {
    const call = shrinkOn(50);
    call.playStall();
    expect(call.open()).toBeNull();
    const events: ((main: ReturnType<typeof shrinkOn>) => void)[] = [
      ({ game, player }) => hurtPlayer(game, player, { amount: 0, landsOn: game.ticks + 1, style: "damage" }),
      ({ game }) => game.penanceDied(),
    ];
    for (const event of events) {
      const main = shrinkOn(3);
      event(main);
      main.playStall();
      expect(main.open()).toBeNull();
    }
  });

  it("gives way to a prayer clicked in the stall, and opens before a forcing item's second", () => {
    const prayer = shrinkOn(3);
    prayer.play({ type: "prayer", prayer: "Smite" });
    prayer.playStall();
    expect(prayer.open()).toBe("prayer");
    const forced = shrinkOn(3);
    forced.game.schedule.interfaces.read("scrawled-note");
    forced.game.schedule.interfaces.close();
    forced.playStall();
    expect(forced.open()).toBe("shrink");
    forced.play({ type: "close-interface" });
    expect(forced.open()).toBe("second");
  });
});
