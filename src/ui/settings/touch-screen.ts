import { required } from "../dom";

/** Matches devices whose main input is a finger, not a mouse or trackpad. */
export const TOUCH = "(pointer: coarse)";

// the sizes where style.css opens the side panel over the game
const COMPACT = `${TOUCH} and (max-width: 640px), ${TOUCH} and (max-height: 503px)`;

/** Returns whether the side panel opens over the game, as on phones. */
export function isCompact(): boolean {
  return window.matchMedia(COMPACT).matches;
}

/** Binds the full screen button, which only touch devices show. Some lack full screen pages (e.g. iPhones). */
export function bindFullScreen(side: HTMLElement): void {
  const button = required<HTMLButtonElement>(side, "[data-strip=full-screen]");
  const touch = window.matchMedia(TOUCH);
  const sync = () => {
    const on = document.fullscreenElement !== null;
    button.hidden = !touch.matches || !document.fullscreenEnabled;
    button.title = on ? "Exit full screen" : "Full screen";
    button.ariaLabel = button.title;
    button.ariaPressed = String(on);
  };
  button.addEventListener("click", () => {
    const change =
      document.fullscreenElement === null
        ? document.documentElement.requestFullscreen({ navigationUI: "hide" })
        : document.exitFullscreen();
    // the browser can refuse, which leaves the page as it is
    change.catch(() => undefined);
  });
  document.addEventListener("fullscreenchange", sync);
  touch.addEventListener("change", sync);
  sync();
}
