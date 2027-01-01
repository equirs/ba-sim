import { clickPrayer, feelOrb, interact, playZombieHand, readItem, startWalk, useItemOnItem } from "./apply-command";
import { emptyBag } from "../cannon/egg-pickup";
import { shootEgg } from "../cannon/shoot";
import { chat } from "../wave/chat";
import { pickStyle, takeOff, toggleSpec, wield } from "../combat/wield";
import type { Command } from "./commands";
import { destroy, drop } from "../items/defender-actions";
import { answerDestroyConfirm } from "../items/destroy-confirm";
import type { EmoteName } from "./emotes";
import { examineText } from "./examines";
import type { Game } from "../game";
import { alch } from "../items/healer-actions";
import { tell } from "../wave/horn-calls";
import type { Player } from "../player/player";
import { drinkPotion } from "../items/potions";
import { closeRockDialog, interactWithRock, pickRockOption } from "../items/pet-rock";
import { openPinPad, submitPin } from "../items/bank-pin";
import { studyCertificate } from "../items/nuffs-certificate";

/** The player whose click applies, and whether they scroll, which lets their interfaces hold the wave. */
export interface Click {
  readonly game: Game;
  readonly player: Player;
  readonly scroller: boolean;
}

/** How the game reads one type of click. */
interface CommandRule<C extends Command> {
  /** Applies as the input is read, e.g. so drops land where the player stands, rather than on the player's turn. */
  readonly atOnce: boolean;
  /** Whether a free player's click closes their open interface. Stalls and reads open their own instead. */
  readonly closes: "always" | "unless-stall" | "never";
  /** Applies while the player is busy, e.g. with a stall. */
  readonly whileBusy?: true;
  /** Applies its effect along with the stall it starts, e.g. a shield's Wield. */
  readonly appliesWithStall?: true;
  /**
   * Drops the interaction the player is walking to but keeps the path, e.g. a horn call on the way to the dispenser
   * leaves the take unclicked. An attack stops too.
   */
  readonly dropsInteraction?: true;
  /** The click's effect, besides any stall it starts. */
  readonly apply?: (click: Click, command: C) => void;
}

type CommandRules = {
  readonly [T in Exclude<Command["type"], "emote">]: CommandRule<Extract<Command, { type: T }>>;
};

/** The rules for every type of click but emotes. */
const COMMAND_RULES: CommandRules = {
  walk: { atOnce: false, closes: "always", apply: ({ game, player }, command) => startWalk(game, player, command) },
  interact: { atOnce: false, closes: "always", apply: ({ game, player }, command) => interact(game, player, command) },
  drop: {
    atOnce: true,
    closes: "always",
    dropsInteraction: true,
    apply: ({ game, player }, { slot }) => drop(game, player, slot),
  },
  destroy: {
    atOnce: true,
    closes: "always",
    dropsInteraction: true,
    apply: ({ player }, { slot }) => destroy(player, slot),
  },
  "confirm-destroy": {
    atOnce: true,
    closes: "never",
    apply: ({ game, player }, { yes }) => answerDestroyConfirm(game, player, yes),
  },
  swap: {
    atOnce: true,
    closes: "never",
    dropsInteraction: true,
    apply: ({ player }, { from, to }) => player.inventory.swap(from, to),
  },
  "empty-bag": {
    atOnce: true,
    closes: "always",
    dropsInteraction: true,
    apply: ({ game, player }) => emptyBag(game, player),
  },
  "use-item": {
    atOnce: false,
    closes: "always",
    apply: ({ game, player }, command) => useItemOnItem(game, player, command),
  },
  alch: {
    atOnce: false,
    closes: "always",
    dropsInteraction: true,
    apply: ({ game, player }, command) => alch(game, player, command),
  },
  fire: { atOnce: false, closes: "never", apply: ({ game, player }, command) => shootEgg(game, player, command) },
  "close-launcher": { atOnce: false, closes: "never", apply: ({ player }) => (player.launcher = null) },
  // a shield's Wield stalls, which applies it at once like the other stall clicks
  wield: {
    atOnce: false,
    closes: "always",
    dropsInteraction: true,
    appliesWithStall: true,
    apply: ({ game, player }, { slot }) => wield(game, player, slot),
  },
  remove: {
    atOnce: false,
    closes: "always",
    apply: ({ game, player }, { slot }) => takeOff(game, player, slot),
  },
  "toggle-spec": { atOnce: false, closes: "never", apply: ({ player }) => toggleSpec(player) },
  "attack-style": { atOnce: false, closes: "never", apply: ({ player }, { button }) => pickStyle(player, button) },
  tell: {
    atOnce: false,
    closes: "always",
    dropsInteraction: true,
    apply: ({ game, player }, { call }) => tell(game, player, call),
  },
  chat: {
    atOnce: true,
    closes: "never",
    whileBusy: true,
    apply: ({ game, player }, { channel, text }) => chat(game, player, channel, text),
  },
  "toggle-run": { atOnce: false, closes: "never", whileBusy: true, apply: ({ player }) => player.toggleRun() },
  read: {
    atOnce: true,
    closes: "never",
    apply: ({ game, player, scroller }, { slot }) => readItem(game, player, slot, scroller),
  },
  feel: {
    atOnce: true,
    closes: "always",
    apply: ({ game, player }, { slot }) => feelOrb(game, player, slot),
  },
  drink: {
    atOnce: true,
    closes: "unless-stall",
    dropsInteraction: true,
    apply: ({ game, player }, { slot }) => drinkPotion(game, player, slot),
  },
  study: {
    atOnce: true,
    closes: "unless-stall",
    appliesWithStall: true,
    apply: ({ game, player }, { slot }) => studyCertificate(game, player, slot),
  },
  preach: { atOnce: true, closes: "unless-stall" },
  scan: { atOnce: true, closes: "unless-stall" },
  "pet-rock": {
    atOnce: true,
    closes: "never",
    apply: ({ game, player }, { slot }) => interactWithRock(game, player, slot),
  },
  "rock-option": {
    atOnce: true,
    closes: "never",
    apply: ({ game, player }, { option }) => pickRockOption(game, player, option),
  },
  continue: { atOnce: true, closes: "never", apply: ({ game, player }) => closeRockDialog(game, player) },
  "bond-pouch": { atOnce: true, closes: "always", apply: ({ game, player }) => openPinPad(game, player) },
  "enter-pin": {
    atOnce: true,
    closes: "never",
    appliesWithStall: true,
    apply: ({ game, player }) => submitPin(game, player),
  },
  "close-interface": { atOnce: true, closes: "always" },
  prayer: {
    atOnce: true,
    closes: "never",
    whileBusy: true,
    apply: ({ game, player }) => clickPrayer(game, player),
  },
  examine: {
    atOnce: false,
    closes: "never",
    whileBusy: true,
    apply: ({ game, player }, { kind, name }) => game.message(examineText(kind, name), player),
  },
};

const EMOTE_RULES: Readonly<Record<EmoteName, CommandRule<Command>>> = {
  "skill-cape": { atOnce: true, closes: "unless-stall" },
  "zombie-hand": { atOnce: false, closes: "always", apply: ({ game, player }) => playZombieHand(game, player) },
  "uri-transform": { atOnce: true, closes: "unless-stall" },
};

/** Returns the rule for the click's type, or for an emote, its own. */
export function ruleOf(command: Command): CommandRule<Command> {
  return command.type === "emote" ? EMOTE_RULES[command.emote] : (COMMAND_RULES[command.type] as CommandRule<Command>);
}

/**
 * Applies the click's effect. A click read at once drops the interaction on the player's turn instead, since a pending
 * action lands before the tick's clicks.
 */
export function applyCommand(click: Click, command: Command): void {
  const rule = ruleOf(command);
  if (rule.dropsInteraction === true) {
    click.player.redClickedOn = null;
    if (rule.atOnce) {
      click.player.dropsInteraction = true;
    } else {
      click.player.interaction = null;
    }
  }
  rule.apply?.(click, command);
}
