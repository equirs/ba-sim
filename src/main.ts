import "./style.css";
import { TickClock } from "./engine/tick-clock";
import { TileMarkers } from "./markers/tile-markers";
import { CanvasRenderer } from "./render/canvas-renderer";
import type { DisplayOptions } from "./render/view";
import { ViewSwitch } from "./render/view-switch";
import { arenaRegion } from "./sim/map/arenas";
import { previewMovement } from "./sim/prediction";
import { Timeline } from "./timeline";
import { required } from "./ui/dom";
import { Hud } from "./ui/hud";
import { CameraKeys } from "./ui/camera-keys";
import { bindViewInput } from "./ui/input";
import { InventoryPanel } from "./ui/inventory-panel";
import { bindMarkersPanel } from "./ui/markers-panel";
import { MessageLog } from "./ui/message-log";
import { bindSettings, readOptions } from "./ui/settings-panel";
import { TimelineControls } from "./ui/timeline-controls";

const view = required(document, "#view");
const settings = required(document, "#settings");

const timeline = new Timeline(readOptions(settings));
const markers = new TileMarkers(browserStorage());
const display: DisplayOptions = {
  showFoodQuality: true,
  showRunnerState: false,
  showPredictedPath: true,
  showNpcTrueTiles: false,
  invertYaw: false,
  invertPitch: false,
};
const views = new ViewSwitch(
  new CanvasRenderer(required<HTMLCanvasElement>(view, "#game"), markers, display),
  // Three.js only downloads when the 3D view is first turned on
  async () => {
    const [{ SceneRenderer }, { loadCacheModels }, { loadSceneDumps }] = await Promise.all([
      import("./render/three/scene-renderer"),
      import("./render/three/cache-models"),
      import("./render/three/client-dump"),
    ]);
    const [models, scenes] = await Promise.all([loadCacheModels(), loadSceneDumps([arenaRegion(1), arenaRegion(10)])]);
    return new SceneRenderer(required<HTMLCanvasElement>(view, "#game-3d"), markers, display, { models, scenes });
  },
);
const hud = new Hud(required(document, "#hud"), timeline);
const inventory = new InventoryPanel(required(document, "#inventory"), timeline);
const messages = new MessageLog(required(document, "#messages"), timeline);
const clock = new TickClock(() => timeline.step());
const cameraKeys = new CameraKeys();
// waves start paused, so the first clicks can be lined up before any time passes
const pause = () => clock.setPaused(true, performance.now());
pause();
const controls = new TimelineControls(required(document, "#timeline"), timeline, clock);
bindViewInput(view, views, timeline, markers);
bindSettings(settings, timeline, { display, views }, pause);
bindMarkersPanel(required(document, "#markers"), markers);

// reading localStorage throws when the browser blocks site data
function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function frame(now: number): void {
  clock.update(now);
  const game = timeline.game;
  const preview = previewMovement(game, game.defender, timeline.pending);
  views.render({ game, progress: clock.progress(now), preview, cameraTurn: cameraKeys.turn });
  hud.update(views.hoveredTile);
  inventory.update();
  messages.update();
  controls.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
