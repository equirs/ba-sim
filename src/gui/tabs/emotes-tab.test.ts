import { describe, expect, it } from "vitest";
import { EMOTES } from "./emote-list";
import { emoteAt, emoteOptions, scrollEmotes, scrollToEmote } from "./emotes-tab";

const content = { x: 100, y: 200 };
const SKILL_CAPE = EMOTES.findIndex((emote) => emote.name === "Skill Cape");

describe("emotes tab", () => {
  it("finds emotes in 4 columns 42 pixels apart, in rows 49 apart from 6 down", () => {
    expect(emoteAt(content, { x: 102, y: 206 }, 0)).toBe(0);
    expect(emoteAt(content, { x: 102 + 42 * 3 + 41, y: 206 + 47 }, 0)).toBe(3);
    expect(emoteAt(content, { x: 102, y: 206 + 49 }, 0)).toBe(4);
  });

  it("misses the gap below each row", () => {
    expect(emoteAt(content, { x: 102, y: 206 + 48 }, 0)).toBeNull();
    expect(emoteAt(content, { x: 102, y: 205 }, 0)).toBeNull();
  });

  it("reaches the skill cape by scrolling, 45 pixels a notch", () => {
    const scrolled = scrollEmotes(0, 9);
    expect(scrolled).toBe(405);
    expect(SKILL_CAPE).toBe(43);
    // row 10, column 3
    expect(emoteAt(content, { x: 102 + 42 * 3, y: 206 + 49 * 10 - scrolled }, scrolled)).toBe(SKILL_CAPE);
  });

  it("stops scrolling at the list's ends", () => {
    expect(scrollEmotes(0, -1)).toBe(0);
    // 14 rows end 48 below the last row's top, and the list shows 261
    expect(scrollEmotes(0, 100)).toBe(13 * 49 + 6 + 48 - 261);
  });

  it("scrolls to an emote as the Emotes plugin places it", () => {
    // clap's row starts 251 down, and the list shows 261
    const clap = EMOTES.findIndex((emote) => emote.name === "Clap");
    expect(scrollToEmote(clap, "top")).toBe(245);
    expect(scrollToEmote(clap, "middle")).toBe(251 + 24 - 130);
    expect(scrollToEmote(clap, "bottom")).toBe(251 + 48 - 261);
  });

  it("keeps the plugin's scroll within the list", () => {
    expect(scrollToEmote(0, "middle")).toBe(0);
    const sitDown = EMOTES.findIndex((emote) => emote.name === "Sit down");
    expect(scrollToEmote(sitDown, "middle")).toBe(scrollEmotes(0, 100));
  });

  it("performs the emotes the sim plays, and gives the rest no options", () => {
    const commands = (name: string) =>
      emoteOptions(EMOTES.findIndex((emote) => emote.name === name)).map(({ command }) => command);
    expect(commands("Zombie Hand")).toEqual([{ type: "emote", emote: "zombie-hand" }]);
    expect(commands("Skill Cape")).toEqual([{ type: "emote", emote: "skill-cape" }]);
    expect(commands("Uri transform")).toEqual([{ type: "emote", emote: "uri-transform" }]);
    expect(commands("Yes")).toEqual([]);
  });
});
