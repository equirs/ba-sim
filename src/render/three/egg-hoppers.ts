import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import { MAX_LOADED_EGGS, type Cannon } from "../../sim/cannon/cannon";
import type { Game } from "../../sim/game";
import { PALETTE } from "../palette";
import { animatedMesh, type CacheAnimations, type CacheModelName, type CacheModels } from "./cache-models";
import type { Clickable } from "./clickbox";
import type { Animator } from "./model-animations";
import type { Terrain } from "./terrain";

const TICK_SECONDS = 0.6;
const STAND_IN_HEIGHT = 1;
// the hopper's look for each value of varbit 3268, which picks objects 20264, 20265 and 20266 for multiloc 20267
const STATE_MODELS = ["emptyHopper", "partHopper", "fullHopper"] as const satisfies readonly CacheModelName[];

interface HopperMeshes {
  readonly states: readonly { readonly mesh: Mesh; readonly animator: Animator | null }[];
}

/** Draws the egg hoppers, which look empty, partly full or full by the launchers' shared eggs. */
export class EggHoppers {
  readonly group = new Group();
  clickables: readonly Clickable[] = [];
  private readonly hoppers: HopperMeshes[] = [];

  constructor(
    private readonly models: CacheModels,
    private readonly animations: CacheAnimations,
  ) {}

  update(game: Game, terrain: Terrain, progress: number): void {
    const { eggHoppers } = game.layout;
    while (this.hoppers.length < eggHoppers.length) {
      this.hoppers.push(this.create());
    }
    const state = hopperState(game.cannon);
    const seconds = (game.ticks + progress) * TICK_SECONDS;
    const clickables: Clickable[] = [];
    this.hoppers.forEach(({ states }, i) => {
      const tile = eggHoppers[i];
      states.forEach(({ mesh, animator }, shown) => {
        mesh.visible = tile !== undefined && (shown === state || states.length === 1);
        if (tile !== undefined && mesh.visible) {
          mesh.position.copy(terrain.tileCenter(tile));
          animator?.show({ clip: "stand", seconds, loop: true });
          clickables.push({ mesh, target: { kind: "egg-hopper", tile } });
        }
      });
    });
    this.clickables = clickables;
  }

  private create(): HopperMeshes {
    const models = STATE_MODELS.map((name) => this.models[name]);
    const states = models.every((model) => model !== undefined)
      ? models.map((model, i) => animatedMesh(model, this.animations[STATE_MODELS[i]!]))
      : [{ mesh: standIn(), animator: null }];
    states.forEach(({ mesh }) => this.group.add(mesh));
    return { states };
  }
}

/**
 * Returns varbit 3268's value for the eggs loaded: 0 for none, 2 for every color at its limit, else 1. Logs don't
 * show the varbit, so the limits for partly full and full are a guess.
 */
export function hopperState(cannon: Cannon): 0 | 1 | 2 {
  const counts = (["red", "green", "blue"] as const).map((color) => cannon.count(color));
  if (counts.every((count) => count === 0)) {
    return 0;
  }
  return counts.every((count) => count === MAX_LOADED_EGGS) ? 2 : 1;
}

function standIn(): Mesh {
  const geometry = new BoxGeometry(0.8, STAND_IN_HEIGHT, 0.8);
  geometry.translate(0, STAND_IN_HEIGHT / 2, 0);
  return new Mesh(geometry, new MeshLambertMaterial({ color: PALETTE.hopper }));
}
