import { describe, expect, it } from "vitest";
import { Clicks } from "../../clicks";
import { Player } from "../../../player";
import { tile } from "../../../tile";
import type { AttackStyle, PlayerApi, WeaponKind } from "../core/api";
import { clawsBefore, switchTo, switchToBlowpipe } from "./fighting";

// an attacker wearing the weapon, with the claws on the style button given, who heard aggressive
function attacker(weapon: WeaponKind, clawButton: number): PlayerApi {
  const player = new Player(tile(0, 0));
  player.equipment.wear("dragon-claws");
  player.attackStyle = clawButton;
  player.equipment.wear(weapon);
  return {
    clicks: new Clicks(player),
    me: { styleFor: (kind: WeaponKind | null) => player.styleFor(kind) },
    heard: "aggressive" satisfies AttackStyle,
  } as unknown as PlayerApi;
}

const styleClicks = (commands: readonly { readonly type: string }[]) =>
  commands.filter(({ type }) => type === "attack-style");

describe("weapon switches", () => {
  it("skip the style click when the weapon is already on the style", () => {
    expect(styleClicks(switchTo(attacker("dragon-claws", 1), "claws"))).toEqual([]);
  });

  it("pick the style the heard call needs", () => {
    expect(styleClicks(switchTo(attacker("dragon-claws", 0), "claws"))).toEqual([{ type: "attack-style", button: 1 }]);
  });

  it("follow the style picked for the weapon being wielded", () => {
    expect(styleClicks(switchTo(attacker("3rd-age-bow", 1), "claws"))).toEqual([]);
    expect(styleClicks(switchTo(attacker("3rd-age-bow", 0), "claws"))).toEqual([{ type: "attack-style", button: 1 }]);
    // the blowpipe starts on longrange
    expect(styleClicks(switchToBlowpipe(attacker("dragon-claws", 1)))).toEqual([]);
  });
});

describe("ready loadouts", () => {
  it("hold the claws from the spawn before a specced one until it's out, else the bow", () => {
    const at = (time: number) => clawsBefore({ time } as PlayerApi, [24.0], "claws-only")();
    expect([at(17.4), at(18.0), at(24.0), at(24.6)]).toEqual(["bow", "claws-only", "claws-only", "bow"]);
  });
});
