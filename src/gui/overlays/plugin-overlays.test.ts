import { describe, expect, it } from "vitest";
import { hidesDead } from "../../render/entity-hider";
import type { EggTarget } from "../../sim/cannon/egg-targets";
import { InputQueue } from "../../sim/controller";
import { testGame } from "../../sim/test-game";
import { tile } from "../../sim/tile";
import { attackTimerText, cannonShotTimerText } from "./attack-timer";
import { hitpointsLabel, OpponentInfo } from "./opponent-info";

describe("Attack Timer", () => {
  const player = (readyOn: number) => {
    const { game } = testGame();
    game.defender.attackReadyOn = readyOn;
    return game.defender;
  };

  it("counts down to the ready tick, in yellow then green on the last", () => {
    expect(attackTimerText(player(14), 10, true)).toEqual({ text: "4", color: "#ffff00" });
    expect(attackTimerText(player(14), 13, true)).toEqual({ text: "1", color: "#00ff00" });
  });

  it("counts two lost ticks in red, then hides", () => {
    expect(attackTimerText(player(14), 14, true)).toEqual({ text: "-1", color: "#ff0000" });
    expect(attackTimerText(player(14), 15, true)).toEqual({ text: "-2", color: "#ff0000" });
    expect(attackTimerText(player(14), 16, true)).toBeNull();
    expect(attackTimerText(player(14), 14, false)).toBeNull();
  });

  it("shows nothing before the first attack", () => {
    expect(attackTimerText(player(0), 1, true)).toBeNull();
  });
});

describe("cannon shot timer", () => {
  const timerAfterLanding = (landsOn: number) => {
    const { game } = testGame();
    const shooter = game.defender;
    const target = {} as EggTarget;
    const shot = { color: "red", by: shooter, from: tile(40, 34), target, firedOn: 10, landsOn, distance: 3 } as const;
    game.ticks = 10;
    game.cannon.shots.push(shot);
    return cannonShotTimerText(game, shooter);
  };

  it("counts down to the tick after the egg lands, then hides", () => {
    expect(timerAfterLanding(14)).toEqual({ text: "5", color: "#ffff00" });
    expect(timerAfterLanding(10)).toEqual({ text: "1", color: "#00ff00" });
    expect(timerAfterLanding(9)).toBeNull();
  });

  it("shows nothing before the first shot", () => {
    const { game } = testGame();
    expect(cannonShotTimerText(game, game.defender)).toBeNull();
  });
});

describe("Opponent Information", () => {
  it("labels the bar by the display style", () => {
    expect(hitpointsLabel(45, 60, "hitpoints")).toBe("45/60");
    expect(hitpointsLabel(45, 60, "percentage")).toBe("75.0%");
    expect(hitpointsLabel(45, 60, "both")).toBe("45/60 (75.0%)");
  });

  it("forgets the opponent 5 seconds after the attack ends", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    while (game.combat.fighter.list.length === 0) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    const attacker = game.addPlayer(tile(30, 30), "attacker", new InputQueue());
    const info = new OpponentInfo();
    attacker.interaction = { kind: "attack", npc: "fighter", id: fighter.id };
    info.update(game, attacker);
    attacker.interaction = null;
    info.update(game, attacker);
    const opponentAfter = (ticks: number) => {
      const at = game.ticks + ticks;
      while (game.ticks < at) {
        game.tick();
        info.update(game, attacker);
      }
      return (info as unknown as { opponent: unknown }).opponent;
    };
    expect(opponentAfter(8)).toBe(fighter);
    expect(opponentAfter(1)).toBeNull();
  });
});

describe("Entity Hider", () => {
  it("hides only dying fighters and rangers, with the setting on", () => {
    const { game } = testGame({ spawnCombatNpcs: true, spawnHealers: false, spawnRunners: false });
    while (game.combat.fighter.list.length === 0) {
      game.tick();
    }
    const fighter = game.combat.fighter.list[0]!;
    expect(hidesDead(fighter, true)).toBe(false);
    fighter.diedOn = game.ticks;
    expect(hidesDead(fighter, true)).toBe(true);
    expect(hidesDead(fighter, false)).toBe(false);
    expect(hidesDead(game.defender, true)).toBe(false);
  });
});
