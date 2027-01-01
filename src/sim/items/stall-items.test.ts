import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import type { Command } from "../commands/commands";
import { PLAYED_EMOTES } from "../commands/emotes";
import { SKILLCAPES, type ItemKind } from "./items";
import { STALL_TICKS } from "../../ba-sim/mechanics";
import { Clicks } from "../../scripting/api/clicks";
import { stallClicks } from "../../scripting/api/stall-clicks";
import { CAPE_STALLS, NOTHING_TO_SCAN } from "./stall-items";
import { shownNuffsInterface, TURN_OVER } from "./nuffs-certificate";
import { PREACH_LINES } from "./book-of-egg";
import { showsInChatbox } from "../wave/chat";
import { showsWithCape } from "../player/appearance";
import { testGame } from "../test-game";
import { tile } from "../tile";

function main() {
  const { game } = testGame();
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 46), "attacker", input, { scroller: true });
  const slot = (kind: ItemKind) => player.inventory.slots.indexOf(kind);
  // returns the length of the stall the clicks start
  const stallFrom = (...commands: Command[]) => {
    commands.forEach((command) => input.push(command));
    game.tick();
    return game.schedule.stallEndsOn - game.ticks;
  };
  return { game, input, player, slot, stallFrom };
}

describe("stall items", () => {
  it("go in the scroller's inventory with the scroll, but not the 2nd attacker's", () => {
    const { game, player } = main();
    const kit: ItemKind[] = ["shrink-me-quick", "nuffs-certificate", "book-of-egg", "herblore-cape", "ba-scroll"];
    expect(player.inventory.slots).toEqual(expect.arrayContaining(kit));
    const second = game.addPlayer(tile(25, 46), "attacker", new InputQueue());
    expect(second.inventory.slots.filter((kind) => kind !== null && kit.includes(kind))).toEqual([]);
  });

  it("stall for the shrink's 3 ticks, the certificate's 2 and the book's 6, keeping each item", () => {
    const drink = main();
    expect(drink.stallFrom({ type: "drink", slot: drink.slot("shrink-me-quick") })).toBe(3);
    const study = main();
    expect(study.stallFrom({ type: "study", slot: study.slot("nuffs-certificate") })).toBe(2);
    const preach = main();
    expect(preach.stallFrom({ type: "preach", slot: preach.slot("book-of-egg") })).toBe(6);
    expect(drink.player.inventory.count("shrink-me-quick")).toBe(1);
    expect(drink.player.appearance.animation).toEqual({ kind: "shrink", tick: drink.game.ticks });
  });

  it("close the open interface as any emote starts", () => {
    for (const emote of PLAYED_EMOTES) {
      const { game, stallFrom, slot } = main();
      stallFrom({ type: "wield", slot: slot("herblore-cape") });
      game.schedule.readForcingItem("scrawled-note");
      stallFrom({ type: "emote", emote });
      expect(game.schedule.interfaces.open?.kind, emote).not.toBe("first");
    }
  });

  it("stall for the Uri emote's 12 ticks", () => {
    expect(main().stallFrom({ type: "emote", emote: "uri-transform" })).toBe(12);
  });

  it("scans with the commorb v2 for 2 ticks, then says there's nothing to scan for", () => {
    const { game, player, slot, stallFrom } = main();
    player.inventory.add("commorb-v2");
    expect(stallFrom({ type: "scan", slot: slot("commorb-v2") })).toBe(2);
    const start = game.ticks;
    expect(player.appearance.animation).toEqual({ kind: "scan", tick: start });
    game.tick();
    expect(game.messages.some(({ text }) => text === NOTHING_TO_SCAN)).toBe(false);
    game.tick();
    expect(game.messages.at(-1)).toMatchObject({ text: NOTHING_TO_SCAN, to: player, tick: start + 2 });
  });

  it("preaches the book's lines every 2 ticks, which only the preacher's chatbox shows", () => {
    const { game, player, slot, stallFrom } = main();
    const teammate = game.addPlayer(tile(25, 46), "attacker", new InputQueue());
    stallFrom({ type: "preach", slot: slot("book-of-egg") });
    const start = game.ticks;
    expect(player.appearance.animation).toEqual({ kind: "preach", tick: start });
    for (let i = 0; i < 6; i++) {
      game.tick();
    }
    const lines = game.messages.filter(({ from }) => from === player);
    expect(lines.map(({ tick, text }) => [tick - start, text])).toEqual(PREACH_LINES.map((text, i) => [i * 2, text]));
    expect(lines.every((line) => showsInChatbox(line, player))).toBe(true);
    expect(lines.some((line) => showsInChatbox(line, teammate))).toBe(false);
  });

  it("plays the worn cape's emote, with a cape worn on the same tick first", () => {
    const { player, slot, stallFrom } = main();
    expect(stallFrom({ type: "wield", slot: slot("herblore-cape") }, { type: "emote", emote: "skill-cape" })).toBe(14);
    expect(player.equipment.get("cape")?.kind).toBe("herblore-cape");
    expect(player.inventory.count("infernal-max-cape")).toBe(1);
    expect(player.appearance.animation?.kind).toBe("skillcape");
  });

  it("keeps the emote's cape, so wearing another cape after it doesn't show that cape's emote", () => {
    const { game, player, slot, stallFrom } = main();
    stallFrom({ type: "wield", slot: slot("herblore-cape") }, { type: "emote", emote: "skill-cape" });
    expect(player.appearance.animation).toEqual({ kind: "skillcape", tick: game.ticks, cape: "herblore-cape" });
    while (player.activity !== null) {
      game.tick();
    }
    stallFrom({ type: "wield", slot: slot("cooking-cape") });
    expect(showsWithCape(player.appearance.animation!, player.equipment.get("cape")?.kind)).toBe(false);
  });

  it("refuses the Skill Cape emote in combat, clearing the destination, until a penance death", () => {
    const { game, input, player, slot, stallFrom } = main();
    input.push({ type: "wield", slot: slot("herblore-cape") });
    player.health.queue({ amount: 0, landsOn: game.ticks + 1, style: "damage", combat: true });
    input.push({ type: "walk", target: tile(30, 40) });
    game.tick();
    expect(stallFrom({ type: "emote", emote: "skill-cape" })).toBeLessThan(0);
    expect(game.messages.at(-1)).toMatchObject({ text: "You can't perform that emote now.", to: player });
    expect(player.destination).toBeNull();
    game.penanceDied();
    expect(stallFrom({ type: "emote", emote: "skill-cape" })).toBe(14);
  });

  it("refuses the Skill Cape emote until 16 ticks after a combat hit", () => {
    const { game, input, player, slot, stallFrom } = main();
    input.push({ type: "wield", slot: slot("herblore-cape") });
    player.health.queue({ amount: 0, landsOn: game.ticks + 1, style: "damage", combat: true });
    game.tick();
    const hitOn = game.ticks;
    while (game.ticks < hitOn + 14) {
      game.tick();
    }
    expect(stallFrom({ type: "emote", emote: "skill-cape" })).toBeLessThan(0);
    expect(stallFrom({ type: "emote", emote: "skill-cape" })).toBe(14);
  });

  it("refuses the Skill Cape emote without a cape worn, still clearing the destination", () => {
    const { game, input, player } = main();
    input.push({ type: "remove", slot: "cape" });
    game.tick();
    input.push({ type: "walk", target: tile(30, 40) });
    game.tick();
    expect(player.destination).toEqual(tile(30, 40));
    input.push({ type: "emote", emote: "skill-cape" });
    game.tick();
    expect(game.schedule.isStalled(game.ticks)).toBe(false);
    expect(player.destination).toBeNull();
    expect(game.messages.filter(({ to }) => to === player).map(({ text }) => text)).toEqual([
      "You need to be wearing a skillcape in order to perform that emote.",
    ]);
  });

  it("plays the achievement cape's emote only with 2 walkable tiles south", () => {
    const { game } = testGame();
    const input = new InputQueue();
    // the arena's south wall is 2 tiles south of (28, 15)
    const player = game.addPlayer(tile(28, 15), "attacker", input, { scroller: true });
    input.push({ type: "wield", slot: player.inventory.slots.indexOf("achievement-cape") });
    input.push({ type: "emote", emote: "skill-cape" });
    game.tick();
    expect(game.schedule.isStalled(game.ticks)).toBe(false);
    expect(game.messages.at(-1)).toMatchObject({ text: "You need a clear area to perform this emote.", to: player });
    input.push({ type: "walk", target: tile(28, 16) });
    game.tick();
    // a tick still, since a cape emote started while moving stalls a tick longer
    game.tick();
    input.push({ type: "emote", emote: "skill-cape" });
    game.tick();
    expect(game.schedule.stallEndsOn - game.ticks).toBe(32);
    expect(player.appearance.animation?.kind).toBe("skillcape");
    expect(player.appearance.facing).toEqual(tile(28, 15));
  });

  it("shows Nuff's certificate on Read, which any click but chat closes, without holding the wave", () => {
    const { game, input, player, slot } = main();
    input.push({ type: "read", slot: slot("nuffs-certificate") });
    game.tick();
    expect(shownNuffsInterface(player, game.ticks)).toBe("certificate");
    expect(game.schedule.interfaces.holding).toBe(false);
    input.push({ type: "chat", channel: "public", text: "hi" });
    game.tick();
    expect(shownNuffsInterface(player, game.ticks)).toBe("certificate");
    input.push({ type: "close-interface" });
    game.tick();
    expect(player.nuffsInterface).toBeNull();
  });

  it("turns the certificate over on Study, showing its back a tick later until a free click", () => {
    const { game, input, player, slot, stallFrom } = main();
    expect(stallFrom({ type: "study", slot: slot("nuffs-certificate") })).toBe(2);
    expect(game.messages.filter(({ to }) => to === player).map(({ text }) => text)).toEqual([TURN_OVER]);
    expect(shownNuffsInterface(player, game.ticks)).toBeNull();
    // clicks on the stall's 2 ticks are dropped
    for (let i = 0; i < 2; i++) {
      input.push({ type: "close-interface" });
      game.tick();
      expect(shownNuffsInterface(player, game.ticks)).toBe("back");
    }
    input.push({ type: "close-interface" });
    game.tick();
    expect(player.nuffsInterface).toBeNull();
  });

  it("answers a read of the scroll with a message", () => {
    const { game, input, player, slot } = main();
    input.push({ type: "read", slot: slot("ba-scroll") });
    game.tick();
    expect(game.messages.filter(({ to }) => to === player).map(({ text }) => text)).toEqual(["We're in a simulation."]);
  });

  it("list the skillcapes longest stall first", () => {
    const ticks = SKILLCAPES.map((cape) => STALL_TICKS[CAPE_STALLS[cape]!]);
    expect(ticks).toEqual([...ticks].sort((a, b) => b - a));
  });

  it("go through the carried item for a script's stall, the Uri emote without one, and not at all for others", () => {
    const { player, slot } = main();
    const clicks = new Clicks(player);
    expect(stallClicks(player, clicks, "herblore-cape")).toEqual([
      [
        { type: "wield", slot: slot("herblore-cape") },
        { type: "emote", emote: "skill-cape" },
      ],
    ]);
    expect(stallClicks(player, clicks, "shrink")).toEqual([[{ type: "drink", slot: slot("shrink-me-quick") }]]);
    expect(stallClicks(player, clicks, "crafting-cape")).toBeNull();
    expect(stallClicks(player, clicks, "uri-emote")).toEqual([[{ type: "emote", emote: "uri-transform" }]]);
    expect(stallClicks(player, clicks, "mind-shield")).toEqual([[{ type: "wield", slot: slot("mind-shield") }]]);
    player.inventory.takeFrom(slot("mind-shield"));
    expect(stallClicks(player, clicks, "mind-shield")).toBeNull();
  });

  it("play the max cape's emote with any max cape, wearing a carried one first", () => {
    const { player, slot } = main();
    const clicks = new Clicks(player);
    player.equipment.wear("fire-max-cape");
    expect(stallClicks(player, clicks, "max-cape")).toEqual([[{ type: "emote", emote: "skill-cape" }]]);
    player.equipment.wear("herblore-cape");
    player.inventory.put(player.inventory.slots.indexOf(null), "dizanas-max-cape");
    expect(stallClicks(player, clicks, "max-cape")).toEqual([
      [
        { type: "wield", slot: slot("dizanas-max-cape") },
        { type: "emote", emote: "skill-cape" },
      ],
    ]);
  });

  it("click the pet rock's menu a tick after its Interact, and Fetch's line a tick later", () => {
    const { player, slot } = main();
    const clicks = new Clicks(player);
    expect(stallClicks(player, clicks, "fetch-rock")).toBeNull();
    player.inventory.add("pet-rock");
    const interact = { type: "pet-rock", slot: slot("pet-rock") };
    expect(stallClicks(player, clicks, "stroke-rock")).toEqual([
      [interact],
      [{ type: "rock-option", option: "stroke" }],
    ]);
    expect(stallClicks(player, clicks, "fetch-rock")).toEqual([
      [interact],
      [{ type: "rock-option", option: "fetch" }],
      [{ type: "continue" }],
    ]);
  });

  it("enter the wrong PINs a wrong PIN stall needs first, each a while after the pad opens", () => {
    const { player } = main();
    const clicks = new Clicks(player);
    player.wrongPins = 0;
    const round = [[{ type: "bond-pouch" }], [], [{ type: "enter-pin", pin: "0000" }]];
    expect(stallClicks(player, clicks, "wrong-pin-2x")).toEqual([...round, ...round]);
    player.wrongPins = 2;
    expect(stallClicks(player, clicks, "wrong-pin-3x")).toEqual(round);
    expect(stallClicks(player, clicks, "wrong-pin-2x")).toBeNull();
  });

  it("wear the Book of Egg as a shield without stalling, which sends the bow to its slot", () => {
    const { player, slot, stallFrom } = main();
    const book = slot("book-of-egg");
    expect(stallFrom({ type: "wield", slot: book })).toBe(0);
    expect(player.equipment.get("shield")?.kind).toBe("book-of-egg");
    expect(player.equipment.weapon).toBeNull();
    expect(player.inventory.slots[book]).toBe("3rd-age-bow");
    expect(player.appearance.graphic).toBeNull();
  });

  it("stall a tick on a shield's Wield, which sends the two-handed bow to the shield's slot", () => {
    const { game, player, stallFrom } = main();
    const free = player.inventory.slots.indexOf(null);
    player.inventory.put(free, "elemental-shield");
    expect(stallFrom({ type: "wield", slot: free })).toBe(1);
    expect(player.equipment.get("shield")?.kind).toBe("elemental-shield");
    expect(player.equipment.weapon).toBeNull();
    expect(player.inventory.slots[free]).toBe("3rd-age-bow");
    expect(player.appearance.graphic).toEqual({ kind: "elemental-shield", tick: game.ticks });
    expect(player.appearance.animation?.kind).toBe("wield");
  });

  it("drop a shield's Wield clicked during another stall", () => {
    const { player, slot, stallFrom } = main();
    const free = player.inventory.slots.indexOf(null);
    player.inventory.put(free, "mind-shield");
    stallFrom({ type: "preach", slot: slot("book-of-egg") }, { type: "wield", slot: free });
    expect(player.equipment.get("shield")).toBeNull();
  });
});
