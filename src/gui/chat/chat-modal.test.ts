import { describe, expect, it } from "vitest";
import type { Command } from "../../sim/commands/commands";
import type { Game } from "../../sim/game";
import type { GuiCanvas } from "../gui-canvas";
import { drawChatModal, type ChatModal } from "./chat-modal";

const WHITE = "#ffffff";
const NOTE: ChatModal = { kind: "dialog", box: { text: "A note" } };

// the runs of text the modal draws with these clicks made for the next tick
function drawn(modal: ChatModal, clicks: readonly Command[]): { text: string; color: string }[] {
  const texts: { text: string; color: string }[] = [];
  const font = {
    width: (text: string) => text.length,
    middleBaseline: (top: number) => top,
    draw: (_ctx: unknown, runs: { text: string; color: string }[]) => texts.push(...runs),
  };
  const canvas = {
    ctx: { drawImage: () => {} },
    assets: { fonts: { quill8: font, plain12: font }, widgets: new Map(), sprites: new Map(), items: {} },
    view: { width: 800, height: 600 },
  } as unknown as GuiCanvas;
  drawChatModal(canvas, modal, { game: {} as Game, clicks }, null);
  return texts;
}

const textsOf = (modal: ChatModal, clicks: readonly Command[]) => drawn(modal, clicks).map(({ text }) => text);

describe("chat modal clicks", () => {
  it("turn a dialog's continue line to Please wait...", () => {
    expect(textsOf(NOTE, [])).toContain("Click here to continue");
    const clicked = textsOf(NOTE, [{ type: "close-interface" }]);
    expect(clicked).toContain("Please wait...");
    expect(clicked).not.toContain("Click here to continue");
  });

  it("leave the continue line as is for Escape", () => {
    expect(textsOf(NOTE, [{ type: "close-interface", escape: true }])).toContain("Click here to continue");
  });

  it("turn an item box's waiting line white", () => {
    const tablet: ChatModal = { kind: "dialog", box: { text: "A tablet", image: "tablet" } };
    expect(drawn(tablet, [{ type: "close-interface" }])).toContainEqual({ text: "Please wait...", color: WHITE });
  });

  it("turn only the picked rock option to Please wait...", () => {
    const texts = textsOf({ kind: "rock-options" }, [{ type: "rock-option", option: "fetch" }]);
    expect(texts).toEqual(["Select an option", "Talk", "Stroke", "Feed", "Please wait...", "Stay"]);
  });

  it("turn the destroy confirm's clicked button to white dots", () => {
    const texts = drawn({ kind: "destroy-confirm", item: "vial" }, [{ type: "confirm-destroy", yes: true }]);
    expect(texts).toContainEqual({ text: "...", color: WHITE });
    expect(texts.map(({ text }) => text)).toContain("No");
  });
});
