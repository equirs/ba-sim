import type { CameraTurn } from "../../render/view";
import { isTextField } from "../dom";

// each arrow key's turn: left and right turn the camera, up and down tilt it
const TURNS: Record<string, CameraTurn> = {
  ArrowLeft: { yaw: 1, pitch: 0 },
  ArrowRight: { yaw: -1, pitch: 0 },
  ArrowUp: { yaw: 0, pitch: 1 },
  ArrowDown: { yaw: 0, pitch: -1 },
};

/** Tracks the arrow keys held for turning the camera, as in game. Ctrl+arrows belong to the timeline. */
export class CameraKeys {
  private readonly held = new Set<string>();

  constructor() {
    window.addEventListener("keydown", (event) => {
      if (event.key in TURNS && !event.ctrlKey && !isTextField(event.target)) {
        // keeps the page from scrolling and a focused select from changing
        event.preventDefault();
        this.held.add(event.key);
      }
    });
    // capture, since the timeline's shortcuts stop a Ctrl+arrow's keyup before it bubbles back to the window
    window.addEventListener("keyup", (event) => this.held.delete(event.key), { capture: true });
    // keys released while another window has focus never send a keyup
    window.addEventListener("blur", () => this.held.clear());
  }

  get turn(): CameraTurn {
    const turns = [...this.held].map((key) => TURNS[key]!);
    return { yaw: sum(turns.map((t) => t.yaw)), pitch: sum(turns.map((t) => t.pitch)) };
  }
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
