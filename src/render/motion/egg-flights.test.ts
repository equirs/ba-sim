import { describe, expect, it } from "vitest";
import type { EggFlight } from "../../sim/cannon/cannon";
import { Stun } from "../../sim/cannon/stun";
import { Player } from "../../sim/player/player";
import { tile, type Tile } from "../../sim/tile";
import { eggPlace, flightCycles } from "./egg-flights";

const target = (position: Tile, previousPosition = position) => ({
  index: 0,
  position,
  previousPosition,
  dying: false,
  stun: new Stun(),
  hits: [],
  hitpoints: 1,
  takeHit: () => {},
  takeBlue: () => {},
});

const shot = (to: ReturnType<typeof target>): EggFlight => ({
  color: "red",
  by: new Player(tile(40, 33)),
  from: tile(40, 34),
  target: to,
  firedOn: 10,
  landsOn: 14,
  distance: 2,
});

const flat = () => 0;
const atCycle = (cycle: number) => ({ tick: Math.floor(cycle / 30), progress: (cycle % 30) / 30 });

describe("egg flight path", () => {
  it("flies from the logged start cycle for 49 + 5 cycles a tile", () => {
    expect(flightCycles(shot(target(tile(40, 36))))).toEqual({ start: 351, end: 410 });
  });

  it("shows nothing before the start or after the end", () => {
    const flight = shot(target(tile(40, 36)));
    expect(eggPlace(flight, atCycle(350), flat)).toBeNull();
    expect(eggPlace(flight, atCycle(411), flat)).toBeNull();
  });

  it("leaves half a tile toward the target, climbing, and comes down on the target", () => {
    const flight = shot(target(tile(40, 36)));
    const first = eggPlace(flight, atCycle(351), flat)!;
    expect(first).toMatchObject({ x: 40.5, y: 35 });
    expect(first.velocity.height).toBeGreaterThan(0);
    const last = eggPlace(flight, atCycle(410), flat)!;
    expect(last.x).toBeCloseTo(40.5, 1);
    expect(last.y).toBeCloseTo(36.5, 1);
    expect(last.velocity.height).toBeLessThan(0);
  });

  it("bends after a target that moves this tick", () => {
    const flight = shot(target(tile(41, 36), tile(40, 36)));
    const place = eggPlace(flight, atCycle(409), flat)!;
    expect(place.x).toBeGreaterThan(40.8);
  });
});
