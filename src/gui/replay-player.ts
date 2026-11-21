import type { Point } from "../render/camera";
import type { AlchSpell } from "../sim/commands";
import { ClickCross } from "./click-cross";
import type { MenuEntry } from "../ui/context-menu";
import type { ReplayedClick } from "../ui/replayed-clicks";
import type { GuiCanvas, Size } from "./gui-canvas";
import type { RightClickMenu } from "./right-click-menu";
import type { SideTab } from "./side-panel-layout";

// how long a replayed press holds an item down, and how long an interface click shows its pointer
const PRESS_MS = 100;
const POINTER_MS = 300;

/** One thing a replayed click shows, as the player's hand would make it. */
export type ReplayStep =
  | { readonly kind: "tab"; readonly tab: SideTab }
  /** Selects an item or spell to use, or with neither, ends the selection. */
  | { readonly kind: "select"; readonly slot: number | null; readonly spell: AlchSpell | null }
  | { readonly kind: "press"; readonly slot: number }
  | { readonly kind: "menu"; readonly entries: readonly MenuEntry[]; readonly point: Point; readonly line: number }
  | { readonly kind: "close-menu" }
  | { readonly kind: "cross"; readonly point: Point; readonly red: boolean }
  /**
   * A click on an interface, which the client marks with nothing, so a replay shows the pointer there, and a cross
   * unless the interface lights what was clicked (e.g. a style button).
   */
  | { readonly kind: "interface"; readonly point: Point; readonly cross: boolean }
  /** A click on an emote, scrolled into view first. */
  | { readonly kind: "emote"; readonly index: number };

/** A step and how long after the click starts it comes. */
export interface TimedStep {
  readonly afterMs: number;
  readonly step: ReplayStep;
}

interface QueuedStep {
  readonly at: number;
  readonly step: ReplayStep;
}

/** What the steps act on in the interface. */
export interface ReplayHost {
  showTab(tab: SideTab): void;
  /** Scrolls the emote into view, and returns its icon's center. */
  showEmote(index: number): Point;
  showCross(point: Point, red: boolean, now: number): void;
  size(): Size;
}

/**
 * Plays replayed clicks' steps as frames pass: tab changes, selections, presses, a right-click menu with its line
 * hovered, and crosses. It keeps its own menu, apart from the one the viewer opens.
 */
export class ReplayPlayer {
  private queue: QueuedStep[] = [];
  private press: { readonly slot: number; readonly until: number } | null = null;
  private pointer: { readonly point: Point; readonly until: number } | null = null;
  private hoveredLine = 0;
  // a menu opened ahead of its click: the steps that open it, and the steps after it, which wait for the click
  private waiting: { readonly opening: readonly QueuedStep[]; readonly rest: readonly TimedStep[] } | null = null;
  // the cross on interface clicks, which draws over the interface, unlike the game view's
  private readonly interfaceCross = new ClickCross();
  /** The slot or spell a replayed click has chosen to use. */
  selection: { readonly slot: number | null; readonly spell: AlchSpell | null } = { slot: null, spell: null };

  constructor(
    private readonly menu: RightClickMenu,
    private readonly host: ReplayHost,
  ) {}

  play(steps: readonly TimedStep[], now: number): void {
    this.enqueue(steps, now);
  }

  /** Shows a replayed click with the steps it makes, opened early or not. */
  show(replayed: ReplayedClick, steps: (early: boolean) => readonly TimedStep[], now: number): void {
    switch (replayed.kind) {
      case "open":
        this.open(steps(true), now);
        break;
      case "cancel":
        this.cancel();
        break;
      case "click":
        if (!replayed.opened || !this.release(now)) {
          this.play(steps(false), now);
        }
        break;
    }
  }

  /**
   * Plays the steps up to their right-click menu, and holds the rest until the click is released. Returns false and
   * plays nothing when the steps have no menu.
   */
  open(steps: readonly TimedStep[], now: number): boolean {
    const menu = steps.findIndex(({ step }) => step.kind === "menu");
    if (menu === -1) {
      return false;
    }
    this.cancel();
    const opening = this.enqueue(steps.slice(0, menu + 1), now);
    const rest = steps.slice(menu + 1);
    const start = rest[0]?.afterMs ?? 0;
    this.waiting = { opening, rest: rest.map(({ afterMs, step }) => ({ afterMs: afterMs - start, step })) };
    return true;
  }

  /**
   * Plays the steps waiting on a menu opened ahead from now on, and returns whether there were any. A menu that hasn't
   * opened yet (e.g. after a slow frame) is cancelled instead, since its close would run before it opens.
   */
  release(now: number): boolean {
    const waiting = this.waiting;
    if (waiting === null || waiting.opening.some((queued) => this.queue.includes(queued))) {
      this.cancel();
      return false;
    }
    this.waiting = null;
    this.play(waiting.rest, now);
    return true;
  }

  /** Closes a menu held open for a click that doesn't come, and ends its selection. */
  cancel(): void {
    const waiting = this.waiting;
    if (waiting !== null) {
      this.waiting = null;
      this.queue = this.queue.filter((queued) => !waiting.opening.includes(queued));
      this.menu.close();
      this.selection = { slot: null, spell: null };
    }
  }

  /** Closes the replay's menu, including one held open for its click. */
  closeMenu(): void {
    this.cancel();
    this.menu.close();
  }

  /** Runs the steps that are due, in order. */
  update(now: number): void {
    while (this.queue.length > 0 && this.queue[0]!.at <= now) {
      this.run(this.queue.shift()!.step, now);
    }
  }

  held(now: number): { readonly slot: number; readonly offset: Point } | null {
    const press = this.press;
    return press !== null && now < press.until ? { slot: press.slot, offset: { x: 0, y: 0 } } : null;
  }

  /** The point a replayed interface click rests on, which hovers what is there. */
  interfacePointer(now: number): Point | null {
    return this.pointer !== null && now < this.pointer.until ? this.pointer.point : null;
  }

  /**
   * Draws what shows over the interface: the cross on an interface click, and the menu with its line hovered, without
   * the call highlight, which only helps a live player.
   */
  drawOver(canvas: GuiCanvas, now: number, alpha: number): void {
    this.interfaceCross.draw(canvas, now);
    this.menu.draw(canvas, this.menu.pointOnLine(this.hoveredLine), undefined, alpha);
  }

  private enqueue(steps: readonly TimedStep[], now: number): QueuedStep[] {
    const queued = steps.map(({ afterMs, step }) => ({ at: now + afterMs, step }));
    this.queue.push(...queued);
    this.queue.sort((a, b) => a.at - b.at);
    return queued;
  }

  private run(step: ReplayStep, now: number): void {
    switch (step.kind) {
      case "tab":
        this.host.showTab(step.tab);
        break;
      case "select":
        this.selection = { slot: step.slot, spell: step.spell };
        break;
      case "press":
        this.press = { slot: step.slot, until: now + PRESS_MS };
        break;
      case "menu":
        this.menu.open(step.entries, step.point, this.host.size());
        this.hoveredLine = step.line;
        break;
      case "close-menu":
        this.menu.close();
        break;
      case "cross":
        this.host.showCross(step.point, step.red, now);
        break;
      case "interface":
        this.clickInterface(step.point, step.cross, now);
        break;
      case "emote":
        this.clickInterface(this.host.showEmote(step.index), true, now);
        break;
    }
  }

  private clickInterface(point: Point, cross: boolean, now: number): void {
    this.pointer = { point, until: now + POINTER_MS };
    if (cross) {
      this.interfaceCross.showAt(point, false, now);
    }
  }
}
