import { EMOTES } from "./tabs/emote-list";
import { PRAYER_INFO } from "./tabs/prayer-list";
import { isAlchemy, SPELLS } from "./tabs/spell-list";

// interface sprite ids in the game cache, which the GUI export writes as dev/cache-gui/sprite-<id>.png

export const SPRITES = {
  panelBackground: 897,
  transparentPanelBackground: 1040,
  tabBarTop: 1173,
  tabBarBottom: 1174,
  pillarLeft: 1175,
  pillarRight: 1176,
  selectedTab: 1030,
  selectedTopLeftTab: 1026,
  selectedTopRightTab: 1027,
  selectedBottomLeftTab: 1028,
  selectedBottomRightTab: 1029,
  modernTabStone: 1180,
  modernSelectedTab: 1181,
  logoutButton: 542,
  waveIcon: 765,
  listenIcon: 766,
  callIcon: 767,
  timerIcon: 771,
  collectorHornIcon: 770,
  minimapFrame: 1177,
  minimapMask: 1178,
  compassMask: 1179,
  compass: 169,
  chatBackground: 1017,
  chatTabBar: 1018,
  chatTab: 3051,
  chatTabHovered: 3052,
  chatTabSelected: 3053,
  chatTabSelectedHovered: 3054,
  reportButton: 3057,
  reportButtonHovered: 3058,
  blockHitsplat: 1358,
  othersBlockHitsplat: 1630,
  damageHitsplat: 1359,
  othersDamageHitsplat: 1631,
  poisonHitsplat: 1360,
  // hitsplat type 74's background
  burnHitsplat: 4767,
  healthBarFull: 2176,
  healthBarEmpty: 2177,
  closeButton: 537,
  closeButtonHovered: 538,
  radioOff: 8383,
  radioOn: 8384,
  swordDecorRight: 301,
  swordDecorLeft: 302,
} as const;

/** The chatbox scrollbar's parts, which the transparent chatbox draws in white. */
export const SCROLLBAR_SPRITES = {
  solid: { track: 792, thumbTop: 789, thumbMiddle: 790, thumbBottom: 791, up: 773, down: 788 },
  transparent: { track: 1190, thumbTop: 1187, thumbMiddle: 1188, thumbBottom: 1189, up: 1185, down: 1186 },
} as const;

/** The modern side panel's border parts, in each of the client's styles. */
export const PANEL_BORDER_SPRITES = {
  stone: {
    top: 820,
    left: 821,
    bottom: 822,
    right: 823,
    topLeft: 824,
    topRight: 825,
    bottomLeft: 826,
    bottomRight: 827,
  },
  steel: {
    top: 314,
    left: 172,
    bottom: 173,
    right: 315,
    topLeft: 310,
    topRight: 311,
    bottomLeft: 312,
    bottomRight: 313,
  },
} as const;

/** The Account Management tab's sub-tab pieces, their black overlays and icons, and its buttons' backing and icons. */
export const ACCOUNT_TAB_SPRITES = {
  subTabEdge: 2283,
  subTabMiddle: 2284,
  shadeEdge: 6329,
  shadeMiddle: 6330,
  subTabIcons: [2410, 2411, 2412],
  button: 1701,
  storeIcon: 1704,
  bondIcon: 1705,
  inboxIcon: 1706,
  nameIcon: 1707,
} as const;

/** The bank PIN pad's backing (script 228's tradebacking), divider, chest and coins, Exit backing and digit box. */
export const PIN_PAD_SPRITES = { backing: 297, divider: 2546, chest: 430, coins: 431, exit: 444, digit: 446 } as const;

/**
 * Sprites with several frames, which the GUI export writes as sprite-<id>-<frame>.png, by id and frame count. The
 * cross's frames are yellow, then red. The map dots are an item's, an NPC's, a player's and more.
 */
export const FRAMED_SPRITES = {
  cross: [299, 8],
  mapDots: [300, 7],
  mapMarker: [422, 4],
} as const;

/** The first of each state's nine filter button pieces, which run in order (client scripts 835 and 836). */
export const FILTER_BUTTON_SPRITES = { off: 1141, on: 1150 } as const;

/** The spellbook filter panel's stone border (client script 770). */
export const FILTER_BORDER_SPRITES = {
  top: 987,
  left: 988,
  bottom: 989,
  right: 990,
  topLeft: 991,
  topRight: 992,
  bottomLeft: 993,
  bottomRight: 994,
  rule: 995,
  ruleLeft: 996,
  ruleRight: 997,
} as const;

/** The worn equipment tab's slot frame, each empty slot's icon (enum 904), and the lines between slots. */
export const EQUIPMENT_SPRITES = {
  slotFrame: 170,
  empty: {
    head: 156,
    cape: 157,
    neck: 158,
    weapon: 159,
    body: 161,
    shield: 162,
    legs: 163,
    hands: 164,
    feet: 165,
    ring: 160,
    ammo: 166,
  },
  lineVertical: 172,
  lineHorizontal: 173,
  /** The footer buttons' icons, left to right. */
  buttonIcons: [675, 1090, 912, 1343],
} as const;
/** The first of a stone button's eight pieces: four corners, then the left, top, right and bottom edges (script 486). */
export const STONE_BUTTON_FIRST_SPRITE = 913;
/** The XP drops' skill icons (enum 255). */
export const SKILL_SPRITES = { attack: 197, strength: 198, defence: 199, ranged: 200, hitpoints: 203 } as const;
/** The minimap orbs' frames, globe fills and icons (interface 160 and its scripts). */
export const ORB_SPRITES = {
  frame: 1071,
  frameHovered: 1072,
  empty: 1059,
  hitpointsFill: 1060,
  poisonedHitpointsFill: 1061,
  prayerFill: 1063,
  walkFill: 1064,
  runFill: 1065,
  specFill: 1607,
  specLitFill: 1608,
  hitpoints: 1067,
  prayer: 1068,
  walk: 1069,
  run: 1070,
  spec: 1610,
} as const;
/** The XP drops orb off and on, and each hovered (script 1042). */
export const XP_ORB_SPRITES = { off: 1196, on: 1197, offHovered: 1198, onHovered: 1199 } as const;
/** The combat options tab's style icons and the spec bar's icon in its frame. */
export const COMBAT_SPRITES = {
  bowAccurate: 268,
  bowRapid: 269,
  bowLongrange: 270,
  clawsLunge: 277,
  clawsSlash: 278,
  clawsChop: 279,
  clawsBlock: 280,
  thrownAccurate: 263,
  thrownRapid: 264,
  thrownLongrange: 265,
  unarmedPunch: 247,
  unarmedKick: 248,
  unarmedBlock: 249,
  autoRetaliate: 1748,
} as const;
/** The prayer tab's lit glow (the standard book's, client script 547) and its prayer points icon. */
export const PRAYER_SPRITES = { glow: 4892, points: 651 } as const;
/**
 * The close buttons of the scrawled note (222.12, lit as 222.13), the stone tablet's overlay (748.15) and Nuff's
 * certificate's front (123.1, lit as 123.5) and back (424.1, lit as 424.2).
 */
export const CLOSE_BUTTON_SPRITES = {
  note: { off: 537, lit: 538 },
  tablet: { off: 535, lit: 536 },
  certificate: { off: 539, lit: 540 },
  back: { off: 541, lit: 542 },
} as const;

/** The side panel's tab icons, left to right: combat to magic on top, then clan chat to music below. */
export const TAB_ICONS = {
  top: [168, 898, 899, 900, 901, 902, 903],
  bottom: [904, 905, 1709, 907, 908, 909, 910],
} as const;

/** The icons of the tabs the sim has: combat, inventory, worn equipment, prayer, magic, account and emotes. Others draw greyed. */
export const BUILT_TAB_ICONS: ReadonlySet<number> = new Set([168, 900, 901, 902, 903, 909, 1709]);

/** The modern layout's bottom tab row, left to right. Its first stone has no icon, since logout moves to the minimap. */
export const MODERN_BOTTOM_TAB_ICONS = [null, 905, 1709, 904, 908, 909, 910] as const;

export const ALL_SPRITES: readonly number[] = [
  ...Object.values(SPRITES),
  ...TAB_ICONS.top,
  ...TAB_ICONS.bottom,
  ...Object.values(SCROLLBAR_SPRITES).flatMap((parts) => Object.values(parts)),
  ...Object.values(PANEL_BORDER_SPRITES).flatMap((parts) => Object.values(parts)),
  ...EMOTES.map((emote) => emote.sprite),
  ...Object.values(FILTER_BORDER_SPRITES),
  ...Object.values(FILTER_BUTTON_SPRITES).flatMap((first) => Array.from({ length: 9 }, (_, i) => first + i)),
  EQUIPMENT_SPRITES.slotFrame,
  ...Object.values(EQUIPMENT_SPRITES.empty),
  ...EQUIPMENT_SPRITES.buttonIcons,
  ...Array.from({ length: 8 }, (_, i) => STONE_BUTTON_FIRST_SPRITE + i),
  ...Object.values(COMBAT_SPRITES),
  ...Object.values(ORB_SPRITES),
  ...Object.values(XP_ORB_SPRITES),
  ...Object.values(PRAYER_SPRITES),
  ...Object.values(CLOSE_BUTTON_SPRITES).flatMap((button) => Object.values(button)),
  ...Object.values(PRAYER_INFO).map((prayer) => prayer.sprite),
  ...Object.values(SKILL_SPRITES),
  ...Object.values(ACCOUNT_TAB_SPRITES).flat(),
  ...Object.values(PIN_PAD_SPRITES),
  // the icons a spell can draw: the rest of the book is never castable, so its lit icons aren't exported
  ...SPELLS.flatMap((spell) =>
    !spell.needsRunes || isAlchemy(spell) ? Object.values(spell.icons) : [spell.icons.off, spell.icons.largeOff],
  ),
];
