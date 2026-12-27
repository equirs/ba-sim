import type { PlayerApi } from "../../core/api";
import { tile } from "../../core/tile";
import { heardChat } from "../../utils/calls/chat-calls";

const BAD_YOLO = "bad";
/** Wave end if second call is healer's spare food, and if it isn't. */
export const GOOD_YOLO_END = 48.0;
export const BAD_YOLO_END = 51.0;
/** Def and coll lure the 36s here, down the east side of the cannon to the healer. */
export const YOLO_LURE_SPOT = tile(40, 31);

/** Call that second call isn't your spare food. */
export function callBadYolo(h: PlayerApi): void {
  h.chat(BAD_YOLO);
}

/** Returns whether healer called a bad yolo. */
export function badYolo(p: PlayerApi): boolean {
  return heardChat(p, BAD_YOLO, { role: "healer" });
}
