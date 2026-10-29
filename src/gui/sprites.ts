// interface sprite ids in the game cache, which the GUI export writes as dev/cache-gui/sprite-<id>.png

export const SPRITES = {
  panelBackground: 897,
  tabBarTop: 1173,
  tabBarBottom: 1174,
  pillarLeft: 1175,
  pillarRight: 1176,
  selectedTab: 1030,
  waveIcon: 765,
  listenIcon: 766,
  callIcon: 767,
  timerIcon: 771,
} as const;

/** The click cross, whose frames the GUI export writes as sprite-<id>-<frame>.png. */
export const CROSS_SPRITE = 299;

/** The side panel's tab icons, left to right: combat to magic on top, then clan chat to music below. */
export const TAB_ICONS = {
  top: [168, 898, 899, 900, 901, 902, 903],
  bottom: [904, 905, 1709, 907, 908, 909, 910],
} as const;

export const ALL_SPRITES: readonly number[] = [...Object.values(SPRITES), ...TAB_ICONS.top, ...TAB_ICONS.bottom];
