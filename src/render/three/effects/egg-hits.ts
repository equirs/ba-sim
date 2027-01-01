import { type BufferGeometry, Group, type Mesh, Vector3 } from "three";
import { EGG_COLORS, type EggColor, type EggFlight } from "../../../sim/cannon/cannon";
import type { EggTarget } from "../../../sim/cannon/egg-targets";
import type { Game } from "../../../sim/game";
import type { CollisionMap } from "../../../sim/map/collision-map";
import type { Tile } from "../../../sim/tile";
import type { Terrain } from "../arena/terrain";
import { flightCycles } from "../../motion/egg-flights";
import { latestGraphicOn } from "../../motion/npc-graphics";
import { tileOf } from "../coordinates";
import type { CacheAnimations, CacheModelName, CacheModels } from "../models/cache-models";
import type { Animator } from "../models/model-animations";
import { Pool } from "../pool";
import { spotAnimMesh } from "./spray-puffs";

const CYCLES_PER_TICK = 30;
const CYCLE_SECONDS = 0.02;
const FINE = 128;
// the graphics an egg plays as its flight ends: green's (876) and blue's smoke (974) on the target. A healer hit by a
// red egg shows none, so red's mushroom cloud is near its tile (see `cloudTile`)
const HIT_MODELS = { red: "redEggHit", green: "greenEggHit", blue: "blueEggHit" } as const satisfies Record<
  EggColor,
  CacheModelName
>;
// spot anim heights in tiles; red's is a stand-in
const HIT_HEIGHTS: Record<EggColor, number> = { red: 0, green: 60 / FINE, blue: 60 / FINE };
const BIRDS_HEIGHT = 160 / FINE;

/** Draws the graphic each egg plays on its target as it reaches it, and the birds over each stunned npc. */
export class EggHits {
  readonly group = new Group();
  private readonly pools: Partial<Record<EggColor, Pool<Mesh>>> = {};
  private readonly birds: Pool<Mesh> | undefined;
  private readonly animators = new WeakMap<Mesh, Animator>();
  // where each red egg's cloud stays, once it shows
  private readonly clouds = new WeakMap<EggFlight, Vector3>();

  constructor(
    models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {
    for (const color of EGG_COLORS) {
      const model = models[HIT_MODELS[color]];
      if (model !== undefined) {
        this.pools[color] = new Pool(this.group, () => this.create(model, HIT_MODELS[color]));
      }
    }
    const { stunBirds } = models;
    this.birds = stunBirds === undefined ? undefined : new Pool(this.group, () => this.create(stunBirds, "stunBirds"));
  }

  /** Shows the graphics playing now on the npcs' models drawn this frame. */
  update(game: Game, progress: number, bodies: ReadonlyMap<EggTarget, Mesh>, terrain: Terrain): void {
    const now = (game.ticks + progress) * CYCLES_PER_TICK;
    const clouds = this.latestClouds(game, bodies, terrain, now);
    for (const shot of game.cannon.shots) {
      const pool = this.pools[shot.color];
      const cycles = now - flightCycles(shot).end;
      const replaced = shot.color !== "red" && latestGraphicOn(shot.target, game.cannon.shots) !== shot.firedOn;
      if (replaced) {
        continue;
      }
      const at = shot.color === "red" ? clouds.get(shot) : bodies.get(shot.target);
      const hit = pool && this.show(pool, HIT_MODELS[shot.color], at, cycles);
      hit?.position.setY(hit.position.y + HIT_HEIGHTS[shot.color]);
    }
    if (this.birds !== undefined) {
      for (const [npc, body] of bodies) {
        const { landedOn } = npc.stun;
        const birds =
          landedOn < 0 || latestGraphicOn(npc, game.cannon.shots) !== landedOn
            ? null
            : this.show(this.birds, "stunBirds", body, now - landedOn * CYCLES_PER_TICK);
        birds?.position.setY(birds.position.y + BIRDS_HEIGHT);
      }
      this.birds.finish();
    }
    Object.values(this.pools).forEach((pool) => pool.finish());
  }

  // Where the red eggs' clouds play: on each tile only the latest started one, since a new cloud replaces the one
  // playing on its tile
  private latestClouds(
    game: Game,
    bodies: ReadonlyMap<EggTarget, Mesh>,
    terrain: Terrain,
    now: number,
  ): Map<EggFlight, Vector3> {
    const byTile = new Map<string, { shot: EggFlight; at: Vector3; cycles: number }>();
    for (const shot of game.cannon.shots.filter(({ color }) => color === "red")) {
      const cycles = now - flightCycles(shot).end;
      const at = this.cloudAt(shot, bodies, cycles, (landing) => terrain.tileCenter(cloudTile(game.map, landing)));
      if (at === undefined || cycles < 0) {
        continue;
      }
      const { x, y } = tileOf(at);
      const key = `${x},${y}`;
      const playing = byTile.get(key);
      if (playing === undefined || cycles < playing.cycles) {
        byTile.set(key, { shot, at, cycles });
      }
    }
    return new Map([...byTile.values()].map(({ shot, at }) => [shot, at]));
  }

  // where the cloud plays from the tile under the target as it starts, kept after the target moves or dies
  private cloudAt(
    shot: EggFlight,
    bodies: ReadonlyMap<EggTarget, Mesh>,
    cycles: number,
    place: (landing: Tile) => Vector3,
  ): Vector3 | undefined {
    const body = bodies.get(shot.target);
    if (!this.clouds.has(shot) && cycles >= 0 && body?.visible === true) {
      this.clouds.set(shot, place(tileOf(body.position)));
    }
    return this.clouds.get(shot);
  }

  // takes a mesh playing the model's clip `cycles` in on the body or at the point, or returns null outside the clip
  private show(pool: Pool<Mesh>, name: CacheModelName, at: Mesh | Vector3 | undefined, cycles: number): Mesh | null {
    const clip = this.animations[name]?.clips.play;
    const seconds = cycles * CYCLE_SECONDS;
    const visible = at instanceof Vector3 || at?.visible === true;
    if (clip === undefined || at === undefined || !visible || seconds < 0 || seconds >= clip.seconds) {
      return null;
    }
    const mesh = pool.take();
    mesh.position.copy(at instanceof Vector3 ? at : at.position);
    mesh.rotation.y = at instanceof Vector3 ? 0 : at.rotation.y;
    this.animators.get(mesh)?.show({ clip: "play", seconds, loop: false });
    return mesh;
  }

  private create(model: BufferGeometry, name: CacheModelName): Mesh {
    const { mesh, animator } = spotAnimMesh(model, this.animations[name]);
    if (animator !== null) {
      this.animators.set(mesh, animator);
    }
    return mesh;
  }
}

// The cloud is a 3x3 scenery object (20246, model 20727 on seq 5422) whose model draws at its middle tile. It centers
// on the landing tile when its 3x3 is free, else it shifts to the nearest 3x3 over the landing that is (NE on the
// cannon platforms, 1 west beside the west one). Ties go west, then south, which is a guess.
function cloudTile(map: CollisionMap, landing: Tile): Tile {
  const fits = (middle: Tile) =>
    OFFSETS.every((dx) => OFFSETS.every((dy) => map.isWalkable({ x: middle.x + dx, y: middle.y + dy })));
  const steps = (t: Tile) => Math.abs(t.x - landing.x) + Math.abs(t.y - landing.y);
  const middles = OFFSETS.flatMap((dx) => OFFSETS.map((dy) => ({ x: landing.x + dx, y: landing.y + dy })));
  return middles.sort((p, q) => steps(p) - steps(q)).find(fits) ?? landing;
}

const OFFSETS = [-1, 0, 1];
