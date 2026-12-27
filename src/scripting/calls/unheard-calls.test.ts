import { describe, expect, it } from "vitest";
import { ATTACK_STYLES } from "../../sim/wave/calls";
import type { Seat } from "../../sim/player/scroll-order";
import { testGame } from "../../sim/test-game";
import type { AttackerApi, CollectorApi, EggItem, HealerApi, PoisonFood } from "../../ba-sim/core/api";
import { eggsToTry, poisonToFeed, styleToTry } from "../../ba-sim/utils/calls/unheard-calls";
import type { Script } from "../script";
import { ScriptedGame } from "../run/scripted-game";

const EGGS: readonly EggItem[] = ["red-egg", "green-egg", "blue-egg"];
const FOODS: readonly PoisonFood[] = ["poisoned-tofu", "poisoned-worms", "poisoned-meat"];

// plays the seat beside a partner who only makes the first call, and returns what `read` gives the ticks after a change
function afterSilentChange<Read>(seat: Seat, partner: Seat, read: (p: never, game: ScriptedGame["game"]) => Read) {
  const reads: Read[] = [];
  let game: ScriptedGame["game"] | null = null;
  const silent: Script = function* (p) {
    p.keepCalling({ firstCall: "asap" });
    yield* p.wait(5);
    p.holdCalls();
  };
  const reader: Script = function* (p) {
    yield* p.hearCall();
    yield* p.waitUntil(() => p.unheardCall !== null, 200);
    for (let i = 0; i < 10; i++) {
      reads.push(read(p as never, game!));
      yield* p.wait();
    }
  };
  const scripted = new ScriptedGame({ ...testGame().game.options }, [
    { seat, script: reader },
    { seat: partner, script: silent },
  ]);
  game = scripted.game;
  while (scripted.game.ticks < 80) {
    scripted.tick();
  }
  scripted.dispose();
  return { reads, game: scripted.game };
}

describe("an unheard call", () => {
  // the healer player's food to feed, with an inventory filled before the change
  const poisonWith = (held: readonly PoisonFood[]) =>
    afterSilentChange("healer", "defender", (h: HealerApi, game) => {
      const { inventory } = game.participants.find(({ role }) => role === "healer")!.player;
      held.filter((food) => inventory.count(food) === 0).forEach((food) => inventory.add(food));
      return { food: poisonToFeed(h), before: h.unheardCall!.ruledOut[0] };
    }).reads;

  it("leaves a healer player with food waiting a few ticks, then guessing one other than the last call's", () => {
    const reads = poisonWith(FOODS);
    expect(reads.slice(0, 4).map(({ food }) => food)).toEqual([null, null, null, null]);
    const { food, before } = reads.at(-1)!;
    expect(FOODS.filter((each) => each !== before)).toContain(food);
  });

  it("isn't guessed by a healer player without food for it, who restocks once they hear it", () => {
    expect(poisonWith([]).map(({ food }) => food)).toEqual(Array.from({ length: 10 }, () => null));
  });

  it("is known at once after a wrong try, and stays known after a right one", () => {
    const tries = (right: boolean) =>
      afterSilentChange("collector", "main attacker", (c: CollectorApi, game) => {
        const { player } = game.participants.find(({ role }) => role === "collector")!;
        const wrong = EGGS.find((egg) => egg !== game.eggCall && !c.unheardCall!.ruledOut.includes(egg));
        if (right || wrong !== undefined) {
          game.horns.tryOut(player, right ? game.eggCall : wrong!, game.eggCall, EGGS);
        }
        return { eggs: eggsToTry(c), call: game.eggCall };
      }).reads[0]!;
    for (const { eggs, call } of [tries(true), tries(false)]) {
      expect(eggs).toEqual([call]);
    }
  });

  it("leaves an attacker waiting a few ticks, then trying the styles not ruled out", () => {
    const { reads } = afterSilentChange("main attacker", "collector", (a: AttackerApi, game) => {
      const style = styleToTry(a);
      if (style !== null) {
        const { player } = game.participants.find(({ seat }) => seat === "main attacker")!;
        game.horns.tryOut(player, style, game.attackCall, ATTACK_STYLES);
      }
      return { style, before: a.unheardCall!.ruledOut[0], call: game.attackCall };
    });
    expect(reads.slice(0, 4).map(({ style }) => style)).toEqual([null, null, null, null]);
    const tried = reads.map(({ style }) => style).filter((style) => style !== null);
    expect(tried).not.toContain(reads[0]!.before);
    expect(tried.at(-1)).toBe(reads[0]!.call);
  });
});
