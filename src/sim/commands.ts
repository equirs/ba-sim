import type { Tile } from "./tile";

/** A player input, applied on the tick after it is queued. */
export type Command = { readonly type: "walk"; readonly target: Tile } | { readonly type: "toggle-run" };
