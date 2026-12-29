import { BoxGeometry } from "three";
import { describe, expect, it } from "vitest";
import { testGame } from "../../../sim/test-game";
import type { SceneDump } from "../models/client-dump";
import { EGG_LAUNCHER_BASE_ID, EggLaunchers } from "./egg-launchers";
import { Terrain } from "./terrain";

const DUMP = {
  camera: { brightness: 0.6 },
  objects: [
    {
      id: EGG_LAUNCHER_BASE_ID,
      orientation: 0,
      model: {
        vertexX: [-35, 64, 0],
        vertexY: [0, 0, -100],
        vertexZ: [0, 0, 0],
        faces: [[0], [1], [2]],
        colors: [[100], [100], [-1]],
      },
    },
  ],
} as unknown as SceneDump;

function clickables(dump?: SceneDump) {
  const { game } = testGame();
  const launchers = new EggLaunchers({ eggLauncher: new BoxGeometry() }, {});
  launchers.useSceneDump(dump);
  launchers.update(game, Terrain.FLAT, 0);
  return { tiles: game.layout.eggLaunchers, clickables: launchers.clickables };
}

describe("EggLaunchers", () => {
  it("makes each launcher's base click as the launcher, after the launchers themselves", () => {
    const { tiles, clickables: found } = clickables(DUMP);
    expect(found.map(({ target }) => target)).toEqual([...tiles, ...tiles].map((tile) => ({ kind: "launcher", tile })));
    found.forEach(({ mesh }, i) => expect(mesh.position).toEqual(Terrain.FLAT.tileCenter(tiles[i % tiles.length]!)));
  });

  it("only has the launchers without a scene dump", () => {
    const { tiles, clickables: found } = clickables();
    expect(found).toHaveLength(tiles.length);
  });
});
