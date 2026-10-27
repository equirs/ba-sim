import "./style.css";
import { TickClock } from "./engine/tick-clock";
import { CanvasRenderer } from "./render/canvas-renderer";
import { Session } from "./session";
import { required } from "./ui/dom";
import { Hud } from "./ui/hud";
import { bindCanvasInput } from "./ui/input";
import { InventoryPanel } from "./ui/inventory-panel";
import { MessageLog } from "./ui/message-log";
import { bindSettings, readOptions } from "./ui/settings-panel";

const canvas = required<HTMLCanvasElement>(document, "#game");
const settings = required(document, "#settings");

const session = new Session(
  readOptions(required<HTMLSelectElement>(settings, "[data-setting=wave]"), required<HTMLInputElement>(settings, "[data-setting=hammer]")),
);
const renderer = new CanvasRenderer(canvas);
const hud = new Hud(required(document, "#hud"), session);
const inventory = new InventoryPanel(required(document, "#inventory"), session);
const messages = new MessageLog(required(document, "#messages"), session);
const clock = new TickClock(() => session.game.tick());
bindCanvasInput(canvas, session, renderer);
bindSettings(settings, session, renderer);

function frame(now: number): void {
  clock.update(now);
  renderer.render(session.game, clock.progress(now));
  hud.update(renderer.hoveredTile);
  inventory.update();
  messages.update();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
