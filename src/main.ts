import "./style.css";
import { TickClock } from "./engine/tick-clock";
import { CanvasRenderer } from "./render/canvas-renderer";
import { Game } from "./sim/game";
import { Hud } from "./ui/hud";
import { bindCanvasInput } from "./ui/input";

const canvas = document.querySelector<HTMLCanvasElement>("#game");
const hudRoot = document.querySelector<HTMLElement>("#hud");
if (canvas === null || hudRoot === null) {
  throw new Error("missing #game canvas or #hud");
}

const game = new Game({ wave: 1, seed: Date.now() });
const renderer = new CanvasRenderer(canvas);
const hud = new Hud(hudRoot, game);
const clock = new TickClock(() => game.tick());
bindCanvasInput(canvas, game, renderer);

function frame(now: number): void {
  clock.update(now);
  renderer.render(game, clock.progress(now));
  hud.update(renderer.hoveredTile);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
