import type { PlayerApi } from "../../core/api";
import { tile } from "../../core/tile";
import { heardChat } from "../calls/chat-calls";

const BAD_YOLO = "bad";
/** The wave end when the second call is the healer player's spare food, and when it isn't (user). */
export const GOOD_YOLO_END = 48.0;
export const BAD_YOLO_END = 51.0;
/** Where the defender and collector lure the 36s, down the cannon's east side to the healer player (user). */
export const YOLO_LURE_SPOT = tile(40, 31);

/** Calls that the second call isn't the healer player's spare food. */
export function callBadYolo(h: PlayerApi): void {
  h.chat(BAD_YOLO);
}

/** Returns whether the healer player called a bad yolo. */
export function badYolo(p: PlayerApi): boolean {
  return heardChat(p, BAD_YOLO, { role: "healer" });
}
