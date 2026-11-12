/** What an Examine line looks at, which the client sends as an NPC, object or item examine. */
export type ExamineKind = "npc" | "object" | "item";

// examine texts by kind and name, e.g. "npc:Penance Runner"
const EXAMINE_TEXTS: Readonly<Record<string, string>> = {};

/** Returns the game's examine text for the thing, or a placeholder naming it while its text is unknown. */
export function examineText(kind: ExamineKind, name: string): string {
  return EXAMINE_TEXTS[`${kind}:${name}`] ?? `[examine ${kind}] ${name}`;
}
