import type { PrayerName } from "../../sim/wave/prayers";

/** Each prayer's level, lit icon (param 1757) and tooltip description (param 1754), as the prayer tab shows them. */
export const PRAYER_INFO: Readonly<Record<PrayerName, { level: number; sprite: number; description: string }>> = {
  "Thick Skin": { level: 1, sprite: 115, description: "Increases your defence by 5%.<br>(Drain: 1pt per 36s)" },
  "Burst of Strength": { level: 4, sprite: 116, description: "Increases your strength by 5%.<br>(Drain: 1pt per 36s)" },
  "Clarity of Thought": { level: 7, sprite: 117, description: "Increases your attack by 5%.<br>(Drain: 1pt per 36s)" },
  "Sharp Eye": { level: 8, sprite: 133, description: "Increases your Ranging by 5%.<br>(Drain: 1pt per 36s)" },
  "Mystic Will": {
    level: 9,
    sprite: 134,
    description: "Increases your magical attack and defence by 5%.<br>(Drain: 1pt per 36s)",
  },
  "Rock Skin": { level: 10, sprite: 118, description: "Increases your defence by 10%.<br>(Drain: 1pt per 6s)" },
  "Superhuman Strength": {
    level: 13,
    sprite: 119,
    description: "Increases your strength by 10%.<br>(Drain: 1pt per 6s)",
  },
  "Improved Reflexes": { level: 16, sprite: 120, description: "Increases your attack by 10%.<br>(Drain: 1pt per 6s)" },
  "Rapid Restore": {
    level: 19,
    sprite: 121,
    description: "2x restore rate for all stats<br>except Hitpoints and Prayer.<br>(Drain: 1pt per 36s)",
  },
  "Rapid Heal": {
    level: 22,
    sprite: 122,
    description: "2x restore rate for<br>Hitpoints stat.<br>(Drain: 1pt per 18s)",
  },
  "Protect Item": { level: 25, sprite: 123, description: "Keep 1 extra item if you die.<br>(Drain: 1pt per 18s)" },
  "Hawk Eye": { level: 26, sprite: 502, description: "Increases your Ranging by 10%.<br>(Drain: 1pt per 6s)" },
  "Mystic Lore": {
    level: 27,
    sprite: 503,
    description:
      "Increases your magical attack and defence by 10%, also increases your magic strength by 1%.<br>(Drain: 1pt per 6s)",
  },
  "Steel Skin": { level: 28, sprite: 124, description: "Increases your defence by 15%.<br>(Drain: 1pt per 3s)" },
  "Ultimate Strength": {
    level: 31,
    sprite: 125,
    description: "Increases your strength by 15%.<br>(Drain: 1pt per 3s)",
  },
  "Incredible Reflexes": {
    level: 34,
    sprite: 126,
    description: "Increases your attack by 15%.<br>(Drain: 1pt per 3s)",
  },
  "Protect from Magic": {
    level: 37,
    sprite: 127,
    description: "Protection from magical attacks.<br>(Drain: 1pt per 3s)",
  },
  "Protect from Missiles": {
    level: 40,
    sprite: 128,
    description: "Protection from ranged attacks.<br>(Drain: 1pt per 3s)",
  },
  "Protect from Melee": {
    level: 43,
    sprite: 129,
    description: "Protection from close attacks.<br>(Drain: 1pt per 3s)",
  },
  Deadeye: {
    level: 62,
    sprite: 1422,
    description:
      "Increases your ranged attack by 18%, your damage by 18%, and your defence by 5%.<br>(Drain: 1pt per 3s)",
  },
  "Mystic Vigour": {
    level: 63,
    sprite: 1423,
    description:
      "Increases your magical attack and defence by 18%, your magic strength by 3% and your defence by 5%.<br>(Drain: 1pt per 3s)",
  },
  Retribution: {
    level: 46,
    sprite: 131,
    description: "Inflicts damage to nearby<br>targets if you die.<br>(Drain: 1pt per 12s)",
  },
  Redemption: {
    level: 49,
    sprite: 130,
    description: "Heals you when damaged<br>and health falls<br>below 10%.<br>(Drain: 1pt per 6s)",
  },
  Smite: {
    level: 52,
    sprite: 132,
    description: "1/4 of damage dealt is<br>also removed from<br>opponent's Prayer.<br>(Drain: 1pt per 2s)",
  },
  Preserve: { level: 55, sprite: 947, description: "Boosted stats last 50% longer.<br>(Drain: 1pt per 18s)" },
  Chivalry: {
    level: 60,
    sprite: 945,
    description: "Increases your defence by 20%, strength by 18%, and attack by 15%.<br>(Drain: 1pt per 3s)",
  },
  Zeal: {
    level: 84,
    sprite: 8595,
    description: "Increases your defence by 25%, strength by 28%, and attack by 25%.<br>(Drain: 1pt per 1.5s)",
  },
  Rigour: {
    level: 74,
    sprite: 1420,
    description:
      "Increases your ranged attack by 20% and damage by 23%, and your defence by 25%.<br>(Drain: 1pt per 1.5s)",
  },
  Augury: {
    level: 77,
    sprite: 1421,
    description:
      "Increases your magical attack and defence by 25%, also increases your magic strength by 4% and your defence by 25%.<br>(Drain: 1pt per 1.5s)",
  },
};
