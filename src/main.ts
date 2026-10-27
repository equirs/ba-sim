import "./style.css";
import { TickClock } from "./engine/tick-clock";
import { TileMarkers } from "./markers/tile-markers";
import { CanvasRenderer } from "./render/canvas-renderer";
import { previewMovement } from "./sim/prediction";
import { Timeline } from "./timeline";
import { required } from "./ui/dom";
import { Hud } from "./ui/hud";
import { bindCanvasInput } from "./ui/input";
import { InventoryPanel } from "./ui/inventory-panel";
import { bindMarkersPanel } from "./ui/markers-panel";
import { MessageLog } from "./ui/message-log";
import { bindSettings, readOptions } from "./ui/settings-panel";
import { TimelineControls } from "./ui/timeline-controls";

const canvas = required<HTMLCanvasElement>(document, "#game");
const settings = required(document, "#settings");

const timeline = new Timeline(readOptions(settings));
const markers = new TileMarkers(browserStorage());
const renderer = new CanvasRenderer(canvas, markers);
const hud = new Hud(required(document, "#hud"), timeline);
const inventory = new InventoryPanel(required(document, "#inventory"), timeline);
const messages = new MessageLog(required(document, "#messages"), timeline);
const clock = new TickClock(() => timeline.step());
// waves start paused, so the first clicks can be lined up before any time passes
const pause = () => clock.setPaused(true, performance.now());
pause();
const controls = new TimelineControls(required(document, "#timeline"), timeline, clock);
bindCanvasInput(canvas, timeline, renderer, markers);
bindSettings(settings, timeline, renderer, pause);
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
  renderer.render(game, clock.progress(now), previewMovement(game, game.defender, timeline.pending));
  hud.update(renderer.hoveredTile);
  inventory.update();
  messages.update();
  controls.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
