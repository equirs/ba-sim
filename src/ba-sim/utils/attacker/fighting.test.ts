import { describe, expect, it } from "vitest";
import { AttackerClicks } from "../../../scripting/api/attacker-api";
import { Player } from "../../../sim/player/player";
import { tile } from "../../../sim/tile";
import type { AttackStyle, ItemKind, AttackerApi, WeaponKind } from "../../core/api";
import { addStartingItems } from "../../../sim/player/starting-items";
import { defaultLoadout, type LoadoutSeat } from "../../../sim/player/attacker-loadout";
import { clawsBefore, switchTo, switchToBlowpipe } from "./fighting";

// an attacker wearing the weapon, with the claws on the style button given, who heard aggressive
function attacker(weapon: WeaponKind, clawButton: number): AttackerApi {
  const player = new Player(tile(0, 0));
  player.equipment.wear("dragon-claws");
  player.attackStyle = clawButton;
  player.equipment.wear(weapon);
  return {
    clicks: new AttackerClicks(player),
    me: { ...holdings(player), styleFor: (kind: WeaponKind | null) => player.styleFor(kind) },
    game: { wave: 1 },
    heard: "aggressive" satisfies AttackStyle,
  } as unknown as AttackerApi;
}

// what a player view reads of the player's gear for a switch
function holdings(player: Player) {
  return {
    weapon: player.equipment.weapon,
    count: (kind: ItemKind) => player.inventory.count(kind),
    wears: (kind: ItemKind) => player.equipment.wears(kind),
  };
}

// the items the seat's default loadout wields for the claws
function clawSwitch(seat: LoadoutSeat): unknown[] {
  const player = new Player(tile(0, 0));
  addStartingItems(player, "attacker", defaultLoadout(seat));
  const me = { ...holdings(player), styleFor: () => 1 };
  const commands = switchTo(
    { clicks: new AttackerClicks(player), me, game: { wave: 1 } } as unknown as AttackerApi,
    "claws",
    null,
  );
  return commands.flatMap((command) => (command.type === "wield" ? [player.inventory.slots[command.slot]] : []));
}

const styleClicks = (commands: readonly { readonly type: string }[]) =>
  commands.filter(({ type }) => type === "attack-style");

describe("weapon switches", () => {
  it("swap the cape and ring too for the 2nd attacker, but leave the main's worn ones alone", () => {
    const melee = ["dragon-claws", "void-melee-helm", "amulet-of-rancour", "infernal-max-cape", "ultor-ring"];
    expect(clawSwitch("second")).toEqual(melee);
    expect(clawSwitch("main")).toEqual(melee.slice(0, 3));
  });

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
    const at = (time: number) => clawsBefore({ time } as AttackerApi, [24.0], "claws-only")();
    expect([at(17.4), at(18.0), at(24.0), at(24.6)]).toEqual(["bow", "claws-only", "claws-only", "bow"]);
  });
});
