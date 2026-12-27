import type { HealerView, PlayerApi, Tile } from "../../core/api";
import { chebyshev } from "../../core/tile";
import { CANNON_RANGE, ZONE_SIZE } from "../../mechanics";
import { launcherDistance } from "./launcher-distance";

const zoneOf = (coordinate: number) => Math.floor(coordinate / ZONE_SIZE);

/**
 * Returns the healer that would currently be shot by the cannon: the nearest in range that isn't stunned. Ties go to
 * the westmost zone, the southmost zone, the first to enter its zone as far as the player saw, then the earliest spawn.
 *
 * @category Aiming
 */
export function launcherTarget(p: PlayerApi, launcher: Tile): HealerView | undefined {
  const distance = ({ position }: HealerView) => launcherDistance(position, launcher);
  const inRange = ({ position }: HealerView) => chebyshev(position, launcher) <= CANNON_RANGE;
  // the healers come in spawn order, which the sort keeps for full ties
  return p.game.healers
    .filter((healer) => !healer.dying && !healer.stunned && inRange(healer))
    .sort(
      (a, b) =>
        distance(a) - distance(b) ||
        zoneOf(a.position.x) - zoneOf(b.position.x) ||
        zoneOf(a.position.y) - zoneOf(b.position.y) ||
        a.zoneEnteredOn - b.zoneEnteredOn,
    )[0];
}
