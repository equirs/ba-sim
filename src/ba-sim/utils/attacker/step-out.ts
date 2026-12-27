import type { Command, CombatNpcView, AttackerApi } from "../../core/api";
import { sameTile, tile } from "../../core/tile";
import type { AttackSpots } from "./off-limits";

// how far from the npc the player steps after a claw spec
const STEP_OUT = 2;

// a walk to the tile 2 away from the npc, straight back from it or off the off-limits tiles, if the player can reach it
export function stepOut(a: AttackerApi, npc: CombatNpcView, spots: AttackSpots | undefined): Command[] {
  if (spots !== undefined) {
    const to = spots.stepOut(npc);
    return to === null || sameTile(to, a.me.position) ? [] : [a.clicks.walk(to)];
  }
  const { x, y } = a.me.position;
  const away = tile(x + STEP_OUT * Math.sign(x - npc.position.x), y + STEP_OUT * Math.sign(y - npc.position.y));
  const [landing] = a.previewLandings(a.clicks.walk(away));
  return !sameTile(away, a.me.position) && landing !== undefined ? [a.clicks.walk(away)] : [];
}
