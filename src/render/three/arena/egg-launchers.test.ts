import { BoxGeometry } from "three";
import { describe, expect, it } from "vitest";
import { testGame } from "../../../sim/test-game";
import { actorAlong } from "../../motion/interpolate";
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
  launchers.update(game, Terrain.FLAT, 0, actorAlong);
  return { tiles: game.layout.eggLaunchers, clickables: launchers.clickables };
}

describe("EggLaunchers", () => {
  it("operates the launchers from their bases, and only examines the NPCs on them", () => {
    const { tiles, clickables: found } = clickables(DUMP);
    expect(found.map(({ target }) => target)).toEqual(
      tiles.flatMap((tile) => [
        { kind: "launcher-npc", tile },
        { kind: "launcher", tile },
      ]),
    );
    found.forEach(({ mesh, target }, i) => {
      expect(mesh.geometry instanceof BoxGeometry).toBe(target.kind === "launcher-npc");
      expect(mesh.position).toEqual(Terrain.FLAT.tileCenter(tiles[Math.floor(i / 2)]!));
    });
  });

  it("takes clicks on the launchers without a scene dump", () => {
    const { tiles, clickables: found } = clickables();
    expect(found).toHaveLength(tiles.length);
    found.forEach(({ mesh }) => expect(mesh.geometry).toBeInstanceOf(BoxGeometry));
  });
});
