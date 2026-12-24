import { teammateScript, tile, type CombatNpcView } from "ba-sim";
import { clawsBefore, fightCombatNpcs, takeArrows } from "ba-sim/utils/attacker";
import { runUpWest } from "ba-sim/utils/movement";
import { RUN_UP_WEST_START } from "ba-sim/tiles";

// beside the ranger spawn (18, 45), where a claw spec reaches it
const BY_THE_RANGER_SPAWN = tile(19, 45);
// the last two rangers, by spawn order, which the 2a claw specs, and their usual spawn times
const SPECCED_RANGERS = [5, 6];
const SPECCED_SPAWNS = [30.0, 36.0];

const isSpecced = ({ kind, id }: CombatNpcView) => kind === "ranger" && SPECCED_RANGERS.includes(id);

/**
 * Takes arrows, moves up beside the ranger spawn and kills rangers until the wave ends, helping with fighters when no
 * ranger is up. Claw specs the 30s and 36s rangers.
 */
export default teammateScript({
  id: "w3-eggless-2a",
  name: "Eggless 2a",
  role: "attacker",
  waves: [3],
  formats: ["DuoAtt"],
  *run(a) {
    a.keepCalling();
    yield* takeArrows(a, RUN_UP_WEST_START);
    yield* runUpWest(a, BY_THE_RANGER_SPAWN);
    yield* fightCombatNpcs(a, {
      prefer: "ranger",
      chase: true,
      home: BY_THE_RANGER_SPAWN,
      loadout: (npc) => (isSpecced(npc) ? "claws" : "bow"),
      spec: isSpecced,
      specFirst: true,
      ready: clawsBefore(a, SPECCED_SPAWNS),
    });
  },
});
