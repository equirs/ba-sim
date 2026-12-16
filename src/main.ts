import "./style.css";
import { TICK_MS, TickClock } from "./engine/tick-clock";
import type { ClientGui } from "./gui/client-gui";
import { LosMarker } from "./markers/los-marker";
import { scriptMarker, shownMarkers, TileMarkers } from "./markers/tile-markers";
import { CanvasRenderer } from "./render/canvas/canvas-renderer";
import type { DisplayOptions } from "./render/view";
import { ViewSwitch } from "./render/view-switch";
import { arenaRegion } from "./sim/map/arenas";
import { displayName } from "./sim/player/scroll-order";
import { previewMovement } from "./sim/player/prediction";
import { Timeline } from "./timeline";
import { browserStorage, persistOpen, required } from "./ui/dom";
import { Hud } from "./ui/hud";
import { CameraKeys } from "./ui/input/camera-keys";
import { bindClientSize } from "./ui/settings/client-size";
import { ViewInput } from "./ui/input/input";
import { bindLoadoutButton } from "./ui/setup/loadout-button";
import { InventoryPanel } from "./ui/inventory-panel";
import { ItemSelection } from "./ui/input/item-selection";
import { ReplayedClicks } from "./ui/replayed-clicks";
import { markerScope } from "./ui/menus/marker-menu";
import { bindMarkersPanel } from "./ui/settings/markers-panel";
import { EmotesPlugin } from "./ui/plugins/emotes-plugin";
import { InteractedTarget, interactHighlights } from "./ui/plugins/interact-highlight";
import { InteractHighlightPlugin } from "./ui/plugins/interact-highlight-plugin";
import { InventoryGridPlugin } from "./ui/plugins/inventory-grid-plugin";
import { BuffPlugins } from "./ui/plugins/buff-plugins";
import { PresetSelect } from "./ui/setup/preset-select";
import { EditorLink } from "./ui/setup/editor-link";
import { EditorChannel } from "./scripts/editor-channel";
import { PickStore } from "./scripts/team-picks";
import { TeamSelect } from "./ui/setup/team-select";
import { loadBuiltInScripts } from "./scripts/built-in-scripts";
import { ScriptLibrary } from "./scripts/script-library";
import { ScriptStore } from "./scripts/script-store";
import { SeatSelect } from "./ui/setup/seat-select";
import { persistSettings } from "./ui/settings/saved-settings";
import { bindSettings, readOptions } from "./ui/settings/settings-panel";
import { bindSideViews } from "./ui/settings/side-views";
import { TabKeys } from "./ui/input/tab-keys";
import { bindDestroyConfirmKeys } from "./ui/input/destroy-confirm-keys";
import { bindInterfaceKeys } from "./ui/input/interface-keys";
import { bindOverlayHotkey } from "./ui/input/overlay-hotkey";
import { bindPinPadKeys } from "./ui/input/pin-pad-keys";
import { ChatInput } from "./ui/input/chat-input";
import { bindWaveConditions } from "./ui/setup/wave-conditions";
import { chatModalOf } from "./gui/chat/chat-modal";
import { TimelineControls } from "./ui/timeline-controls";
import { MAX_VOLUME, Metronomes, TICK_SOUND, TOCK_SOUND } from "./metronome/metronomes";
import { SoundEffects } from "./metronome/sound-effects";
import { bindMetronomeSettings } from "./ui/plugins/metronome-settings";
import { DEFAULT_DISPLAY } from "./ui/settings/display-defaults";
import { bindCrosshairCursor } from "./ui/plugins/crosshair-cursor";
import { shownAnchors } from "./render/canvas/render-fade";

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
const inventoryGridPlugin = new InventoryGridPlugin(side);
const buffPlugins = new BuffPlugins(side);
const tabKeys = new TabKeys(side);
const interacted = new InteractedTarget();
persistSettings(side, storage);
bindClientSize(side, view);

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
bindInterfaceKeys(timeline);
// the chatbox only exists with the client interface, and an interface open in it takes the keys
const chatInput = new ChatInput(
  timeline,
  () => gui === null || chatModalOf(timeline.game, timeline.player) !== null || timeline.player.pinPadOpenedOn !== null,
);
const syncSeats = () => {
  seats.show(timeline.order);
  timeline.play(seats.seatIn(timeline.order));
};
seats.onChange(() => timeline.play(seats.seatIn(timeline.order)));
const markers = new TileMarkers(storage);
const los = new LosMarker(storage);
const display: DisplayOptions = { ...DEFAULT_DISPLAY };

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
      import("./render/three/models/cache-models"),
      import("./render/three/models/client-dump"),
      import("./render/three/arena/terrain"),
    ]);
    const regions = [arenaRegion(1), arenaRegion(10)];
    const loadingScenes = loadSceneDumps(regions);
    // cache models take the scene's brightness, so the client's lit colors match
    const [{ models, animations, loadModel, loadRig }, terrains, scenes, objectSizes, objectNames] = await Promise.all([
      loadingScenes.then((dumps) => loadCacheModels(dumpBrightness(dumps))),
      loadTerrains(regions),
      loadingScenes,
      loadObjectSizes(),
      loadObjectNames(),
    ]);
    const assets = { models, animations, loadModel, loadRig, terrains, scenes, objectSizes, objectNames };
    return new SceneRenderer(required<HTMLCanvasElement>(view, "#game-3d"), display, assets);
  },
);

const hud = new Hud(required(document, "#hud"), timeline);
const selection = new ItemSelection();
const inventory = new InventoryPanel(required(document, "#inventory"), timeline, display, selection);
// the controls pause the clock at the wave's end
const clock = new TickClock(() => controls.playTick());
const metronomes = new Metronomes();
const sounds = new SoundEffects([TICK_SOUND, TOCK_SOUND]);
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
  display.scriptHealerCodes = team.healerCodes();
  syncSeats();
  resetEmotes();
  pause();
  editorLink.sendFailures();
};
const restartWave = bindSettings(
  side,
  timeline,
  {
    display,
    views,
    selectedTeam: () => team.team(),
    selectedTeamSpec: () => team.spec(),
    selectedSeat: (order) => seats.seatIn(order),
  },
  restarted,
);
bindWaveConditions(side, timeline, restartWave);
const updateLoadoutButton = bindLoadoutButton(side, {
  gui: () => gui,
  seat: () => timeline.seat,
  pause,
  restart: restartWave,
});
bindMetronomeSettings(side, display);
bindCrosshairCursor(side, view);
bindOverlayHotkey(() => gui);
bindPinPadKeys(timeline, () => gui);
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

// shows the recorded clicks due by the progress. Menus open ahead of their clicks only while playing, so a scrub or a
// pause doesn't leave one up
function showReplayedClicks(progress: number, now: number): void {
  const { game, player } = timeline;
  const after = clock.isPaused ? [] : timeline.afterUpcoming;
  for (const click of replayed.update(game.ticks, progress, timeline.upcoming, after)) {
    const scene = { point: views.active.clickPoint(click.command, game), optionsAt: hover.optionsWith.bind(hover) };
    gui?.showReplayedClick(click, scene, { game, slots: timeline.shownInventory, seat: timeline.seat, player }, now);
  }
}

function frame(now: number): void {
  clock.update(now);
  const { game, player } = timeline;
  metronomes.update(game.ticks, display.metronomes, {
    playing: !clock.isPaused,
    play: (sound, volume) => sounds.play(sound, volume, MAX_VOLUME),
  });
  const progress = clock.progress(now);
  selection.sync(timeline.shownInventory);
  showReplayedClicks(progress, now);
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
    playing: !clock.isPaused,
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
    npcAnchors: shownAnchors(views.active.npcAnchors(game, player, progress), player, display),
    playerAnchors: shownAnchors(views.active.playerAnchors(game, progress), player, display),
    visualMetronome: metronomes.view(display.metronomes),
    inventoryGrid: inventoryGridPlugin.options(),
    buffs: buffPlugins.options(),
  });
  hud.update(views.hoveredTile);
  inventory.update();
  controls.update();
  updateLoadoutButton();
  editorLink.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
