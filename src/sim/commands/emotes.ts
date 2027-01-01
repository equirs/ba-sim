/** The emotes the sim plays. */
export const PLAYED_EMOTES = ["skill-cape", "zombie-hand", "uri-transform"] as const;
export type EmoteName = (typeof PLAYED_EMOTES)[number];
