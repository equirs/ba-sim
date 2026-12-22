import { describe, expect, it } from "vitest";
import { accountOptionsAt } from "./account-tab";

describe("account tab", () => {
  it.each([
    { label: "Open Store", y: 90, command: null },
    { label: "Bond Pouch", y: 122, command: { type: "bond-pouch" } },
    { label: "View Inbox", y: 178, command: null },
    { label: "Name Changer", y: 234, command: { type: "bond-pouch" } },
  ])("offers $label", ({ label, y, command }) => {
    expect(accountOptionsAt({ x: 0, y: 0 }, { x: 95, y })).toEqual([{ action: label, target: null, command }]);
  });
});
