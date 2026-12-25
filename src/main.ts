import { clientFileProgress, loadClientFileSizes } from "./assets/client-files";
import { TICK_MS, TickClock } from "./engine/tick-clock";
import { ClientGui } from "./gui/client-gui";
import { loadGuiAssets } from "./gui/gui-assets";
import { plainGuiAssets } from "./gui/plain/plain-assets";
import { SwitchedAssets } from "./gui/switched-assets";
import { GuiArtSwitch } from "./ui/setup/gui-art-switch";
import { LosMarker } from "./markers/los-marker";
import { scriptMarker, shownMarkers, type TileMarker, TileMarkers } from "./markers/tile-markers";
import { CanvasRenderer } from "./render/canvas/canvas-renderer";
import type { DisplayOptions } from "./render/view";
import { ViewSwitch } from "./render/view-switch";
import { displayName } from "./sim/player/scroll-order";
import { previewMovement } from "./sim/player/prediction";
import { Timeline } from "./timeline";
import { browserStorage, persistOpen, required } from "./ui/dom";
import { Hud } from "./ui/hud";
import { LoadingScreen } from "./ui/loading-screen";
import { CameraKeys } from "./ui/input/camera-keys";
import { bindClientArea } from "./ui/settings/stretched-mode";
import { ViewInput } from "./ui/input/input";
import { bindLoadoutButton } from "./ui/setup/loadout-button";
import { ItemSelection } from "./ui/input/item-selection";
import { ReplayedClicks } from "./ui/replayed-clicks";
import { markerScope } from "./ui/menus/marker-menu";
import { bindMarkersPanel } from "./ui/settings/markers-panel";
import { EmotesPlugin } from "./ui/plugins/emotes-plugin";
import { InventoryGridPlugin } from "./ui/plugins/inventory-grid-plugin";
import { InventoryTagsPlugin } from "./ui/plugins/inventory-tags-plugin";
import { bindAllPluginsSwitch } from "./ui/plugins/plugin-switches";
import { ScenePlugins } from "./ui/plugins/scene-plugins";
import { BuffPlugins } from "./ui/plugins/buff-plugins";
import { PresetSelect } from "./ui/setup/preset-select";
import { EditorLink } from "./ui/setup/editor-link";
import { EditorChannel } from "./scripts/editor-channel";
import { PresetMemory } from "./scripts/preset-memory";
import { PickStore } from "./scripts/team-picks";
import { TeamSelect } from "./ui/setup/team-select";
import { loadBuiltInScripts } from "./scripts/built-in-scripts";
import { ScriptLibrary } from "./scripts/script-library";
import { ScriptStore } from "./scripts/script-store";
import { SeatSelect } from "./ui/setup/seat-select";
import { persistSettings } from "./ui/settings/saved-settings";
import { bindSettings, readOptions } from "./ui/settings/settings-panel";
import { bindSideCollapse } from "./ui/settings/side-collapse";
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
import { SeatTutorials } from "./ui/tutorials/seat-tutorials";
import { bindTutorialBrowser } from "./ui/tutorials/bind-tutorial-browser";
import { LogWindow } from "./ui/logs/log-window";
import { tutorialLayer } from "./ui/tutorials/tutorial-layer";
import { bindCrosshairCursor } from "./ui/plugins/crosshair-cursor";
import { shownAnchors } from "./render/canvas/render-fade";

const view = required(document, "#view");
const side = required(document, "#side");
const storage = browserStorage();

// scripts load before the first wave, which may play them
const scriptStore = new ScriptStore(storage);
const library = await ScriptLibrary.load(scriptStore, await loadBuiltInScripts());
// the pickers' options must exist before their saved choices are restored
const presets = new PresetSelect(side, new PresetMemory(storage));
const seats = new SeatSelect(side);
const emotes = new EmotesPlugin(side);
const inventoryGridPlugin = new InventoryGridPlugin(side);
const inventoryTagsPlugin = new InventoryTagsPlugin(side, storage);
const scenePlugins = new ScenePlugins(side, storage);
const buffPlugins = new BuffPlugins(side);
const tabKeys = new TabKeys(side);
persistSettings(side, storage);
presets.restored();
bindAllPluginsSwitch(side);
bindClientArea(side, required(document, "#view-frame"), view);

const team = new TeamSelect(
  side,
  library,
  {
    wave: () => presets.selectedWave(),
    order: () => presets.order(),
    preset: () => presets.preset(),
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
// an interface open in the chatbox takes the keys
const chatInput = new ChatInput(
  timeline,
  () => chatModalOf(timeline.game, timeline.player) !== null || timeline.player.pinPadOpenedOn !== null,
);
const syncSeats = () => {
  seats.show(timeline.order);
  timeline.play(seats.seatIn(timeline.order));
};
seats.onChange(() => timeline.play(seats.seatIn(timeline.order)));
const markers = new TileMarkers(storage);
const scopeOfMarkers = () => markerScope(timeline, presets.preset());
const los = new LosMarker(storage);
const display: DisplayOptions = { ...DEFAULT_DISPLAY };

// first, so the loading screen knows the sizes before the art queues up
void loadClientFileSizes();
// the client's interface draws over the view in plain art, and in Jagex's once it loads
const art = new SwitchedAssets(plainGuiAssets());
const loadingGuiArt = loadGuiAssets().then((assets) => assets !== null && art.loadJagex(assets));
const loadingScreen = new LoadingScreen(required(view, "#view-loading"));

const views = new ViewSwitch(
  new CanvasRenderer(required<HTMLCanvasElement>(view, "#game"), display),
  // Three.js only downloads when the 3D view is first turned on
  async () => {
    // a wave shouldn't run on behind the loading screen
    pause();
    const { loadSceneRenderer } = await import("./render/three/load-scene-renderer");
    const loadingRenderer = loadSceneRenderer(required<HTMLCanvasElement>(view, "#game-3d"), display);
    loadingScreen.start();
    const [renderer] = await Promise.all([loadingRenderer, loadingGuiArt]);
    return renderer;
  },
);

const hud = new Hud(required(document, "#hud"), timeline);
const selection = new ItemSelection();
// the controls pause the clock at the wave's end
const clock = new TickClock(() => controls.playTick());
const metronomes = new Metronomes();
const sounds = new SoundEffects([TICK_SOUND, TOCK_SOUND]);
// the tick reaches the client a one-way trip late and the click takes another, so a whole ping counts against the tick
timeline.clicksLate = () => clock.msSinceTick(performance.now()) + display.ping >= TICK_MS;
const cameraKeys = new CameraKeys();

// waves start paused, so the first clicks can be lined up before any time passes
const pause = () => clock.stop();
pause();

const tutorials = new SeatTutorials(side, timeline);
const controls = new TimelineControls(required(document, "#timeline"), side, { timeline, clock, tutorials });
const replayed = new ReplayedClicks();
const clientGui = new ClientGui(view, art.assets, display, storage);
const shownTutorial = tutorialLayer(view, { tutorials, timeline, views, gui: clientGui, los, display });
const artSwitch = new GuiArtSwitch(art, {
  views,
  display,
  setting: required(document, "[data-setting=flat-client-gui]").closest<HTMLElement>("label")!,
});
const hover = new ViewInput(view, {
  views,
  timeline,
  markers,
  markerScope: scopeOfMarkers,
  los,
  display,
  selection,
  inventoryTags: inventoryTagsPlugin,
  objectMarkers: scenePlugins.objectMarkers,
  gui: clientGui,
});
tabKeys.onPress((tab) => clientGui.pressTabKey(tab));

// the emotes tab resets as each wave starts
const resetEmotes = () => clientGui.resetEmotes(emotes.scrollTo());
emotes.onChange(resetEmotes);
resetEmotes();

const editorLink = new EditorLink(new EditorChannel(), {
  library,
  team,
  timeline,
  wave: () => presets.selectedWave(),
  setWave: (wave) => presets.setWave(wave),
  // bound below, before any message from the editor arrives
  restart: async () => void (await restartWave()),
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
bindTutorialBrowser(side, { timeline, presets, seats, team, restart: restartWave }, pause);
const logWindow = new LogWindow(required(side, "[data-logs=open]"), timeline);
// listens after the team select, which the preset fills first
presets.onUserPick(() => void restartWave());
const updateLoadoutButton = bindLoadoutButton(side, {
  gui: clientGui,
  seat: () => timeline.seat,
  pause,
  restart: restartWave,
});
bindMetronomeSettings(side, display);
bindCrosshairCursor(side, view);
bindOverlayHotkey(clientGui);
bindPinPadKeys(timeline, clientGui);
bindSideViews(side);
bindSideCollapse(side, storage, { restart: () => void restartWave(), movePov: (steps) => seats.move(steps) });
bindMarkersPanel(required(document, "#markers"), markers);

// shows the recorded clicks due by the progress. Menus open ahead of their clicks only while playing, so a scrub or a
// pause doesn't leave one up
function showReplayedClicks(progress: number, now: number): void {
  const { game, player } = timeline;
  const after = clock.isPaused ? [] : timeline.afterUpcoming;
  for (const click of replayed.update(game.ticks, progress, timeline.upcoming, after)) {
    const scene = { point: views.active.clickPoint(click.command, game), optionsAt: hover.optionsWith.bind(hover) };
    clientGui.showReplayedClick(
      click,
      scene,
      { game, slots: timeline.shownInventory, seat: timeline.seat, player },
      now,
    );
  }
}

// the tile markers and scripts' marks to draw, if ground markers show
function groundMarkers(region: number): TileMarker[] {
  if (!display.showGroundMarkers) {
    return [];
  }
  const scriptMarks = timeline.scriptMarks.map((mark) => scriptMarker(region, mark));
  return shownMarkers(markers.shownIn(region, scopeOfMarkers()), scriptMarks);
}

function frame(now: number): void {
  clock.update(now);
  artSwitch.sync();
  loadingScreen.update(views.loadingThreeD, () => clientFileProgress.current());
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
  const shown = groundMarkers(game.region);
  const interact = { game, player, clicks, destination: preview.destination };
  views.render({
    game,
    player,
    progress,
    playing: !clock.isPaused,
    preview,
    markers: shown,
    sightLines: shownTutorial.sightLines(),
    ...scenePlugins.frame(interact, hover.hoveredTarget(), now),
    cameraTurn: cameraKeys.turn,
  });
  clientGui.render({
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
    inventoryTags: inventoryTagsPlugin.view(),
    buffs: buffPlugins.options(),
  });
  shownTutorial.update(progress);
  hud.update(views.hoveredTile);
  controls.update();
  updateLoadoutButton();
  editorLink.update();
  logWindow.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// runs after the first frame is drawn
requestAnimationFrame(() => {
  required(document, "#page-loading").hidden = true;
});
