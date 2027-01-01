import type { EggTarget } from "../cannon/egg-targets";
import type { Command, Target } from "../commands/commands";
import type { Game } from "../game";
import type { Player } from "../player/player";
import { itemName, targetLabel } from "./target-label";
import { at, subjectName } from "./wave-log";

type Click<T extends Command["type"]> = Extract<Command, { type: T }>;
type Describe<T extends Command["type"]> = (command: Click<T>, player: Player, game: Game) => string;

const inSlot = (player: Player, slot: number): string => {
  const item = player.inventory.slots[slot];
  return item ? itemName(item) : "an empty slot";
};
const onItem =
  (verb: string) =>
  ({ slot }: { readonly slot: number }, player: Player) =>
    `${verb} ${inSlot(player, slot)}`;

// clicks whose type alone doesn't say what they do
const TEXTS: { readonly [T in Command["type"]]?: Describe<T> } = {
  walk: ({ target, ctrl }) => `walk to ${at(target)}${ctrl === true ? " with ctrl" : ""}`,
  interact: ({ target, ctrl }, _player, game) => `${targetText(game, target)}${ctrl === true ? " with ctrl" : ""}`,
  drop: onItem("drop"),
  destroy: onItem("destroy"),
  "confirm-destroy": ({ yes }) => `${yes ? "Yes" : "No"} on the destroy confirm`,
  swap: ({ from, to }, player) => `move ${inSlot(player, from)} to slot ${to + 1}`,
  "use-item": ({ from, to }, player) => `use ${inSlot(player, from)} → ${inSlot(player, to)}`,
  alch: ({ spell, slot }, player) => `${spell} alch ${inSlot(player, slot)}`,
  fire: ({ egg, at: aim }) => `fire ${egg} → ${aim}`,
  wield: onItem("wield"),
  remove: ({ slot }) => `take off ${slot}`,
  "attack-style": ({ button }) => `attack style ${button + 1}`,
  tell: ({ call }) => `tell ${call.replaceAll("-", " ")}`,
  chat: ({ text }) => `type "${text}"`,
  emote: ({ emote }) => `${emote.replaceAll("-", " ")} emote`,
  read: onItem("read"),
  feel: onItem("feel"),
  drink: onItem("drink"),
  study: onItem("study"),
  preach: onItem("preach from"),
  scan: onItem("scan with"),
  "pet-rock": () => "interact with pet rock",
  "rock-option": ({ option }) => `pet rock ${option}`,
  "enter-pin": ({ pin }) => `enter PIN ${pin}`,
  prayer: ({ prayer }) => `prayer ${prayer.replaceAll("-", " ")}`,
  examine: ({ name }) => `examine ${name}`,
};

// the target's label, with an NPC's name in place of its kind and an item's tile
function targetText(game: Game, target: Target): string {
  const label = targetLabel(game, target);
  if (target.kind === "ground-item") {
    return `${label} at ${at(target.tile)}`;
  }
  const npc = npcOf(game, target);
  // the kind is the label's last word, e.g. "Attack fighter"
  return npc === undefined ? label : label.replace(/\S+$/, subjectName(game, npc));
}

function npcOf(game: Game, target: Target): EggTarget | undefined {
  const named =
    target.kind === "use"
      ? target.on
      : target.kind === "cast"
        ? target.npc
        : target.kind === "attack"
          ? { kind: target.npc, id: target.id }
          : target;
  switch (named.kind) {
    case "runner":
      return game.runners.byId(named.id);
    case "healer":
      return game.healers.list.find(({ id }) => id === named.id);
    case "fighter":
    case "ranger":
      return game.combat[named.kind].list.find(({ id }) => id === named.id);
    default:
      return undefined;
  }
}

/** Returns what the player's click does, e.g. "drop tofu", before it applies. */
export function commandText(game: Game, player: Player, command: Command): string {
  const describe = TEXTS[command.type] as Describe<Command["type"]> | undefined;
  return describe?.(command, player, game) ?? command.type.replaceAll("-", " ");
}
