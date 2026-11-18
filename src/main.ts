import "./style.css";
import { TICK_MS, TickClock } from "./engine/tick-clock";
import type { ClientGui } from "./gui/client-gui";
import { LosMarker } from "./markers/los-marker";
import { scriptMarker, shownMarkers, TileMarkers } from "./markers/tile-markers";
import { CanvasRenderer } from "./render/canvas-renderer";
import type { DisplayOptions } from "./render/view";
import { ViewSwitch } from "./render/view-switch";
import { arenaRegion } from "./sim/map/arenas";
import { displayName } from "./sim/scroll-order";
import { previewMovement } from "./sim/prediction";
import { Timeline } from "./timeline";
import { browserStorage, persistOpen, required } from "./ui/dom";
import { Hud } from "./ui/hud";
import { CameraKeys } from "./ui/camera-keys";
import { bindClientSize } from "./ui/client-size";
import { ViewInput } from "./ui/input";
import { InventoryPanel } from "./ui/inventory-panel";
import { ItemSelection } from "./ui/item-selection";
import { ReplayedClicks } from "./ui/replayed-clicks";
import { markerScope } from "./ui/marker-menu";
import { bindMarkersPanel } from "./ui/markers-panel";
import { EmotesPlugin } from "./ui/emotes-plugin";
import { InteractedTarget, interactHighlights } from "./ui/interact-highlight";
import { InteractHighlightPlugin } from "./ui/interact-highlight-plugin";
import { PresetSelect } from "./ui/preset-select";
import { EditorLink } from "./ui/editor-link";
import { EditorChannel } from "./scripts/editor-channel";
import { PickStore } from "./scripts/team-picks";
import { TeamSelect } from "./ui/team-select";
import { loadBuiltInScripts } from "./scripts/built-in-scripts";
import { ScriptLibrary } from "./scripts/script-library";
import { ScriptStore } from "./scripts/script-store";
import { SeatSelect } from "./ui/seat-select";
import { persistSettings } from "./ui/saved-settings";
import { bindSettings, readOptions } from "./ui/settings-panel";
import { bindSideViews } from "./ui/side-views";
import { TabKeys } from "./ui/tab-keys";
import { bindDestroyConfirmKeys } from "./ui/destroy-confirm-keys";
import { ChatInput } from "./ui/chat-input";
import { bindWaveConditions } from "./ui/wave-conditions";
import { chatModalOf } from "./gui/chat-modal";
import { TimelineControls } from "./ui/timeline-controls";

const view = required(document, "#view");
const side = required(document, "#side");
const storage = browserStorage();

// scripts load before the first wave, which may play them
const scriptStore = new ScriptStore(storage);
const library = await ScriptLibrary.load(scriptStore, await loadBuiltInScripts());
// the pickers' options must exist before their saved choices are restored
const presets = new PresetSelect(side);
const seats = new SeatSelect(side);
const emotes = new EmotesPlugin(side);
const highlightPlugin = new InteractHighlightPlugin(side);
const tabKeys = new TabKeys(side);
const interacted = new InteractedTarget();
persistSettings(side, storage);
bindClientSize(side, view);

presets.showPreset();
const team = new TeamSelect(
  side,
  library,
  {
    wave: () => presets.selectedWave(),
    order: () => presets.order(),
    preset: () => presets.preset(),
    setWave: (wave) => presets.setWave(wave),
  },
  storage,
);
presets.onPresetPick((preset) => team.fill(preset));
presets.onTeamChange(() => team.show());
library.onChange(() => team.show());
team.restore();

// the script editor saves scripts and picks too
scriptStore.watch(() => void library.reload());
new PickStore(storage).watch(() => team.restore());
const timeline = new Timeline(readOptions(side));
bindDestroyConfirmKeys(timeline);
// the chatbox only exists with the client interface, and an interface open in it takes the keys
const chatInput = new ChatInput(timeline, () => gui === null || chatModalOf(timeline.player) !== null);
const syncSeats = () => {
  seats.show(timeline.order);
  timeline.play(seats.seatIn(timeline.order));
};
seats.onChange(() => timeline.play(seats.seatIn(timeline.order)));
const markers = new TileMarkers(storage);
const los = new LosMarker(storage);
const display: DisplayOptions = {
  clientLayout: "classic",
  steelPanelBorder: true,
  labelDefenderFood: true,
  labelCollectorEggs: true,
  labelSingleItems: false,
  highlightCalledFood: false,
  highlightCallOption: false,
  highlightAttackStyle: false,
  showRunnerState: false,
  showPathMarkers: true,
  outlineDamagedTraps: true,
  takeMeatBelowWorms: false,
  npcAttackOptions: "role",
  showMessageTimes: true,
  lowAlchFirst: true,
  showMarkedLos: true,
  showHopperEggs: true,
  showBagEggs: true,
  showCannonShotTicks: false,
  showOrbs: "attacker",
  hideHitpointsOrb: true,
  hidePrayerOrb: true,
  hideRunOrb: true,
  hideSpecOrb: true,
  highlightCalledEgg: true,
  collapseGroundItems: true,
  showGroundMarkers: true,
  showNpcTrueTiles: false,
  highlightDestinationTile: true,
  highlightHoveredTile: true,
  highlightTrueTile: true,
  highlightTeammateTiles: false,
  healerLabel: "none",
  chunkLines: "defender",
  showPoisonCounts: false,
  showHealerDeathTimes: false,
  showHealerMenuInfo: false,
  invertYaw: false,
  invertPitch: false,
  expandInnerZoom: false,
  expandPitch: false,
  cameraSpeed: 1,
  zoomSpeed: 25,
  transparentChatbox: true,
  clickThroughChatbox: true,
  transparentSidePanel: true,
  chatScrollbarLeft: true,
  mouseTooltips: true,
  callAlwaysVisible: false,
  xpBarRoom: false,
  ctrlClickRun: true,
  hideDeadNpcs: false,
  showAttackTimer: false,
  showLostAttackTicks: true,
  showOpponentInfo: true,
  showXpDrops: true,
  showXpDropDamage: false,
  opponentHitpointsStyle: "hitpoints",
  menuAlpha: 255,
  antiDrag: true,
  dragDelay: 5,
  ping: 20,
  dragOnShiftOnly: false,
  dragDisableOnCtrl: false,
  losColor: "#4f7dff",
};

const views = new ViewSwitch(
  new CanvasRenderer(required<HTMLCanvasElement>(view, "#game"), display),
  // Three.js only downloads when the 3D view is first turned on
  async () => {
    const [
      { SceneRenderer },
      { loadCacheModels },
      { dumpBrightness, loadObjectNames, loadObjectSizes, loadSceneDumps },
      { loadTerrains },
    ] = await Promise.all([
      import("./render/three/scene-renderer"),
      import("./render/three/cache-models"),
      import("./render/three/client-dump"),
      import("./render/three/terrain"),
    ]);
    const regions = [arenaRegion(1), arenaRegion(10)];
    const loadingScenes = loadSceneDumps(regions);
    // cache models take the scene's brightness, so the client's lit colors match
    const [{ models, animations, loadModel }, terrains, scenes, objectSizes, objectNames] = await Promise.all([
      loadingScenes.then((dumps) => loadCacheModels(dumpBrightness(dumps))),
      loadTerrains(regions),
      loadingScenes,
      loadObjectSizes(),
      loadObjectNames(),
    ]);
    const assets = { models, animations, loadModel, terrains, scenes, objectSizes, objectNames };
    return new SceneRenderer(required<HTMLCanvasElement>(view, "#game-3d"), display, assets);
  },
);

const hud = new Hud(required(document, "#hud"), timeline, display);
const selection = new ItemSelection();
const inventory = new InventoryPanel(required(document, "#inventory"), timeline, display, selection);
// the controls pause the clock at the wave's end
const clock = new TickClock(() => controls.playTick());
// the tick reaches the client a one-way trip late and the click takes another, so a whole ping counts against the tick
timeline.clicksLate = () => clock.msSinceTick(performance.now()) + display.ping >= TICK_MS;
const cameraKeys = new CameraKeys();

// waves start paused, so the first clicks can be lined up before any time passes
const pause = () => clock.setPaused(true, performance.now());
pause();

const controls = new TimelineControls(required(document, "#timeline"), side, timeline, clock);
const replayed = new ReplayedClicks();
let gui: ClientGui | null = null;
const hover = new ViewInput(view, { views, timeline, markers, los, display, selection, gui: () => gui });
void loadClientGui();

// the emotes tab resets as each wave starts
const resetEmotes = () => gui?.resetEmotes(emotes.scrollTo());
emotes.onChange(resetEmotes);

const editorLink = new EditorLink(new EditorChannel(), {
  library,
  team,
  timeline,
  wave: () => presets.selectedWave(),
  setWave: (wave) => presets.setWave(wave),
  // bound below, before any message from the editor arrives
  restart: () => restartWave(),
  onApply: () => {
    syncSeats();
    pause();
  },
  pointAt: (tiles) => {
    views.editorTiles = tiles;
  },
});

persistOpen(required<HTMLDetailsElement>(side, "[data-team=section]"), storage, "ba-sim.team-open");
persistOpen(required<HTMLDetailsElement>(side, "[data-conditions=section]"), storage, "ba-sim.conditions-open");
required(side, "[data-team=open-editor]").addEventListener("click", () => editorLink.open(seats.slot));
const restarted = () => {
  syncSeats();
  resetEmotes();
  pause();
  editorLink.sendFailures();
};
const restartWave = bindSettings(
  side,
  timeline,
  { display, views, selectedTeam: () => team.team(), selectedSeat: (order) => seats.seatIn(order) },
  restarted,
);
bindWaveConditions(side, timeline, restartWave);
bindSideViews(side);
bindMarkersPanel(required(document, "#markers"), markers);

// the client's interface draws over the view when the dev server has its assets, and replaces the inventory panel and
// the launcher buttons
async function loadClientGui(): Promise<void> {
  const [{ ClientGui }, { loadGuiAssets }] = await Promise.all([
    import("./gui/client-gui"),
    import("./gui/gui-assets"),
  ]);
  const assets = await loadGuiAssets();
  if (assets !== null) {
    gui = new ClientGui(view, assets, display, storage);
    tabKeys.onPress((tab) => gui?.pressTabKey(tab));
    resetEmotes();
    required(document, "#inventory").closest(".panel")!.setAttribute("hidden", "");
    hud.clientLauncher = true;
  }
}

function frame(now: number): void {
  clock.update(now);
  const { game, player } = timeline;
  const progress = clock.progress(now);
  selection.sync(timeline.shownInventory);
  for (const click of replayed.update(game.ticks, progress, timeline.upcoming, timeline.afterUpcoming)) {
    const scene = { point: views.active.clickPoint(click.command, game), optionsAt: hover.optionsWith.bind(hover) };
    gui?.showReplayedClick(click, scene, { game, slots: timeline.shownInventory, seat: timeline.seat, player }, now);
  }
  // recorded clicks show their destination as soon as they are made, as live ones do
  const clicks = [...timeline.pending, ...replayed.clicked];
  const preview = previewMovement(game, player, clicks);
  const scriptMarks = timeline.scriptMarks.map((mark) => scriptMarker(game.region, mark));
  const shown = display.showGroundMarkers
    ? shownMarkers(markers.shownIn(game.region, markerScope(timeline)), scriptMarks)
    : [];
  const sightLines = display.showMarkedLos ? los.sightLines(game.map, game.region) : null;
  interacted.update({ game, player, clicks, destination: preview.destination }, now);
  const highlights = interactHighlights(hover.hoveredTarget(), interacted, highlightPlugin.options(), now);
  views.render({
    game,
    player,
    progress,
    preview,
    markers: shown,
    sightLines,
    highlights,
    cameraTurn: cameraKeys.turn,
    clientOverheads: gui !== null,
  });
  gui?.render({
    game,
    player,
    name: displayName(timeline.order, timeline.seat),
    typed: chatInput.typed,
    seat: timeline.seat,
    progress,
    msSinceTick: clock.msSinceTick(now),
    slots: timeline.shownInventory,
    selectedSlot: selection.slot,
    selectedSpell: selection.spell,
    clicks,
    pointer: hover.point,
    options: hover.options(),
    yaw: views.active.cameraYaw(),
    destination: preview.destination,
    npcAnchors: views.active.npcAnchors(game, player, progress),
    playerAnchors: views.active.playerAnchors(game, progress),
  });
  hud.update(views.hoveredTile);
  inventory.update();
  controls.update();
  editorLink.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
