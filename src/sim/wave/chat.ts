import type { Command } from "../commands/commands";
import type { Game, GameMessage } from "../game";
import type { Player } from "../player/player";
import { RENDER_DISTANCE } from "../player/render-distance";
import { chebyshev } from "../tile";

/** A channel a player types in. The whole team is in one friends chat. */
export type ChatChannel = "public" | "friends";

/** The team's friends chat, which the chatbox names on each of its lines. */
export const FRIENDS_CHAT = "Ba Sim";

/** The longest message the client lets a player type. */
export const MAX_CHAT_LENGTH = 80;

// the client's prefix for a line typed to friends chat
const FRIENDS_PREFIX = "/";

/**
 * Says the text in the channel: public chat reaches the players in render range, and friends chat the whole team. The
 * game capitalizes the first letter, e.g. "t" shows as "T". Only a player's first message each tick goes out, since
 * nobody types two that fast.
 */
export function chat(game: Game, player: Player, channel: ChatChannel, text: string): void {
  const trimmed = text.trim().slice(0, MAX_CHAT_LENGTH);
  if (trimmed === "" || typedThisTick(game, player)) {
    return;
  }
  const said = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  const message: GameMessage = { tick: game.ticks, text: said, to: null, from: player, channel };
  if (channel === "public") {
    const nearby = game.participants
      .map((seat) => seat.player)
      .filter((other) => chebyshev(other.position, player.position) <= RENDER_DISTANCE);
    game.post({ ...message, nearby });
  } else {
    game.post(message);
  }
}

function typedThisTick({ messages, ticks }: Game, player: Player): boolean {
  return messages.some(({ tick, from, channel }) => tick === ticks && from === player && channel !== undefined);
}

/** Returns whether the viewer's chatbox shows the message. Others' horn calls and forced chat only show over their heads. */
export function showsInChatbox(message: GameMessage, viewer: Player): boolean {
  const { to, from, channel } = message;
  if (message.forced === true) {
    return from === viewer;
  }
  if (from === undefined) {
    return to === null || to === viewer;
  }
  if (channel === "friends" || from === viewer) {
    return true;
  }
  return channel === "public" && (message.nearby?.includes(viewer) ?? false);
}

/** Returns the chat command for a line typed in the chatbox, where a leading "/" sends the rest to friends chat. */
export function typedChat(line: string): Extract<Command, { type: "chat" }> | null {
  const friends = line.startsWith(FRIENDS_PREFIX);
  const text = (friends ? line.slice(FRIENDS_PREFIX.length) : line).trim();
  return text === "" ? null : { type: "chat", channel: friends ? "friends" : "public", text };
}
