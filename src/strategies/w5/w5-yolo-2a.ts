import { attackerScript, tile } from "ba-sim";
import { EAST_SIDE_CANNON, shootLeftovers } from "ba-sim/utils/cannon";
import { secondWestSpecs } from "ba-sim/presets";

// 1 south of the east launcher, the only tile to shoot it from
const BY_THE_LAUNCHER = tile(40, 33);

/**
 * Fights from far west and claw specs the 30s and 36s rangers, then waits by the east cannon to shoot leftover penance
 * once the collector loads reds.
 */
export default attackerScript({
  id: "w5-yolo-2a",
  name: "Yolo 2a",
  role: "attacker",
  waves: [5],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* secondWestSpecs(a);
    yield* a.startWalking(BY_THE_LAUNCHER);
    yield* shootLeftovers(a, EAST_SIDE_CANNON);
  },
});
