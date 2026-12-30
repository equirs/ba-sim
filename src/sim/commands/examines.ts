/** What an Examine line looks at, which the client sends as an NPC, object or item examine. */
export type ExamineKind = "npc" | "object" | "item";

// examine texts by kind and name
const EXAMINE_TEXTS: Readonly<Record<string, string>> = {
  "npc:Egg launcher": "An egg launcher.",
  "object:Egg launcher": "An egg launcher!",
  "object:Healer item machine": "Anyone playing Healer can get items from here.",
  "item:Poisoned tofu": "Some poisoned tofu.",
  "item:Poisoned worms": "Some poisoned worms.",
  "item:Poisoned meat": "A poisoned leg of meat.",
};

/** Returns the game's examine text for the thing, or a placeholder naming it while its text is unknown. */
export function examineText(kind: ExamineKind, name: string): string {
  return EXAMINE_TEXTS[`${kind}:${name}`] ?? `Examined ${kind} ${name}`;
}
