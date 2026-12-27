import type { ChatChannel, ChatMessageView, PlayerApi, Role } from "../../core/api";

/**
 * The healer player's friends chat call for the main to extend the call with Nuff's certificate.
 *
 * @category Chat calls
 */
export const NUFF_CALL = "nuff";

/**
 * Which messages a chat call read takes, by the sender's role, by the player or not, the channel, or their age.
 *
 * @category Chat calls
 */
export interface ChatFrom {
  readonly role?: Role;
  /** Only the player's own messages when true, or only teammates' when false. */
  readonly mine?: boolean;
  readonly channel?: ChatChannel;
  /** Only messages sent at most this many ticks ago. */
  readonly withinTicks?: number;
}

/**
 * Returns the messages that make the call, oldest first. A text call matches the whole message in any case, since chat
 * capitalizes the first letter.
 *
 * @example
 * ```ts
 * const rpCalls = chatCalls(d, "rp me", { mine: false, withinTicks: 10 });
 * ```
 *
 * @category Chat calls
 */
export function chatCalls(p: PlayerApi, call: string | RegExp, from: ChatFrom = {}): ChatMessageView[] {
  const lower = typeof call === "string" ? call.toLowerCase() : null;
  const matches = (text: string) => (lower === null ? (call as RegExp).test(text) : text.toLowerCase() === lower);
  return p.chatMessages.filter((message) => isFrom(p, message, from) && matches(message.text));
}

/**
 * Returns whether anyone made the call, like {@link chatCalls}.
 *
 * @category Chat calls
 */
export function heardChat(p: PlayerApi, call: string | RegExp, from: ChatFrom = {}): boolean {
  return chatCalls(p, call, from).length > 0;
}

/**
 * Returns the latest message that made the call, like {@link chatCalls}.
 *
 * @category Chat calls
 */
export function lastChat(p: PlayerApi, call: string | RegExp, from: ChatFrom = {}): ChatMessageView | undefined {
  return chatCalls(p, call, from).at(-1);
}

function isFrom(p: PlayerApi, message: ChatMessageView, { role, mine, channel, withinTicks }: ChatFrom): boolean {
  return (
    (role === undefined || message.role === role) &&
    (mine === undefined || (message.from === p.me.slot) === mine) &&
    (channel === undefined || message.channel === channel) &&
    (withinTicks === undefined || p.game.tick - message.tick <= withinTicks)
  );
}
