import { describe, expect, it } from "vitest";
import { Player } from "../../sim/player/player";
import { tile } from "../../sim/tile";
import { playedCode, type SwapState } from "./code-swaps";

const playedText = (...args: Parameters<typeof playedCode>) => playedCode(...args).text;

const CODE = { text: "3 7 4 6 8", swaps: [{ text: "8 2 4 6 8", sprayedBy: 2, before: 18.0 }] };

describe("playedText", () => {
  it("swaps once the healer sprays the player in time", () => {
    const [me, other] = [new Player(tile(1, 1)), new Player(tile(2, 2))];
    const played = (healer: number, player: Player, tick: number) =>
      playedText(CODE, { sprays: [{ healer, player, tick }], firstEgg: "red-egg", chat: [] }, me);
    expect(played(2, me, 25)).toBe("8 2 4 6 8");
    expect(played(2, me, 30)).toBe("3 7 4 6 8");
    expect(played(2, other, 25)).toBe("3 7 4 6 8");
    expect(played(1, me, 25)).toBe("3 7 4 6 8");
  });

  it("swaps on the first call's egg", () => {
    const code = { text: "2 2 4", swaps: [{ text: "2(14) 2(15) 4", firstEgg: "green-egg" } as const] };
    const me = new Player(tile(1, 1));
    expect(playedText(code, { sprays: [], firstEgg: "green-egg", chat: [] }, me)).toBe("2(14) 2(15) 4");
    expect(playedText(code, { sprays: [], firstEgg: "blue-egg", chat: [] }, me)).toBe("2 2 4");
  });

  it("keeps the main code without a state", () => {
    const code = { text: "2 2 4", end: 36, swaps: [{ text: "2 3 4", firstEgg: "green-egg", end: 42 } as const] };
    expect(playedCode(code, null, new Player(tile(1, 1)))).toEqual({ text: "2 2 4", end: 36, latePoison: [] });
  });

  it("swaps once a teammate says a call in chat, ignoring case", () => {
    const code = { text: "9(27) 1 2 3 1/0", swaps: [{ text: "bad blue", chat: ["no b", "Bad"] }] };
    const me = new Player(tile(1, 1));
    expect(playedText(code, { sprays: [], firstEgg: "blue-egg", chat: ["bad"] }, me)).toBe("bad blue");
    expect(playedText(code, { sprays: [], firstEgg: "blue-egg", chat: ["bad blue?"] }, me)).toBe("9(27) 1 2 3 1/0");
  });

  it("aims for the swap's end, else the code's", () => {
    const me = new Player(tile(1, 1));
    const code = { text: "2 2 4", end: 36, swaps: [{ text: "2 3 4", firstEgg: "green-egg" } as const] };
    const swaps: SwapState = { sprays: [], firstEgg: "green-egg", chat: [] };
    expect(playedCode(code, swaps, me)).toEqual({ text: "2 3 4", end: 36, latePoison: [] });
    const ownEnd = { ...code, swaps: [{ ...code.swaps[0]!, end: 42 }] };
    expect(playedCode(ownEnd, swaps, me).end).toBe(42);
  });
});
