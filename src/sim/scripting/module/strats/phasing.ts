import type { PlayerApi, Role, ScriptSteps, Tile } from "../core/api";
import { sameTile, tile } from "../core/tile";

const ROLES: readonly Role[] = ["attacker", "collector", "healer", "defender"];

/**
 * Returns a check, to call every tick, of whether a teammate has phased the player: walked off or run through the
 * player's tile while the player stood still, as the player sees it. Penance then walk through the player. It ends once
 * the player moves or a teammate stands on the tile again.
 */
export function phaseWatch(p: PlayerApi): () => boolean {
  let phased = false;
  let standing = p.me.position;
  let seen = new Map<number, Tile>();
  return () => {
    const others = ROLES.flatMap((role) => p.game.players(role)).filter(({ slot }) => slot !== p.me.slot);
    if (!sameTile(standing, p.me.position)) {
      phased = false;
      standing = p.me.position;
    }
    for (const { slot, position } of others) {
      const was = seen.get(slot);
      if (
        was !== undefined &&
        !sameTile(was, position) &&
        passedOver(was, position).some((t) => sameTile(t, standing))
      ) {
        phased = true;
      }
    }
    if (others.some(({ position }) => sameTile(position, standing))) {
      phased = false;
    }
    seen = new Map(others.map(({ slot, position }) => [slot, position]));
    return phased;
  };
}

// the tiles a move leaves: the start, and a run's first step, diagonal first
function passedOver(from: Tile, to: Tile): Tile[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const run = Math.max(Math.abs(dx), Math.abs(dy)) === 2;
  return run ? [from, tile(from.x + Math.sign(dx), from.y + Math.sign(dy))] : [from];
}

/**
 * Stands on the tile until done, and steps to the tile beside it and back whenever a teammate phases the player there,
 * so penance keep bumping into the player.
 */
export function* holdTile(p: PlayerApi, at: Tile, aside: Tile, done: () => boolean): ScriptSteps {
  const phased = phaseWatch(p);
  while (!done()) {
    // the watch sees every tick, so a teammate running through on the tick of arrival counts too
    const isPhased = phased();
    const on = sameTile(p.me.position, at);
    if (on && isPhased) {
      yield* p.send(p.clicks.walk(aside));
      yield* p.send(p.clicks.walk(at));
    } else if (!on && (p.me.destination === null || !sameTile(p.me.destination, at))) {
      yield* p.send(p.clicks.walk(at));
    } else {
      yield* p.wait();
    }
  }
}
