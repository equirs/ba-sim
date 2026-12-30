import { describe, expect, it } from "vitest";
import { MemoryStorage } from "../../markers/memory-storage";
import type { GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { ChatFilters } from "./chat-filters";

const viewer = {} as Player;
const teammate = {} as Player;
const line = (text: string, said: Partial<GameMessage> = {}): GameMessage => ({ tick: 1, text, to: null, ...said });
const spam = line("You fixed the Penance Runner trap.");
const game = line("You load the hopper.");
const horn = line("Collector: Red eggs!", { from: viewer });
const publicChat = line("Hi", { from: teammate, channel: "public", nearby: [viewer] });
const friendsChat = line("51p", { from: teammate, channel: "friends" });
const all = [spam, game, horn, publicChat, friendsChat];

function shown(filters: ChatFilters): GameMessage[] {
  return all.filter((message) => filters.shows(message, viewer));
}

describe("chat filters", () => {
  it("shows every message in the All tab, and each other tab's own", () => {
    const filters = new ChatFilters(null);
    expect(shown(filters)).toEqual(all);
    filters.press("game");
    expect(shown(filters)).toEqual([spam, game]);
    filters.press("public");
    expect(shown(filters)).toEqual([horn, publicChat]);
    filters.press("channel");
    expect(shown(filters)).toEqual([friendsChat]);
    filters.press("trade");
    expect(shown(filters)).toEqual([]);
  });

  it("collapses on the open tab's button, and opens again on any", () => {
    const filters = new ChatFilters(null);
    filters.press("all");
    expect(filters.open).toBeNull();
    filters.press("game");
    expect(filters.open).toBe("game");
  });

  it("hides spam, and teammates' chat but not the viewer's own", () => {
    const filters = new ChatFilters(null);
    filters.setFilter("game", "Filtered");
    filters.setFilter("public", "Off");
    filters.setFilter("channel", "Off");
    expect(shown(filters)).toEqual([game, horn]);
  });

  it("hides teammates' overhead chat when public chat is off, but not when it's hidden", () => {
    const filters = new ChatFilters(null);
    filters.setFilter("public", "Hide");
    expect(filters.showsOverhead(teammate, viewer)).toBe(true);
    filters.setFilter("public", "Off");
    expect([filters.showsOverhead(teammate, viewer), filters.showsOverhead(viewer, viewer)]).toEqual([false, true]);
  });

  it("clears a tab's history from the All tab too", () => {
    const filters = new ChatFilters(null);
    filters.clear("public", all);
    expect(shown(filters)).toEqual([spam, game, friendsChat]);
  });

  it("keeps the open tab and filters in storage", () => {
    const storage = new MemoryStorage();
    const filters = new ChatFilters(storage);
    filters.press("all");
    filters.setFilter("public", "Hide");
    const reloaded = new ChatFilters(storage);
    expect([reloaded.open, reloaded.filterOf("public")]).toEqual([null, "Hide"]);
  });

  it("falls back to the defaults on unreadable storage", () => {
    const storage = new MemoryStorage();
    storage.setItem("ba-sim.chat-tabs", '{"open":"wiki","filters":[["public","Maybe"]]}');
    const filters = new ChatFilters(storage);
    expect([filters.open, filters.filterOf("public")]).toEqual(["all", "On"]);
  });
});
