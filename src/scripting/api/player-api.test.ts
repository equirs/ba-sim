import { describe, expect, it } from "vitest";
import { testGame } from "../../sim/test-game";
import { ScriptedGame } from "../run/scripted-game";
import type { HealerScript } from "../script";

function played(script: HealerScript, ticks: number): ScriptedGame {
  const scripted = new ScriptedGame({ ...testGame({ spawnHealers: false }).game.options }, [
    { seat: "healer", script },
  ]);
  for (let i = 0; i < ticks; i++) {
    scripted.tick();
  }
  return scripted;
}

describe("the player API", () => {
  it("fails a drop that names no item, outside the defender role", () => {
    let message = "";
    const script: HealerScript = function* (h) {
      try {
        yield* (h.drop as (count: number) => ReturnType<typeof h.drop>).call(h, 1);
      } catch (error) {
        message = (error as Error).message;
      }
    };
    played(script, 2).dispose();
    expect(message).toContain("must name its item");
  });

  it("counts a teammate's own open interface", () => {
    const up: number[] = [];
    const script: HealerScript = function* (h) {
      up.push(h.me.interfacesUp);
      yield* h.send(h.clicks.prayer("Smite"));
      up.push(h.me.interfacesUp);
      yield* h.send(h.clicks.closeInterface());
      up.push(h.me.interfacesUp);
    };
    played(script, 4).dispose();
    expect(up).toEqual([0, 1, 0]);
  });

  it("alchs the horn on the tick of another click", () => {
    const script: HealerScript = function* (h) {
      yield* h.send(...h.clicks.alch("healer-horn"), h.clicks.stock());
      h.note(`horns ${h.me.count("healer-horn")}`);
      yield* h.waitUntil(() => h.me.count("poisoned-tofu") > 0, 40);
      h.note(`stocked ${h.me.count("poisoned-tofu") > 0}`);
      h.note(`alchs ${h.clicks.alch("healer-horn").length}`);
    };
    const scripted = played(script, 45);
    expect(scripted.playerOf("healer")?.alchedOn).toBe(1);
    expect(scripted.notes.map(({ label }) => label)).toEqual(["horns 0", "stocked true", "alchs 0"]);
    scripted.dispose();
  });
});
