import { describe, expect, it } from "vitest";
import { InputQueue } from "../controller";
import { testGame } from "../test-game";
import { tile } from "../tile";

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

  it("pick a target on the 10 tick cycle, and fighters walk in to attack it every 4 ticks", () => {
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
});

describe("the stand-in attack", () => {
  const armed = () => {
    const { game, input, player } = waveWithFighters();
    player.inventory.add("bullet-arrow");
    runTo(game, 10);
    return {
      game,
      input,
      player,
      fighter: game.combat.fighter.list[0]!,
      click: { type: "interact", target: { kind: "attack", npc: "fighter", id: 1, standIn: true } } as const,
    };
  };

  it("kills from 9 tiles without moving", () => {
    const { game, input, player, fighter } = armed();
    player.position = tile(24, 38);
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: 1, standIn: true } });
    game.tick();
    expect(player.position).toEqual(tile(24, 38));
    expect(fighter.hitpoints).toBe(0);
    expect(fighter.dying).toBe(true);
  });

  it("walks into range from farther away", () => {
    const { game, input, player, fighter, click } = armed();
    player.position = tile(24, 36);
    input.push(click);
    game.tick();
    expect(player.position.y).toBeGreaterThan(36);
    expect(fighter.dying).toBe(false);
  });

  it("does nothing without arrows", () => {
    const { game, input, player, fighter, click } = armed();
    player.inventory.remove("bullet-arrow");
    input.push(click);
    game.tick();
    expect(fighter.dying).toBe(false);
    expect(player.interaction).toBeNull();
  });

  it("waits out a 3 tick cooldown", () => {
    const { game, input, player } = armed();
    runTo(game, 20);
    input.push({ type: "interact", target: { kind: "attack", npc: "fighter", id: 1, standIn: true } });
    game.tick();
    const firstShot = game.ticks;
    input.push({ type: "interact", target: { kind: "attack", npc: "ranger", id: 1, standIn: true } });
    player.position = tile(20, 44);
    game.tick();
    expect(game.combat.ranger.list[0]!.dying).toBe(false);
    game.tick();
    expect(game.combat.ranger.list[0]!.dying).toBe(false);
    game.tick();
    expect(game.ticks).toBe(firstShot + 3);
    expect(game.combat.ranger.list[0]!.dying).toBe(true);
  });

  it("counts as dead 2 ticks into its death animation, and leaves with its eggs then", () => {
    const { game, input, fighter, click } = armed();
    input.push(click);
    game.tick();
    const died = game.ticks;
    expect(fighter.animatesOn).toBe(died);
    runTo(game, died + 1);
    expect(game.combat.fighter.killed).toBe(0);
    expect(game.combat.fighter.list).toContain(fighter);
    game.tick();
    expect(game.combat.fighter.killed).toBe(1);
    expect(game.combat.fighter.list).not.toContain(fighter);
  });

  it("stands still 3 ticks after its last step before its death animation starts", () => {
    const { game, input, fighter, click } = armed();
    fighter.steppedOn = game.ticks;
    input.push(click);
    game.tick();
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
    expect(player.animation).toEqual({ kind: "stock", tick: took });
    expect(game.machineUsedOn["attacker-dispenser"]).toBe(took);
    input.push({ type: "interact", target: { kind: "attacker-dispenser" } });
    game.tick();
    expect(player.animation?.tick).toBe(took);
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
