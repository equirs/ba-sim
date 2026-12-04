import type { DisplayOptions } from "../../render/view";
import type { AttackStyle } from "../../sim/wave/calls";
import { ARROW_CALLS } from "../../sim/combat/attack";
import type { Game } from "../../sim/game";
import { callToTell, heardCall, isAttackStyle } from "../../sim/wave/horn-calls";
import { inventoryCall, type Arrow, type ItemKind } from "../../sim/items/items";
import type { Player } from "../../sim/player/player";
import type { Command } from "../../sim/commands/commands";

/** The display options that decide what the call highlights show. */
export type CallHighlightOptions = Pick<
  DisplayOptions,
  "highlightCalledFood" | "highlightCallOption" | "highlightAttackStyle" | "callAlwaysVisible"
>;

// BA Call Highlight's default color
const CALL_OPTION_COLOR = "#00ff00";

/** Returns the item to outline in the inventory and worn equipment: the called food, or the called arrows. */
export function calledItem(game: Game, player: Player, options: CallHighlightOptions): ItemKind | null {
  const heard = heardCall(game, player, options.callAlwaysVisible);
  if (heard === null) {
    return null;
  }
  if (isAttackStyle(heard)) {
    return options.highlightAttackStyle ? arrowFor(heard) : null;
  }
  return options.highlightCalledFood ? inventoryCall(heard) : null;
}

/** Returns the attack style the combat tab highlights, as BA Minigame does for the heard style. */
export function calledStyle(game: Game, player: Player, options: CallHighlightOptions): AttackStyle | null {
  const heard = options.highlightAttackStyle ? heardCall(game, player, options.callAlwaysVisible) : null;
  return heard !== null && isAttackStyle(heard) ? heard : null;
}

/**
 * Colors the Tell option of the call the role interface shows, as BA Call Highlight does. Views apply it as they draw, so
 * an open menu follows a call change.
 */
export function highlightCallOption<T extends { readonly command?: Command | null }>(
  options: readonly T[],
  game: Game,
  player: Player,
  highlight: CallHighlightOptions,
): T[] {
  const role = game.roleOf(player);
  if (!highlight.highlightCallOption || role === null) {
    return [...options];
  }
  const call = callToTell(game, role);
  return options.map((option) =>
    option.command?.type === "tell" && option.command.call === call
      ? { ...option, actionColor: CALL_OPTION_COLOR }
      : option,
  );
}

function arrowFor(style: AttackStyle): Arrow {
  return (Object.keys(ARROW_CALLS) as Arrow[]).find((arrow) => ARROW_CALLS[arrow] === style)!;
}
