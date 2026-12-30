import { describe, expect, it } from "vitest";
import { InputQueue } from "../../controller";
import { damageBy } from "../hits";
import type { Player } from "../../player/player";
import { testGame } from "../../test-game";
import { chebyshev, tile } from "../../tile";

function waveWithFighters() {
  const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
  const input = new InputQueue();
  const player = game.addPlayer(tile(24, 42), "attacker", input);
  return { game, input, player };
}

const runTo = (game: ReturnType<typeof testGame>["game"], tick: number) => {
  while (game.ticks < tick) {
    game.tick();
  }
};

describe("fighters and rangers", () => {
  it("spawn one of each per check, up to the cap", () => {
    const { game } = waveWithFighters();
    runTo(game, 10);
    expect(game.combat.fighter.list.map(({ position }) => position)).toEqual([tile(24, 47)]);
    expect(game.combat.ranger.list.map(({ position }) => position)).toEqual([tile(18, 45)]);
    runTo(game, 30);
    expect(game.combat.fighter.list).toHaveLength(2);
  });

  it("stay off by default", () => {
    const { game } = testGame();
    runTo(game, 10);
    expect(game.combat.fighter.list).toEqual([]);
    expect(game.combat.fighter.allDeadTick).toBe(0);
  });

  it("pick a target every 10 ticks, and fighters walk in to attack it every 4 ticks", () => {
    const { game, player } = waveWithFighters();
    game.participants.splice(0, 1);
    runTo(game, 19);
    const [fighter] = game.combat.fighter.list;
    expect(fighter!.target).toBeNull();
    game.tick();
    expect(fighter!.target).toBe(player);
    const attacks: number[] = [];
    for (let tick = 0; tick < 20; tick++) {
      game.tick();
      if (fighter!.attackedOn === game.ticks) {
        attacks.push(game.ticks);
      }
    }
    expect(attacks.length).toBeGreaterThan(1);
    expect(attacks[1]! - attacks[0]!).toBe(4);
  });

  it("keep and chase a target that stays out of their sight on their picks", () => {
    const { game, player } = waveWithFighters();
    game.participants.splice(0, 1);
    runTo(game, 20);
    const ranger = game.combat.ranger.list[0]!;
    expect(ranger.target).toBe(player);
    player.position = tile(45, 25);
    runTo(game, 29);
    const { position } = ranger;
    runTo(game, 32);
    expect(ranger.target).toBe(player);
    expect(ranger.position).not.toEqual(position);
  });

  describe("a ranger in range of a player on a cannon platform", () => {
    const attacks = (from: ReturnType<typeof tile>, at: ReturnType<typeof tile>) => {
      const { game, player } = waveWithFighters();
      runTo(game, 10);
      const ranger = game.combat.ranger.list[0]!;
      ranger.position = from;
      ranger.target = player;
      player.position = at;
      runTo(game, 15);
      return ranger.attackedOn !== null && ranger.attackedOn > 10;
    };

    it("can't shoot over the walls", () => {
      expect(attacks(tile(45, 33), tile(41, 33))).toBe(false);
      expect(attacks(tile(35, 33), tile(39, 33))).toBe(false);
      expect(attacks(tile(40, 38), tile(40, 35))).toBe(false);
    });

    it("shoots up the ramp from the south", () => {
      expect(attacks(tile(40, 28), tile(40, 33))).toBe(true);
      // open only in the direction from the player to the ranger
      expect(attacks(tile(19, 29), tile(21, 32))).toBe(true);
    });
  });

  describe("a fighter on its target", () => {
    const aimed = (at: ReturnType<typeof tile>) => {
      const { game, player } = waveWithFighters();
      runTo(game, 10);
      const fighter = game.combat.fighter.list[0]!;
      fighter.position = at;
      fighter.target = player;
      game.tick();
      return { game, fighter };
    };

    it("steps in and attacks on the same tick", () => {
      const { game, fighter } = aimed(tile(24, 44));
      expect(fighter.position).toEqual(tile(24, 43));
      expect(fighter.attackedOn).toBe(game.ticks);
    });

    it("steps off its target's tile, and attacks a tick later", () => {
      const { game, fighter } = aimed(tile(24, 42));
      expect(chebyshev(fighter.position, tile(24, 42))).toBe(1);
      expect(fighter.attackedOn).toBeNull();
      game.tick();
      expect(fighter.attackedOn).toBe(game.ticks);
    });

    it("stays under its target when the side it picks is blocked", () => {
      const { game, player } = waveWithFighters();
      runTo(game, 10);
      const fighter = game.combat.fighter.list[0]!;
      const others = game.participants.filter((participant) => participant.player !== player);
      const { x, y } = player.position;
      fighter.position = player.position;
      fighter.target = player;
      // players on all four sides
      const sides = [tile(x, y + 1), tile(x, y - 1), tile(x + 1, y), tile(x - 1, y)];
      others[0]!.player.position = sides[0]!;
      sides.slice(1).forEach((side) => game.addPlayer(side, "attacker", new InputQueue()));
      game.tick();
      expect(fighter.position).toEqual(player.position);
      expect(fighter.attackedOn).toBeNull();
    });

    it("steps off a diagonal on the x axis before attacking", () => {
      const { game, fighter } = aimed(tile(23, 43));
      expect(fighter.position).toEqual(tile(24, 43));
      expect(fighter.attackedOn).toBe(game.ticks);
    });
  });
});

describe("a ranger on its target", () => {
  it("steps off without shooting, and shoots a tick later", () => {
    const { game, player } = waveWithFighters();
    runTo(game, 10);
    const ranger = game.combat.ranger.list[0]!;
    ranger.position = player.position;
    ranger.target = player;
    game.tick();
    expect(chebyshev(ranger.position, player.position)).toBe(1);
    expect(ranger.attackedOn).toBeNull();
    game.tick();
    expect(ranger.attackedOn).toBe(game.ticks);
  });
});

describe("a ranger hit by a player", () => {
  const hitAt = (landsOn: number) => {
    const { game, player } = waveWithFighters();
    game.participants.splice(0, 1);
    player.position = tile(18, 41);
    runTo(game, 10);
    const ranger = game.combat.ranger.list[0]!;
    game.attacks.add({ npc: ranger, by: player, damage: 1, correct: true, attackedOn: 10, landsOn });
    return { game, player, ranger };
  };

  it("attacks 2 ticks after the hit if it was idle", () => {
    const { game, player, ranger } = hitAt(13);
    runTo(game, 14);
    expect(ranger).toMatchObject({ target: player, attackedOn: null });
    game.tick();
    expect(ranger.attackedOn).toBe(15);
  });

  it("keeps its attack timing if it had a target", () => {
    const { game, player, ranger } = hitAt(13);
    runTo(game, 12);
    ranger.target = player;
    game.tick();
    expect(ranger.attackedOn).toBe(13);
  });

  it("regenerates 1 hitpoint 101 ticks after its spawn, but none at 0", () => {
    const { ranger } = hitAt(13);
    const { maxHitpoints } = ranger;
    expect(ranger.regenerate(111)).toBe(false);
    ranger.hitpoints = maxHitpoints - 2;
    expect([110, 111, 112, 211].map((tick) => ranger.regenerate(tick))).toEqual([false, true, false, true]);
    expect(ranger.hitpoints).toBe(maxHitpoints);
    ranger.hitpoints = 0;
    expect(ranger.regenerate(311)).toBe(false);
  });
});

describe("a fighter's death", () => {
  const killed = () => {
    const { game, player } = waveWithFighters();
    runTo(game, 10);
    const fighter = game.combat.fighter.list[0]!;
    const kill = () => {
      fighter.takeHit(fighter.hitpoints, game.ticks, damageBy(player));
      game.combat.fighter.kill(fighter, game.ticks);
    };
    return { game, fighter, kill };
  };

  it("counts as dead 2 ticks into its death animation, and leaves with its eggs then", () => {
    const { game, fighter, kill } = killed();
    kill();
    const died = game.ticks;
    expect(fighter.animatesOn).toBe(died);
    runTo(game, died + 1);
    expect(game.combat.fighter.killed).toBe(0);
    expect(game.combat.fighter.list).toContain(fighter);
    game.tick();
    expect(game.combat.fighter.killed).toBe(1);
    expect(game.combat.fighter.list).not.toContain(fighter);
  });

  describe("from players' hits", () => {
    const hitOn = (game: ReturnType<typeof testGame>["game"], player: Player, landsOn: number, damage: number) =>
      game.attacks.add({
        npc: game.combat.fighter.list[0]!,
        by: player,
        damage,
        correct: true,
        attackedOn: 10,
        landsOn,
      });

    it("dies a tick after the killing hit", () => {
      const { game, player } = waveWithFighters();
      runTo(game, 10);
      hitOn(game, player, 12, 100);
      runTo(game, 12);
      expect(game.combat.fighter.list[0]).toMatchObject({ hitpoints: 0, diedOn: null });
      game.tick();
      expect(game.combat.fighter.list[0]!.diedOn).toBe(13);
    });

    it("dies on the hit's tick when another hit lands at 0 hitpoints then", () => {
      const { game, player } = waveWithFighters();
      runTo(game, 10);
      hitOn(game, player, 12, 100);
      hitOn(game, player, 12, 1);
      runTo(game, 12);
      expect(game.combat.fighter.list[0]!.hits.map(({ amount }) => amount)).toEqual([
        game.combat.fighter.counts.hitpoints,
        0,
      ]);
      expect(game.combat.fighter.list[0]!.diedOn).toBe(12);
    });

    it("dies on the hit's tick when another hit is due the next", () => {
      const { game, player } = waveWithFighters();
      runTo(game, 10);
      hitOn(game, player, 12, 100);
      hitOn(game, player, 13, 1);
      runTo(game, 12);
      expect(game.combat.fighter.list[0]!.diedOn).toBe(12);
    });
  });

  it("stands still 3 ticks after its last step before its death animation starts", () => {
    const { game, fighter, kill } = killed();
    fighter.steppedOn = game.ticks;
    kill();
    expect(fighter.animatesOn).toBe(fighter.steppedOn + 3);
    runTo(game, fighter.animatesOn! + 1);
    expect(game.combat.fighter.killed).toBe(0);
    game.tick();
    expect(game.combat.fighter.killed).toBe(1);
  });
});

describe("taking arrows", () => {
  it("gives the four kinds once, from beside the machine", () => {
    const { game } = testGame();
    const input = new InputQueue();
    const player = game.addPlayer(tile(33, 15), "attacker", input);
    input.push({ type: "interact", target: { kind: "attacker-dispenser" } });
    game.tick();
    expect(
      (["bullet-arrow", "field-arrow", "blunt-arrow", "barbed-arrow"] as const).map((a) => player.inventory.count(a)),
    ).toEqual([300, 300, 300, 300]);
    expect(game.messages.at(-1)!.text).toBe("You take a selection of arrows from the dispenser.");
  });

  it("plays the stock animation and turns the machine's arm, only when arrows come out", () => {
    const { game } = testGame();
    const input = new InputQueue();
    const player = game.addPlayer(tile(33, 15), "attacker", input);
    input.push({ type: "interact", target: { kind: "attacker-dispenser" } });
    game.tick();
    const took = game.ticks;
    expect(player.appearance.animation).toEqual({ kind: "stock", tick: took });
    expect(game.machineUsedOn["attacker-dispenser"]).toBe(took);
    input.push({ type: "interact", target: { kind: "attacker-dispenser" } });
    game.tick();
    expect(player.appearance.animation?.tick).toBe(took);
    expect(game.machineUsedOn["attacker-dispenser"]).toBe(took);
  });
});

describe("the wave end check", () => {
  it("waits for every fighter and ranger", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    runTo(game, 60);
    expect(game.waveEndTick).toBeNull();
    for (const group of Object.values(game.combat)) {
      group.killed = group.counts.total;
      group.alive = 0;
      group.allDeadTick = 60;
    }
    runTo(game, 70);
    expect(game.waveEndTick).toBe(70);
  });
});
