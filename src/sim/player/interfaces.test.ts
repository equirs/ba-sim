import { describe, expect, it } from "vitest";
import { chatModalOf } from "../../gui/chat/chat-modal";
import { PRAYER_TEXT } from "../../gui/interfaces/scroller-interface-texts";
import type { Command } from "../commands/commands";
import { InputQueue } from "../controller";
import { hurtPlayer } from "../health/hurt-player";
import { testGame } from "../test-game";
import { tile } from "../tile";

const PRAYER: Command = { type: "prayer", prayer: "Smite" };
const FIRST_CALL_CHANGE = 51;

// a 2nd attacker with an idle main
function teammate() {
  const { game } = testGame({ spawnHealers: false, spawnRunners: false });
  game.addPlayer(tile(18, 25), "attacker", new InputQueue(), { scroller: true });
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 25), "attacker", input);
  player.equipment.wear("infernal-max-cape");
  const play = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
  };
  const text = () => {
    const modal = chatModalOf(game, player);
    return modal?.kind === "dialog" ? modal.box.text : null;
  };
  return { game, player, play, text };
}

describe("a teammate's interfaces", () => {
  it("shows a prayer's message box until a click closes it, without holding spawn checks", () => {
    const { game, play, text } = teammate();
    play(PRAYER);
    while (game.ticks < 12) {
      play();
    }
    expect(text()).toBe(PRAYER_TEXT);
    expect(game.schedule.lastSpawnCheck).toBe(10);
    play({ type: "walk", target: tile(24, 28) });
    expect(text()).toBeNull();
  });

  it("opens a prayer clicked during a stall once the stall ends", () => {
    const { player, play, text } = teammate();
    play({ type: "emote", emote: "skill-cape" }, PRAYER);
    while (player.activity !== null) {
      expect(text()).toBeNull();
      play();
    }
    expect(text()).toBe(PRAYER_TEXT);
  });

  it("closes the box for a penance death, a splat on the player, a ranger's shot or a call change", () => {
    const events: ((box: ReturnType<typeof teammate>) => void)[] = [
      ({ game }) => game.penanceDied(),
      ({ game, player, play }) => {
        hurtPlayer(game, player, { amount: 0, landsOn: game.ticks + 1, style: "damage" });
        play();
      },
      ({ game, player, play }) => {
        const firedOn = game.ticks;
        hurtPlayer(game, player, { amount: 0, landsOn: firedOn + 3, style: "damage", rangedFiredOn: firedOn });
        play();
      },
      ({ game, play }) => {
        while (game.ticks < FIRST_CALL_CHANGE) {
          play();
        }
      },
    ];
    for (const event of events) {
      const box = teammate();
      box.play(PRAYER);
      expect(box.text()).toBe(PRAYER_TEXT);
      event(box);
      box.play();
      expect(box.text()).toBeNull();
    }
  });

  it("swaps between the pet rock's menu and a prayer's box", () => {
    const { game, player, play, text } = teammate();
    player.inventory.put(1, "pet-rock");
    play({ type: "pet-rock", slot: 1 });
    expect(chatModalOf(game, player)?.kind).toBe("rock-options");
    play(PRAYER);
    expect(text()).toBe(PRAYER_TEXT);
  });
});
