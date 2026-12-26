import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { TICK, waveTick } from "ba-sim/utils/basics";
import { lastTypedTime } from "ba-sim/utils/calls";
import { outlivesPoison } from "ba-sim/utils/penance";
import { endWithLobbyWalk, holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { badYolo, GOOD_YOLO_END, mainWestSpecs } from "ba-sim/presets";

// by the cannon, in view of the trap and the 36s
const BY_THE_CANNON = tile(38, 31);
// a few ticks before the check at 48.0, when the healers in view show whether they die by then
const READ_THE_HEALERS = 46.2;

/**
 * Fights from far west and claw specs the 30s and 36s fighters, then waits by the cannon. After a good yolo the wave ends
 * on the check at 48.0 with the main walking into the lobby. After a "bad" call or a later typed end, holds that check
 * with forcing items until the last death.
 */
export default attackerScript({
  id: "w5-yolo-main",
  name: "Yolo main",
  role: "attacker",
  waves: [5],
  formats: ["DuoAtt"],
  *run(m) {
    m.keepCalling();
    yield* mainWestSpecs(m);
    yield* m.walkTo(BY_THE_CANNON);
    const waiting = m.waitUntil(() => endsLate(m), Infinity);
    yield* endWithLobbyWalk(m, waiting, { plannedEnd: GOOD_YOLO_END, holds: () => endsLate(m) });
    yield* holdWaveEndCheck(m, undefined, () => {
      const end = lastTypedTime(m, "healer");
      return end === null ? null : waveTick(end);
    });
  },
});

// Whether the wave outlasts the check at 48.0: on a bad yolo, a later typed end, or healers in view that live past it
function endsLate(m: AttackerApi): boolean {
  const end = waveTick(GOOD_YOLO_END);
  const outlive = () => m.game.healers.some((healer) => outlivesPoison(healer, m.game.tick, end));
  return (
    badYolo(m) ||
    (lastTypedTime(m, "healer") ?? 0) > GOOD_YOLO_END ||
    (m.time >= READ_THE_HEALERS - TICK / 2 && outlive())
  );
}
