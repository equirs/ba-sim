import { describe, expect, it } from "vitest";
import { chatRuns, wrapChatText } from "./chat-text";

const WHITE = "#ffffff";

describe("chatRuns", () => {
  it("leaves untagged text in the base color", () => {
    expect(chatRuns("You have been poisoned!", WHITE, true)).toEqual([
      { text: "You have been poisoned!", color: WHITE },
    ]);
  });

  it("colors highlights by the chatbox background", () => {
    const text = "All of the Penance @mes_hl_blu@Runners</col> have been killed!";
    const words = (transparent: boolean) => chatRuns(text, WHITE, transparent)[1];
    expect(words(true)).toEqual({ text: "Runners", color: "#3366ff" });
    expect(words(false)).toEqual({ text: "Runners", color: "#0000b2" });
    expect(chatRuns(text, WHITE, true)[2]).toEqual({ text: " have been killed!", color: WHITE });
  });

  it("colors a second highlight the same way", () => {
    const text = "All of the Penance @mes_hl_gre@Healers</col> have been killed! @mes_hl_gre@[24.0]</col>";
    const green = chatRuns(text, WHITE, true).filter(({ color }) => color === "#229628");
    expect(green.map((run) => run.text)).toEqual(["Healers", "[24.0]"]);
  });

  it("reads a literal color tag", () => {
    expect(chatRuns("<col=ef1020>Penalty!</col>", WHITE, true)).toEqual([{ text: "Penalty!", color: "#ef1020" }]);
  });

  it("keeps an unknown tag as text", () => {
    expect(
      chatRuns("a @nope@ b", WHITE, true)
        .map((run) => run.text)
        .join(""),
    ).toBe("a @nope@ b");
  });
});

describe("wrapChatText", () => {
  const font = { width: (text: string) => text.length * 5 };

  it("breaks at spaces to fit the width", () => {
    expect(wrapChatText(font, "aaa bbb ccc", 35)).toEqual(["aaa bbb", "ccc"]);
  });

  it("leaves color tags out of the measure", () => {
    expect(wrapChatText(font, "<col=ffffff>aaa</col> bbb", 35)).toEqual(["<col=ffffff>aaa</col> bbb"]);
  });

  it("reads the red highlight on fighter and ranger messages", () => {
    const text = "All of the Penance @mes_hl_red@Fighters</col> have been killed! @mes_hl_red@[30.0]</col>";
    const runs = chatRuns(text, "#000000", true);
    expect(runs.map((run) => run.text).join("")).toBe("All of the Penance Fighters have been killed! [30.0]");
    expect(runs.filter(({ color }) => color === "#ff3045").map((run) => run.text)).toEqual(["Fighters", "[30.0]"]);
  });
});
