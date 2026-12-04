/**
 * The prayer tab's prayers in its order (enum 4956 sorted by level), with every prayer unlocked. Unlocked alternates
 * take their base prayer's place: Deadeye for Eagle Eye, Mystic Vigour for Mystic Might and Zeal for Piety.
 */
export const PRAYERS = [
  "Thick Skin",
  "Burst of Strength",
  "Clarity of Thought",
  "Sharp Eye",
  "Mystic Will",
  "Rock Skin",
  "Superhuman Strength",
  "Improved Reflexes",
  "Rapid Restore",
  "Rapid Heal",
  "Protect Item",
  "Hawk Eye",
  "Mystic Lore",
  "Steel Skin",
  "Ultimate Strength",
  "Incredible Reflexes",
  "Protect from Magic",
  "Protect from Missiles",
  "Protect from Melee",
  "Deadeye",
  "Mystic Vigour",
  "Retribution",
  "Redemption",
  "Smite",
  "Preserve",
  "Chivalry",
  "Zeal",
  "Rigour",
  "Augury",
] as const;

export type PrayerName = (typeof PRAYERS)[number];
