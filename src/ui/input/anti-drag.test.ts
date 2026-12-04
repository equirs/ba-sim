import { describe, expect, it } from "vitest";
import { dragDelay, type AntiDragOptions } from "./anti-drag";

const ON: AntiDragOptions = { antiDrag: true, dragDelay: 30, dragOnShiftOnly: true, dragDisableOnCtrl: false };
const keys = (shift: boolean, ctrl = false) => ({ shift, ctrl });

describe("anti drag", () => {
  it("keeps the client's delay while switched off", () => {
    expect(dragDelay({ ...ON, antiDrag: false, dragOnShiftOnly: false }, keys(true))).toBe(5);
  });

  it("applies only while shift is held with On shift only", () => {
    expect(dragDelay(ON, keys(false))).toBe(5);
    expect(dragDelay(ON, keys(true, true))).toBe(30);
  });

  it("applies always without On shift only, unless control disables it", () => {
    const always = { ...ON, dragOnShiftOnly: false };
    expect(dragDelay(always, keys(false, true))).toBe(30);
    expect(dragDelay({ ...always, dragDisableOnCtrl: true }, keys(false, true))).toBe(5);
    expect(dragDelay({ ...always, dragDisableOnCtrl: true }, keys(false))).toBe(30);
  });
});
