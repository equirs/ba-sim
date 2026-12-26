import { BoxGeometry, Group, Mesh, MeshLambertMaterial } from "three";
import type { Cannon } from "../../../sim/cannon/cannon";
import { HOPPER_CAP } from "../../../sim/scripting/module/mechanics";
import type { Game } from "../../../sim/game";
import { PALETTE } from "../../palette";
import { modelMesh, type CacheModelName, type CacheModels } from "../models/cache-models";
import type { Clickable } from "../clickbox";
import type { Terrain } from "./terrain";

const STAND_IN_HEIGHT = 1;
// the hopper's look for each value of varbit 3268, which picks objects 20264, 20265 and 20266 for multiloc 20267
const STATE_MODELS = ["emptyHopper", "partHopper", "fullHopper"] as const satisfies readonly CacheModelName[];

interface HopperMeshes {
  readonly states: readonly Mesh[];
}

/**
 * Draws the egg hoppers, which look empty, partly full or full by the launchers' shared eggs. The client animates the
 * multiloc with its own animation, and it has none.
 */
export class EggHoppers {
  readonly group = new Group();
  clickables: readonly Clickable[] = [];
  private readonly hoppers: HopperMeshes[] = [];

  constructor(private readonly models: CacheModels) {}

  update(game: Game, terrain: Terrain): void {
    const { eggHoppers } = game.layout;
    while (this.hoppers.length < eggHoppers.length) {
      this.hoppers.push(this.create());
    }
    const state = hopperState(game.cannon);
    const clickables: Clickable[] = [];
    this.hoppers.forEach(({ states }, i) => {
      const tile = eggHoppers[i];
      states.forEach((mesh, shown) => {
        mesh.visible = tile !== undefined && (shown === state || states.length === 1);
        if (tile !== undefined && mesh.visible) {
          mesh.position.copy(terrain.tileCenter(tile));
          clickables.push({ mesh, target: { kind: "egg-hopper", tile } });
        }
      });
    });
    this.clickables = clickables;
  }

  private create(): HopperMeshes {
    const models = STATE_MODELS.map((name) => this.models[name]);
    const states = models.every((model) => model !== undefined) ? models.map((model) => modelMesh(model)) : [standIn()];
    states.forEach((mesh) => this.group.add(mesh));
    return { states };
  }
}

/**
 * Returns varbit 3268's value for the eggs loaded: 0 for none, 2 for every color at its limit, else 1. The limits for
 * partly full and full are a guess.
 */
export function hopperState(cannon: Cannon): 0 | 1 | 2 {
  const counts = (["red", "green", "blue"] as const).map((color) => cannon.count(color));
  if (counts.every((count) => count === 0)) {
    return 0;
  }
  return counts.every((count) => count === HOPPER_CAP) ? 2 : 1;
}

function standIn(): Mesh {
  const geometry = new BoxGeometry(0.8, STAND_IN_HEIGHT, 0.8);
  geometry.translate(0, STAND_IN_HEIGHT / 2, 0);
  return new Mesh(geometry, new MeshLambertMaterial({ color: PALETTE.hopper }));
}
