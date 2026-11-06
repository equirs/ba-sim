import { Group, Mesh, MeshLambertMaterial, SphereGeometry } from "three";
import type { EggColor } from "../../sim/cannon/cannon";
import type { Game } from "../../sim/game";
import { eggPlace } from "../egg-flights";
import { PALETTE } from "../palette";
import { Pool } from "./pool";
import type { Terrain } from "./terrain";

const EGG_RADIUS = 0.18;
// above the ground, at the ends of the flight and at its top
const LOW_HEIGHT = 0.8;
const ARC_HEIGHT = 1.6;
const COLORS: Record<EggColor, string> = { red: PALETTE.eggRed, green: PALETTE.eggGreen };

/** Draws the launchers' eggs in flight as plain spheres, which stand in for the client's projectile models. */
export class EggMeshes {
  readonly group = new Group();
  private readonly pools: Record<EggColor, Pool<Mesh>>;

  constructor() {
    const geometry = new SphereGeometry(EGG_RADIUS);
    const pool = (color: EggColor) =>
      new Pool(this.group, () => new Mesh(geometry, new MeshLambertMaterial({ color: COLORS[color] })));
    this.pools = { red: pool("red"), green: pool("green") };
  }

  update(game: Game, progress: number, terrain: Terrain): void {
    for (const flight of game.cannon.flights) {
      const place = eggPlace(flight, game.ticks + progress);
      if (place !== null) {
        const egg = this.pools[flight.color].take();
        egg.position.copy(terrain.at(place));
        egg.position.y += LOW_HEIGHT + ARC_HEIGHT * place.arc;
      }
    }
    this.pools.red.finish();
    this.pools.green.finish();
  }
}
