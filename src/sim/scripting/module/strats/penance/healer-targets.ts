import type { HealerView, PlayerApi, Role, Tile } from "../../core/api";
import { sameTile } from "../../core/tile";

/** Returns whether the healer is lured onto the player standing on the tile. */
export function luredOnto({ target }: HealerView, at: Tile): boolean {
  return target?.kind === "player" && sameTile(target.position, at);
}

/** Returns whether the healer is lured onto the player. */
export function followsMe(p: PlayerApi, healer: HealerView): boolean {
  return luredOnto(healer, p.me.position);
}

/** Returns whether the healer is lured onto a teammate in the role. */
export function luredOntoRole(p: PlayerApi, healer: HealerView, role: Role): boolean {
  return p.game.players(role).some(({ position }) => luredOnto(healer, position));
}
