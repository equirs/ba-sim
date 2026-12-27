import { attackerScript, tile, type AttackerApi } from "ba-sim";
import { TICK, waveTick } from "ba-sim/utils/basics";
import { lastTypedTime } from "ba-sim/utils/calls";
import { outlivesPoison } from "ba-sim/utils/penance";
import { endWithLobbyWalk, holdWaveEndCheck } from "ba-sim/utils/wave-end";
import { badYolo, GOOD_YOLO_END, mainWestSpecs } from "ba-sim/presets";

// by the cannon, can see the trap and the 36s
const BY_THE_CANNON = tile(38, 31);

/**
 * Fight from far west, claw spec 30s and 36s fighters, then wait by the cannon.
 * Good yolo: wave ends on the 48.0 check, end it with movement. "bad" or a later end typed: force the check.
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

// a few ticks before the 48.0 check, look at healers to see if they'll make it
const READ_THE_HEALERS = 46.2;

// bad yolo, a later end was typed, or you can see healers that will live past 48.0
function endsLate(m: AttackerApi): boolean {
  const end = waveTick(GOOD_YOLO_END);
  const outlive = () => m.game.healers.some((healer) => outlivesPoison(healer, m.game.tick, end));
  return (
    badYolo(m) ||
    (lastTypedTime(m, "healer") ?? 0) > GOOD_YOLO_END ||
    (m.time >= READ_THE_HEALERS - TICK / 2 && outlive())
  );
}
