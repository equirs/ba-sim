import {
  ACCOUNT_TAB_SPRITES,
  COMBAT_SPRITES,
  EQUIPMENT_SPRITES,
  ORB_SPRITES,
  PRAYER_SPRITES,
  SKILL_SPRITES,
  BUILT_TAB_ICONS,
  SPRITES,
  TAB_ICONS,
} from "../sprites";
import { EMOTES } from "../tabs/emote-list";
import { playsEmote } from "../tabs/emotes-tab";
import { PRAYER_INFO } from "../tabs/prayer-list";
import { SPELLS } from "../tabs/spell-list";

/** An icon's stand-in: its text, empty for an icon the sim doesn't act on, and whether it shows lit or dimmed. */
export interface IconLabel {
  readonly text: string;
  readonly tone: "lit" | "dim" | "plain";
}

const TAB_NAMES = {
  top: ["Combat", "Skills", "Quests", "Inv", "Worn", "Pray", "Mag"],
  bottom: ["Clan", "Friends", "Acct", "Logout", "Options", "Emotes", "Music"],
} as const;

const NAMED_ICONS: Readonly<Record<number, string>> = {
  [SPRITES.logoutButton]: "X",
  [SPRITES.closeButton]: "X",
  [SPRITES.closeButtonHovered]: "X",
  [ORB_SPRITES.hitpoints]: "HP",
  [ORB_SPRITES.prayer]: "Pr",
  [ORB_SPRITES.walk]: "Walk",
  [ORB_SPRITES.run]: "Run",
  [ORB_SPRITES.spec]: "Sp",
  [PRAYER_SPRITES.points]: "Pr",
  [ACCOUNT_TAB_SPRITES.storeIcon]: "Store",
  [ACCOUNT_TAB_SPRITES.bondIcon]: "Bond",
  [ACCOUNT_TAB_SPRITES.inboxIcon]: "Inbox",
  [ACCOUNT_TAB_SPRITES.nameIcon]: "Name",
};

// the spells players use: alchemy on the healer horn, and a spell to hold a healer in place
const SPELL_LABELS: Readonly<Record<string, string>> = {
  "High Level Alchemy": "High Alch",
  "Low Level Alchemy": "Low Alch",
  "Wind Strike": "Wind Strike",
};

/** Returns each icon sprite's label, from the tables that name what it shows. */
export function iconLabels(): ReadonlyMap<number, IconLabel> {
  const labels = new Map<number, IconLabel>();
  const add = (id: number, text: string, tone: IconLabel["tone"] = "plain") => labels.set(id, { text, tone });
  // only what the sim acts on is labeled: built tabs, played emotes and a few spells, and no prayers
  const built = (id: number, text: string) => add(id, BUILT_TAB_ICONS.has(id) ? text : "");
  TAB_ICONS.top.forEach((id, i) => built(id, TAB_NAMES.top[i]!));
  TAB_ICONS.bottom.forEach((id, i) => built(id, TAB_NAMES.bottom[i]!));
  Object.entries(NAMED_ICONS).forEach(([id, text]) => add(Number(id), text));
  EMOTES.forEach(({ name, sprite }) => add(sprite, playsEmote(name) ? name : ""));
  Object.values(PRAYER_INFO).forEach(({ sprite }) => add(sprite, ""));
  for (const { name, icons } of SPELLS) {
    const text = SPELL_LABELS[name] ?? "";
    add(icons.on, text, "lit");
    add(icons.largeOn, text, "lit");
    add(icons.off, text, "dim");
    add(icons.largeOff, text, "dim");
  }
  // the combat tab writes each style's name under its icon
  Object.values(COMBAT_SPRITES).forEach((id) => add(id, ""));
  Object.entries(EQUIPMENT_SPRITES.empty).forEach(([slot, id]) => add(id, slot, "dim"));
  ["Stats", "Prices", "Death", "Follow"].forEach((text, i) => add(EQUIPMENT_SPRITES.buttonIcons[i]!, text));
  ACCOUNT_TAB_SPRITES.subTabIcons.forEach((id, i) => add(id, ["Acct", "Comm", "Links"][i]!));
  Object.entries(SKILL_SPRITES).forEach(([skill, id]) => add(id, skill.slice(0, 3)));
  return labels;
}
