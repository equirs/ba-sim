import { describe, expect, it } from "vitest";
import type { CombatNpcView, HealerView, PlayerApi, ScriptSteps, Tile } from "../../core/api";
import { angleToward, sameTile, tile } from "../../core/tile";
import { checkFollowsMe } from "./check-target";
import { followsMe, healerHeading, isWandering } from "./healer-targets";
import { isTargetSure, likelyTarget, possibleTargets } from "./target-guesses";
import type { TargetingNpc } from "./target-suspects";

const ME = 1;
const ROLES = ["defender", "attacker", "healer", "collector"] as const;

interface Scene {
  tick: number;
  /** The players' tiles by slot. Slot 1 is the player's own, as the defender. */
  players: Tile[];
  /** The slots of the teammates out of view. */
  hidden: number[];
  runners: { id: number; position: Tile; dying: boolean }[];
  healers: HealerView[];
  combatNpcs: CombatNpcView[];
  sees: boolean;
}

function scene(given: Partial<Scene>) {
  const now: Scene = {
    tick: 100,
    players: [],
    hidden: [],
    runners: [],
    healers: [],
    combatNpcs: [],
    sees: true,
    ...given,
  };
  const views = () =>
    now.players.map((position, i) => ({
      slot: i + 1,
      role: ROLES[i],
      position,
      seenOn: now.hidden.includes(i + 1) ? now.tick - 5 : now.tick,
    }));
  const p = {
    me: {
      slot: ME,
      get position() {
        return now.players[0]!;
      },
    },
    game: {
      get tick() {
        return now.tick;
      },
      get healers() {
        return now.healers;
      },
      get combatNpcs() {
        return now.combatNpcs;
      },
      get runners() {
        return now.runners;
      },
      players: (role: string) => views().filter((view) => view.role === role),
      npcCanSee: () => now.sees,
      isWalkable: () => true,
    },
    clicks: { walk: (at: Tile) => at },
    previewLandings: (at: Tile) => [at],
    *startWalking(at: Tile): ScriptSteps {
      now.players[0] = at;
      yield [];
    },
  };
  return { now, p: p as unknown as PlayerApi };
}

const healerAt = (position: Tile, facing: number, more: Partial<HealerView> = {}) =>
  ({
    sighting: 1,
    position,
    nextPosition: position,
    facing,
    spawnedOn: 60,
    sprayed: null,
    dying: false,
    zombie: false,
    ...more,
  }) as HealerView;
const fighterAt = (position: Tile, facing: number) =>
  ({
    kind: "fighter",
    sighting: 1,
    position,
    facing,
    spawnedOn: 60,
    dying: false,
    hitsplats: [],
  }) as unknown as CombatNpcView;
const slots = (p: PlayerApi, npc: TargetingNpc) =>
  possibleTargets(p, npc).map((each) => (each.kind === "player" ? each.slot : `runner ${each.id}`));

const HEALER = tile(40, 40);

describe("possibleTargets", () => {
  it("lists the players the healer faces, nearest first", () => {
    const healer = healerAt(HEALER, 90);
    const { p } = scene({ players: [tile(48, 40), tile(44, 40), tile(40, 45)], healers: [healer] });
    expect(slots(p, healer)).toEqual([2, 1]);
  });

  it("drops a player the healer stops facing, for as long as it follows the other", () => {
    const healer = healerAt(HEALER, 90);
    const { now, p } = scene({ players: [tile(48, 40), tile(44, 40)], healers: [healer] });
    expect(slots(p, healer)).toEqual([2, 1]);
    now.tick++;
    now.players = [tile(48, 43), tile(44, 40)];
    expect(slots(p, healer)).toEqual([2]);
    now.tick++;
    now.players = [tile(42, 40), tile(44, 40)];
    expect(slots(p, healer)).toEqual([2]);
  });

  it("lists runners only after the healer sprayed a player", () => {
    const runners = [{ id: 2, position: tile(43, 40), dying: false }];
    const fresh = healerAt(HEALER, 90);
    const sprayed = healerAt(HEALER, 90, { sprayed: { kind: "player", tick: 90 } });
    expect(slots(scene({ players: [tile(48, 40)], runners, healers: [fresh] }).p, fresh)).toEqual([1]);
    expect(slots(scene({ players: [tile(48, 40)], runners, healers: [sprayed] }).p, sprayed)).toEqual(["runner 2"]);
  });

  it("is empty until the healer can search again after a spray", () => {
    const healer = healerAt(HEALER, 90, { sprayed: { kind: "runner", tick: 98 } });
    const { now, p } = scene({ players: [tile(48, 40)], healers: [healer] });
    expect(slots(p, healer)).toEqual([]);
    now.tick = 101;
    expect(slots(p, healer)).toEqual([1]);
  });

  it("leaves out a player a wandering npc can't see", () => {
    const healer = healerAt(HEALER, 0);
    const { now, p } = scene({ players: [tile(48, 40)], healers: [healer], sees: false });
    expect(slots(p, healer)).toEqual([]);
    now.tick++;
    now.healers = [healerAt(tile(41, 40), 90)];
    expect(slots(p, now.healers[0]!)).toEqual([]);
  });

  it("gives a teammate out of view for an npc that faces no one between two steps' angles", () => {
    const fighter = fighterAt(HEALER, 110);
    const { p } = scene({ players: [tile(30, 40), tile(50, 40)], hidden: [2], combatNpcs: [fighter] });
    expect(slots(p, fighter)).toEqual([2]);
    const wandering = fighterAt(HEALER, 135);
    expect(slots(scene({ players: [tile(30, 40), tile(50, 40)], hidden: [2] }).p, wandering)).toEqual([]);
  });
});

describe("likelyTarget", () => {
  it("is null for a healer that faces no one, which counts as wandering", () => {
    const healer = healerAt(HEALER, 270);
    const { p } = scene({ players: [tile(48, 40)], healers: [healer] });
    expect(likelyTarget(p, healer)).toBeNull();
    expect(isWandering(p, healer)).toBe(true);
  });
});

describe("isTargetSure", () => {
  it("takes the healer turning with the player", () => {
    const { now, p } = scene({ players: [tile(44, 40)], healers: [healerAt(HEALER, 90)] });
    expect(followsMe(p, now.healers[0]!)).toBe(true);
    expect(isTargetSure(p, now.healers[0]!)).toBe(false);
    now.tick++;
    now.players = [tile(44, 38)];
    now.healers = [healerAt(HEALER, Math.round(angleToward(HEALER, now.players[0]!)))];
    expect(isTargetSure(p, now.healers[0]!)).toBe(true);
  });
});

describe("healerHeading", () => {
  it("is the near side of the target, or far ahead of a wandering healer", () => {
    const following = healerAt(HEALER, 90);
    expect(healerHeading(scene({ players: [tile(48, 40)], healers: [following] }).p, following)).toEqual(tile(47, 40));
    const wandering = healerAt(HEALER, 270, { nextPosition: tile(39, 40) });
    expect(healerHeading(scene({ players: [tile(48, 40)], healers: [wandering] }).p, wandering).x).toBeLessThan(30);
  });
});

describe("checkFollowsMe", () => {
  // plays the check, with the healer facing the slot's player each tick, or keeping its facing without one
  function check(players: Tile[], follows: number | null): { result: boolean; ticks: number; moved: boolean } {
    const facing = (at: Tile[]) => (follows === null ? 90 : Math.round(angleToward(HEALER, at[follows - 1]!)));
    const { now, p } = scene({ players: [...players], healers: [healerAt(HEALER, facing(players))] });
    const steps = checkFollowsMe(p, now.healers[0]!);
    let next = steps.next();
    let ticks = 0;
    while (next.done !== true) {
      ticks++;
      now.tick++;
      now.healers = [healerAt(HEALER, facing(now.players))];
      next = steps.next();
    }
    return { result: next.value, ticks, moved: !sameTile(now.players[0]!, players[0]!) };
  }

  it("steps aside, and sees the healer turn with the player", () => {
    expect(check([tile(44, 40)], 1)).toEqual({ result: true, ticks: 1, moved: true });
  });

  it("sees a healer that keeps facing a teammate on the same line", () => {
    expect(check([tile(44, 40), tile(48, 40)], 2)).toEqual({ result: false, ticks: 1, moved: true });
  });

  it("sees a healer that only wandered toward the player", () => {
    expect(check([tile(44, 40)], null)).toEqual({ result: false, ticks: 1, moved: true });
  });

  it("takes no ticks when the healer faces someone else", () => {
    expect(check([tile(44, 45), tile(48, 40)], 2)).toEqual({ result: false, ticks: 0, moved: false });
  });
});
