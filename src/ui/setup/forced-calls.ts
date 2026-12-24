import { ATTACK_STYLES, type ForcedCalls } from "../../sim/wave/calls";
import { EGG_ITEMS, FOODS, POISON_FOODS } from "../../sim/items/items";
import { required } from "../dom";

// the calls each role's field can force
const CALLS = {
  attacker: ATTACK_STYLES,
  collector: EGG_ITEMS,
  defender: FOODS,
  healer: POISON_FOODS,
} as const;

type CalledRole = keyof typeof CALLS;

/** Shows the forced calls field of the picked role tab, and marks the tabs whose field has calls. */
export function bindCallTabs(root: HTMLElement): void {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-call-tab]")];
  const syncFilled = () => {
    for (const tab of tabs) {
      tab.toggleAttribute("data-filled", callField(root, tab.dataset.callTab as CalledRole).value.trim() !== "");
    }
  };
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      for (const other of tabs) {
        const picked = other === tab;
        other.setAttribute("aria-selected", String(picked));
        callField(root, other.dataset.callTab as CalledRole).hidden = !picked;
      }
    });
  }
  root.addEventListener("input", syncFilled);
  root.addEventListener("change", syncFilled);
  syncFilled();
}

export function readForcedCalls(root: HTMLElement): ForcedCalls {
  return forcedCalls((role) => callField(root, role).value);
}

/** Returns the calls typed for each role. */
export function forcedCalls(textOf: (role: CalledRole) => string): ForcedCalls {
  return {
    attacker: parseCalls(textOf("attacker"), CALLS.attacker),
    collector: parseCalls(textOf("collector"), CALLS.collector),
    defender: parseCalls(textOf("defender"), CALLS.defender),
    healer: parseCalls(textOf("healer"), CALLS.healer),
  };
}

/**
 * Parses calls split by commas or spaces. A word picks the call whose name it starts (e.g. "acc" or "accurate"), and
 * words that don't pick exactly one call are skipped.
 */
export function parseCalls<T extends string>(text: string, calls: readonly T[]): T[] {
  return text
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((word) => word !== "")
    .flatMap((word) => {
      const matches = calls.filter((call) => callName(call).startsWith(word));
      return matches.length === 1 ? matches : [];
    });
}

/** Writes calls the way {@link parseCalls} reads them, e.g. "red, green". */
export function formatCalls(calls: readonly string[]): string {
  return calls.map(callName).join(", ");
}

// e.g. "red" for "red-egg"
function callName(call: string): string {
  return call.replace(/^poisoned-|-egg$/g, "");
}

function callField(root: HTMLElement, role: CalledRole): HTMLInputElement {
  return required<HTMLInputElement>(root, `[data-setting=calls-${role}]`);
}
