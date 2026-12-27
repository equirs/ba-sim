import { describe, expect, it } from "vitest";
import type { Command, HealerApi, PoisonFood } from "../../core/api";
import { HEALER_DISPENSER } from "../../tiles";
import { destroyOnTheWayBack, takeOnCallChange } from "./restocking";

const [OLD, NEW]: PoisonFood[] = ["poisoned-tofu", "poisoned-worms"];
type Sent = string | readonly Command[];

// a healer player at the dispenser who holds the food, with takes and stocks sent as their names
function healerPlayer(held: PoisonFood[], heard: PoisonFood | null, nextCallChangeTick = 150) {
  const inventory: (PoisonFood | null)[] = [...held];
  const me = {
    position: HEALER_DISPENSER,
    inventory,
    count: (food: PoisonFood) => inventory.filter((slot) => slot === food).length,
  };
  const h = {
    me,
    heard,
    game: { tick: 102, nextCallChangeTick },
    clicks: {
      again: () => [],
      destroy: (count: number, food: PoisonFood) =>
        Array.from({ length: count }, () => ({ type: "destroy", slot: inventory.lastIndexOf(food) })),
    },
    // eslint-disable-next-line require-yield -- the call is already heard
    *hearCall() {
      return heard;
    },
    waitUntil: () => [],
    *send(...commands: Command[]) {
      yield commands;
    },
    *takePoison() {
      yield "take";
    },
    *stockPoison() {
      yield "stock";
    },
  };
  return { h: h as unknown as HealerApi, inventory };
}

// plays the steps, destroying the food in the slots clicked, and returns what they sent
function sentBy(steps: Iterable<unknown>, inventory: (PoisonFood | null)[]): Sent[] {
  const sent: Sent[] = [];
  for (const step of steps as Iterable<Sent>) {
    sent.push(step);
    for (const command of typeof step === "string" ? [] : step) {
      if (command.type === "destroy") {
        inventory[inventory.indexOf(inventory[command.slot]!)] = null;
      }
    }
  }
  return sent;
}

const foods = (food: PoisonFood, count: number) => Array.from({ length: count }, () => food);
const takes = (sent: Sent[]) => sent.filter((step) => step === "take").length;

describe("a restock on the call change", () => {
  it("keeps 5 of the new call in place of a take", () => {
    const { h, inventory } = healerPlayer([...foods(OLD!, 1), ...foods(NEW!, 7)], NEW!);
    expect(takes(sentBy(takeOnCallChange(h, OLD!, 4), inventory))).toBe(3);
    expect([h.me.count(OLD!), h.me.count(NEW!)]).toEqual([0, 5]);
  });

  it("destroys fewer than 5 of the new call and takes in full", () => {
    const { h, inventory } = healerPlayer(foods(NEW!, 3), NEW!);
    expect(takes(sentBy(takeOnCallChange(h, OLD!, 4), inventory))).toBe(4);
    expect(h.me.count(NEW!)).toBe(0);
  });
});

describe("the way back to the dispenser", () => {
  function* walk() {
    yield [];
    yield [];
  }

  it("destroys all food when the player gets back before the call change", () => {
    const { h, inventory } = healerPlayer([...foods(OLD!, 2), ...foods(NEW!, 7)], OLD!);
    sentBy(destroyOnTheWayBack(h, OLD!, walk()), inventory);
    expect(inventory.every((slot) => slot === null)).toBe(true);
  });

  // no call is heard on the tick it changes
  it.each([OLD!, null])("keeps 5 of a food that can be called when the player gets back late, hearing %s", (heard) => {
    const { h, inventory } = healerPlayer([...foods(OLD!, 6), ...foods(NEW!, 7)], heard, 101);
    sentBy(destroyOnTheWayBack(h, OLD!, walk()), inventory);
    expect([h.me.count(OLD!), h.me.count(NEW!)]).toEqual([0, 5]);
  });
});
