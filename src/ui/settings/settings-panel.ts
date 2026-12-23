import type { ChunkLines } from "../../render/chunk-lines";
import { parseLoadouts } from "../../sim/player/attacker-loadout";
import type {
  ClientLayout,
  DisplayOptions,
  NpcLabel,
  NpcAttackOptions,
  OpponentHitpointsStyle,
  HideOrbs,
} from "../../render/view";
import type { ViewSwitch } from "../../render/view-switch";
import type { Timeline } from "../../timeline";
import type { GameOptions } from "../../sim/game-options";
import type { HealerRoam } from "../../sim/penance/healers/healer-control";
import type { PidOrder } from "../../sim/player/pid";
import type { ScrollOrder, Seat } from "../../sim/player/scroll-order";
import type { Team } from "../../sim/scripting/scripted-game";
import type { TeamSpec } from "../../scripts/team-spec";
import { DEFAULT_CAMERA_OPTIONS } from "../../render/camera-options";
import { DEFAULT_DRAG_DELAY } from "../input/anti-drag";
import { required } from "../dom";
import { bindCallTabs, readForcedCalls } from "../setup/forced-calls";
import { parseHealerLures } from "../plugins/healer-lures";
import { isPluginOn, pluginSwitches } from "../plugins/plugin-switches";
import { waveRestarter } from "../setup/wave-restart";

// a runner without free movements, when listing each runner's
const NONE = "-";
const OPAQUE = 255;

// the display options by the checkbox that sets each
const DISPLAY_TOGGLES = {
  "flat-client-gui": "flatClientGui",
  "defender-food": "labelDefenderFood",
  "collector-eggs": "labelCollectorEggs",
  "label-single-items": "labelSingleItems",
  "called-food": "highlightCalledFood",
  "call-highlight": "highlightCallOption",
  "attack-style-highlight": "highlightAttackStyle",
  "runner-state": "showRunnerState",
  "runner-target-lines": "showRunnerTargetLines",
  "poison-counts": "showPoisonCounts",
  "healer-death-times": "showHealerDeathTimes",
  "healer-menu-info": "showHealerMenuInfo",
  "healer-codes": "showHealerCodes",
  "color-healer-codes": "colorHealerCodes",
  "damaged-traps": "outlineDamagedTraps",
  "wave-timer": "showWaveTimer",
  "message-times": "showMessageTimes",
  "low-alch-first": "lowAlchFirst",
  "swap-collector-defensive": "swapCollectorDefensive",
  "swap-bag-empty": "swapBagEmpty",
  "swap-nuffs-study": "swapNuffsStudy",
  "swap-book-preach": "swapBookPreach",
  "plugin-ba-sim": "showMarkedLos",
  "hopper-eggs": "showHopperEggs",
  "bag-eggs": "showBagEggs",
  "cannon-shot-ticks": "showCannonShotTicks",
  "stall-end-time": "showStallEndTime",
  "hide-hitpoints-orb": "hideHitpointsOrb",
  "hide-prayer-orb": "hidePrayerOrb",
  "hide-run-orb": "hideRunOrb",
  "hide-spec-orb": "hideSpecOrb",
  "hide-xp-orb": "hideXpOrb",
  "called-egg": "highlightCalledEgg",
  "collapse-ground-items": "collapseGroundItems",
  "plugin-ground-markers": "showGroundMarkers",
  "npc-true-tiles": "showNpcTrueTiles",
  "invert-yaw": "invertYaw",
  "invert-pitch": "invertPitch",
  "expand-inner-zoom": "expandInnerZoom",
  "expand-pitch": "expandPitch",
  "transparent-chatbox": "transparentChatbox",
  "click-through-chatbox": "clickThroughChatbox",
  "scroll-chat-with-wheel": "scrollChatWithWheel",
  "transparent-side-panel": "transparentSidePanel",
  "steel-panel-border": "steelPanelBorder",
  "chat-scrollbar-left": "chatScrollbarLeft",
  "mouse-tooltips": "mouseTooltips",
  "call-always-visible": "callAlwaysVisible",
  "ctrl-click-run": "ctrlClickRun",
  "hide-dead-npcs": "hideDeadNpcs",
  "show-out-of-render": "showOutOfRender",
  "fade-out-of-render": "fadeOutOfRender",
  "plugin-attack-timer": "showAttackTimer",
  "attack-timer-lost-ticks": "showLostAttackTicks",
  "plugin-opponent-info": "showOpponentInfo",
  "plugin-anti-drag": "antiDrag",
  "drag-on-shift-only": "dragOnShiftOnly",
  "drag-disable-on-ctrl": "dragDisableOnCtrl",
  "plugin-xp-drop": "showXpDrops",
  "xp-drop-damage": "showXpDropDamage",
} as const satisfies Record<string, keyof DisplayOptions>;

export interface SettingsTargets {
  readonly display: DisplayOptions;
  readonly views: ViewSwitch;
  readonly selectedTeam: () => Team;
  /** Returns the same team as plain data, which a worker plays out. */
  readonly selectedTeamSpec: () => TeamSpec;
  /** Returns the seat you play in the scroll order. */
  readonly selectedSeat: (order: ScrollOrder) => Seat;
}

/**
 * Binds the wave settings, which apply on restart, and the view and overlay options, which apply at once. A restart with
 * a preset picked plays the wave with it first, off the page's thread, so the timeline can scrub through the whole wave
 * once it's done. The settings restored
 * from the last visit start a wave at once. Ctrl+Enter restarts from anywhere on the page. Returns the restart.
 */
export function bindSettings(
  root: HTMLElement,
  timeline: Timeline,
  targets: SettingsTargets,
  onRestart: () => void,
): () => Promise<void> {
  const { display, views } = targets;
  const threeD = required<HTMLInputElement>(root, "[data-setting=three-d]");
  const steelBorder = required<HTMLInputElement>(root, "[data-setting=steel-panel-border]").closest("label")!;
  const fields = displayFields(root);
  const toggles = Object.entries(DISPLAY_TOGGLES).map(([setting, option]) => ({
    input: required<HTMLInputElement>(root, `[data-setting=${setting}]`),
    option,
  }));
  const switches = pluginSwitches(root);
  const syncView = () => {
    views.showThreeD(threeD.checked).catch((error: unknown) => {
      // e.g. a browser without WebGL
      console.error("The 3D view failed to start", error);
      threeD.checked = false;
    });
    switches.forEach(syncPluginSettings);
    for (const { input, option } of toggles) {
      // a switched-off plugin's settings keep their checks, but don't apply
      display[option] = input.checked && !input.matches(":disabled");
    }
    fields.sync(display);
    // the steel border is the modern layout's alone
    steelBorder.hidden = display.clientLayout !== "modern";
  };
  const inputs = new Set([threeD, ...fields.inputs, ...switches, ...toggles.map((toggle) => toggle.input)]);
  for (const input of inputs) {
    // a text area fires change only on blur, so the healer code overlay would lag behind typing
    input.addEventListener(input instanceof HTMLTextAreaElement ? "input" : "change", syncView);
  }
  syncView();
  bindCallTabs(root);
  return bindRestart(root, timeline, targets, onRestart);
}

// binds the restart buttons and Ctrl+Enter, restarts once, and returns the restart
function bindRestart(
  root: HTMLElement,
  timeline: Timeline,
  { selectedTeam, selectedTeamSpec, selectedSeat }: SettingsTargets,
  onRestart: () => void,
): () => Promise<void> {
  const movements = required<HTMLInputElement>(root, "[data-setting=movements]");
  const movementsHint = movements.placeholder;
  const syncSeedReuse = bindSeedReuse(root);
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-setting=restart]")];
  const restartWave = waveRestarter(buttons, timeline);
  const restart = async () => {
    const options = readOptions(root);
    const team = selectedTeam();
    const seat = selectedSeat(team.scrollOrder ?? "AAHCD");
    const restarted = await restartWave({ options, team, spec: selectedTeamSpec(), seat });
    if (restarted === null) {
      return;
    }
    const { recording } = restarted;
    // a played-out wave shows the movements it rolled, so they can be typed back in
    movements.placeholder =
      recording?.allRunnersDead && options.spawnRunners
        ? `rolled ${formatMovements(recording.runnerMovements)}`
        : movementsHint;
    syncSeedReuse();
    onRestart();
  };
  for (const button of buttons) {
    button.addEventListener("click", () => void restart());
  }
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey && event.key === "Enter" && !event.repeat) {
      event.preventDefault();
      void restart();
    }
  });
  void restart();
  return restart;
}

// the display options set by a field's value rather than a checkbox. A switched-off plugin's fields, or a blank number,
// give the default.
function displayFields(root: HTMLElement): {
  readonly inputs: readonly (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[];
  readonly sync: (display: DisplayOptions) => void;
} {
  const losColor = required<HTMLInputElement>(root, "[data-setting=los-color]");
  const clientLayout = required<HTMLSelectElement>(root, "[data-setting=client-layout]");
  const npcAttackOptions = required<HTMLSelectElement>(root, "[data-setting=npc-attack-options]");
  const healerLabel = required<HTMLSelectElement>(root, "[data-setting=healer-label]");
  const combatLabel = required<HTMLSelectElement>(root, "[data-setting=combat-label]");
  const chunkLines = required<HTMLSelectElement>(root, "[data-setting=chunk-lines]");
  const hideOrbs = required<HTMLSelectElement>(root, "[data-setting=hide-orbs]");
  const hitpointsStyle = required<HTMLSelectElement>(root, "[data-setting=opponent-hp-style]");
  const cameraSpeed = required<HTMLInputElement>(root, "[data-setting=camera-speed]");
  const zoomSpeed = required<HTMLInputElement>(root, "[data-setting=zoom-speed]");
  const menuAlpha = required<HTMLInputElement>(root, "[data-setting=menu-alpha]");
  const dragDelay = required<HTMLInputElement>(root, "[data-setting=drag-delay]");
  const ping = required<HTMLInputElement>(root, "[data-setting=ping]");
  const healerCode = required<HTMLTextAreaElement>(root, "[data-setting=healer-code]");
  return {
    inputs: [
      ...[losColor, clientLayout, npcAttackOptions, healerLabel, combatLabel, chunkLines, hideOrbs, hitpointsStyle],
      ...[cameraSpeed, zoomSpeed, menuAlpha, dragDelay, ping, healerCode],
    ],
    sync: (display) => {
      display.losColor = losColor.value;
      display.clientLayout = clientLayout.value as ClientLayout;
      display.npcAttackOptions = npcAttackOptions.value as NpcAttackOptions;
      display.healerLabel = healerLabel.matches(":disabled") ? "none" : (healerLabel.value as NpcLabel);
      display.combatLabel = combatLabel.matches(":disabled") ? "none" : (combatLabel.value as NpcLabel);
      display.chunkLines = chunkLines.matches(":disabled") ? "never" : (chunkLines.value as ChunkLines);
      display.hideOrbs = hideOrbs.matches(":disabled") ? "none" : (hideOrbs.value as HideOrbs);
      display.opponentHitpointsStyle = hitpointsStyle.value as OpponentHitpointsStyle;
      display.cameraSpeed = numberSetting(cameraSpeed, DEFAULT_CAMERA_OPTIONS.cameraSpeed);
      display.zoomSpeed = numberSetting(zoomSpeed, DEFAULT_CAMERA_OPTIONS.zoomSpeed);
      display.menuAlpha = Math.min(Math.max(numberSetting(menuAlpha, OPAQUE), 0), OPAQUE);
      display.dragDelay = Math.max(numberSetting(dragDelay, DEFAULT_DRAG_DELAY), 0);
      display.ping = Math.min(Math.max(numberSetting(ping, DEFAULT_PING), 0), MAX_PING);
      display.healerCodeText = healerCode.value;
    },
  };
}

const DEFAULT_PING = 20;
const MAX_PING = 200;

function numberSetting(input: HTMLInputElement, fallback: number): number {
  const value = input.valueAsNumber;
  return input.matches(":disabled") || !Number.isFinite(value) ? fallback : value;
}

// a disabled checkbox's check doesn't apply, e.g. the bones kit's without a defender script that uses it
function checkedIfEnabled(input: HTMLInputElement): boolean {
  return input.checked && !input.disabled;
}

function syncPluginSettings(pluginSwitch: HTMLInputElement): void {
  const settings = pluginSwitch.closest(".plugin")?.querySelector("fieldset");
  if (settings) {
    settings.disabled = !isPluginOn(pluginSwitch);
  }
}

export function readOptions(root: HTMLElement): GameOptions {
  return {
    wave: Number(required<HTMLSelectElement>(root, "[data-setting=wave]").value),
    seed: readSeed(required<HTMLInputElement>(root, "[data-setting=seed]")),
    hammerEquipped: required<HTMLInputElement>(root, "[data-setting=hammer]").checked,
    bonesKit: checkedIfEnabled(required<HTMLInputElement>(root, "[data-setting=bones-kit]")),
    ...attackerLoadouts(required<HTMLInputElement>(root, "[data-setting=attacker-loadouts]").value),
    attackersPotted: required<HTMLInputElement>(root, "[data-setting=attackers-potted]").checked,
    alwaysMaxHit: required<HTMLInputElement>(root, "[data-setting=always-max-hit]").checked,
    defenderLevel: Number(required<HTMLSelectElement>(root, "[data-setting=level]").value),
    runnerMovements: parseMovements(required<HTMLInputElement>(root, "[data-setting=movements]").value),
    spawnRunners: required<HTMLInputElement>(root, "[data-setting=spawn-runners]").checked,
    spawnHealers: required<HTMLInputElement>(root, "[data-setting=spawn-healers]").checked,
    spawnCombatNpcs: required<HTMLInputElement>(root, "[data-setting=spawn-combat]").checked,
    pidOrder: required<HTMLSelectElement>(root, "[data-setting=pid-order]").value as PidOrder,
    forcedCalls: readForcedCalls(root),
    ...healerControl(root),
    quickStart: required<HTMLInputElement>(root, "[data-setting=quick-start]").checked,
    pretypedWrongPins: Number(required<HTMLSelectElement>(root, "[data-setting=pretyped-wrong-pins]").value),
  };
}

// the attacker seats' own loadouts, left out when neither has one
function attackerLoadouts(json: string): Pick<GameOptions, "attackerLoadouts"> {
  const loadouts = parseLoadouts(json);
  return Object.keys(loadouts).length === 0 ? {} : { attackerLoadouts: loadouts };
}

// the lures typed for each healer, with the roam picked for all of them, left out when neither forces anything
function healerControl(root: HTMLElement): Pick<GameOptions, "healerControl"> {
  const lures = parseHealerLures(required<HTMLInputElement>(root, "[data-setting=healer-lures]").value);
  const roam = required<HTMLSelectElement>(root, "[data-setting=healer-roam]").value as HealerRoam;
  if (roam === "random") {
    return lures === undefined ? {} : { healerControl: lures };
  }
  return { healerControl: { ...lures, all: { roam } } };
}

// a blank seed rolls a new one, shown in the placeholder so the wave can be replayed
function readSeed(input: HTMLInputElement): number {
  const typed = parseSeed(input.value);
  if (typed !== null) {
    return typed;
  }
  const seed = Date.now();
  input.placeholder = `random (last ${seed})`;
  input.dataset.lastSeed = String(seed);
  return seed;
}

// the reuse button types in the last random seed. Returns a sync that enables it once a seed has rolled.
function bindSeedReuse(root: HTMLElement): () => void {
  const input = required<HTMLInputElement>(root, "[data-setting=seed]");
  const button = required<HTMLButtonElement>(root, "[data-seed=reuse]");
  button.addEventListener("click", () => {
    input.value = input.dataset.lastSeed ?? "";
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  return () => {
    button.disabled = input.dataset.lastSeed === undefined;
    button.title = button.disabled ? "Use last seed" : `Use last seed (${input.dataset.lastSeed})`;
  };
}

/** Parses a typed seed, or returns null for a blank or invalid one. */
export function parseSeed(text: string): number | null {
  const seed = Number(text.trim());
  return text.trim() !== "" && Number.isSafeInteger(seed) ? seed : null;
}

/**
 * Parses forced movements like "s, ws, e" into one string of direction letters per runner, dropping other letters. A
 * runner with no direction letters (e.g. "-" or "x") gets no forced movements.
 */
export function parseMovements(text: string): string[] {
  const runners = text.toLowerCase().split(/[\s,]+/);
  // a leading or trailing separator splits off an empty word
  return runners.filter((runner) => runner !== "").map((runner) => runner.replace(/[^swe]/g, ""));
}

/** Writes runners' movements the way {@link parseMovements} reads them, leaving out runners without any at the end. */
export function formatMovements(movements: readonly string[]): string {
  let end = movements.length;
  while (end > 0 && movements[end - 1] === "") {
    end--;
  }
  return movements
    .slice(0, end)
    .map((runner) => (runner === "" ? NONE : runner))
    .join(", ");
}
