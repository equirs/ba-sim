import type { Point } from "../../render/camera";
import { SANS_FONT } from "../../render/fonts";
import type { ShownTutorial } from "../../sim/scripting/tutorial-log";
import { inView, labelPlaces, type LabelPlace, type OutlinedPoint } from "./label-places";
import { minimapMarks, outlinedPoints, type MinimapMark, type OutlineSources } from "./outlined-points";
import { slideElements } from "./slide-text";

const SVG = "http://www.w3.org/2000/svg";
const LABEL_FONT = `bold 14px ${SANS_FONT}`;
const ARROW_HEAD = 9;
const DOT_RADIUS = 3;

/**
 * Draws the shown tutorial over the game view: its outlines and labels, over the dimmed game if it dims, and its text.
 * The text goes under the client's interface, so hover text and menus draw over it, and over any outlines and labels it
 * meets.
 */
export class TutorialOverlay {
  // the outlines and labels, over the interface
  private readonly scene = document.createElementNS(SVG, "svg");
  // the same where the card covers them, under it
  private readonly covered = document.createElementNS(SVG, "svg");
  private readonly card = document.createElement("div");
  private readonly measure = document.createElement("canvas").getContext("2d")!;
  // the tutorial whose text the card holds, which keeps its elements so its links stay clickable
  private slide: ShownTutorial["slide"] | null = null;

  constructor(view: HTMLElement) {
    this.scene.classList.add("tutorial__scene");
    this.covered.classList.add("tutorial__scene", "tutorial__scene--covered");
    this.card.className = "tutorial__card slide";
    this.measure.font = LABEL_FONT;
    this.show(false);
    view.append(this.covered, this.card, this.scene);
  }

  /** Shows the tutorial, or nothing for null. */
  update(shown: ShownTutorial | null, sources: OutlineSources): void {
    this.show(shown !== null);
    if (shown === null) {
      this.slide = null;
      return;
    }
    if (shown.slide.title !== this.slide?.title || shown.slide.body !== this.slide.body) {
      this.slide = shown.slide;
      this.card.replaceChildren(...slideElements(shown.slide));
    }
    const size = sources.gui.view;
    const outlines = outlinedPoints(shown.points, sources).filter(({ polygon }) => inView(polygon, size));
    const labeled = outlines.filter(({ label }) => label !== "");
    const places = labelPlaces(labeled, size, (label) => this.measure.measureText(label).width);
    const marks = () => [
      ...outlines.map(({ polygon, color }) => outlineOf(polygon, color)),
      ...minimapMarks(shown.points, sources).flatMap(minimapMark),
      ...labeled.flatMap((point, i) => labelOf(point, places[i]!)),
    ];
    this.scene.replaceChildren(...(shown.dim ? dimmed(outlines) : []), ...marks());
    this.covered.replaceChildren(...marks());
    this.clipAroundCard(size);
  }

  // splits the marks at the card's edges between the two scenes
  private clipAroundCard({ width, height }: { readonly width: number; readonly height: number }): void {
    const { offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight } = this.card;
    const card = `M${left} ${top}h${offsetWidth}v${offsetHeight}h${-offsetWidth}z`;
    this.scene.style.clipPath = `path(evenodd, "M0 0h${width}v${height}h${-width}z${card}")`;
    this.covered.style.clipPath = `path("${card}")`;
  }

  private show(shown: boolean): void {
    this.card.hidden = !shown;
    // SVG elements have no `hidden` property
    [this.scene, this.covered].forEach((scene) => scene.toggleAttribute("hidden", !shown));
  }
}

// a dark sheet with holes at the outlines
function dimmed(outlines: readonly OutlinedPoint[]): SVGElement[] {
  const full = { width: "100%", height: "100%" };
  const mask = element("mask", { id: "tutorial-holes" });
  mask.append(
    element("rect", { ...full, fill: "white" }),
    ...outlines.map(({ polygon }) => element("polygon", { points: pointList(polygon), fill: "black" })),
  );
  return [mask, element("rect", { ...full, class: "tutorial__dim", mask: "url(#tutorial-holes)" })];
}

function outlineOf(polygon: readonly Point[], color: string): SVGElement {
  return element("polygon", { points: pointList(polygon), class: "tutorial__outline", stroke: color });
}

// a dot on the target, or an arrowhead at the map's edge toward one beyond it
function minimapMark({ at, beyond, color }: MinimapMark): SVGElement[] {
  if (beyond !== null) {
    return [arrowHead(at, beyond, color)];
  }
  return [element("circle", { cx: at.x, cy: at.y, r: DOT_RADIUS, class: "tutorial__head", fill: color })];
}

function labelOf({ label, color }: OutlinedPoint, { center, arrow }: LabelPlace): SVGElement[] {
  const { from, to } = arrow;
  const text = element("text", { x: center.x, y: center.y, class: "tutorial__label", fill: color });
  text.textContent = label;
  const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
  return [
    element("line", { x1: from.x, y1: from.y, x2: to.x, y2: to.y, class: "tutorial__arrow", stroke: color }),
    arrowHead(to, angle, color),
    text,
  ];
}

// an arrowhead whose tip is on the point, turned clockwise from right by the angle in degrees
function arrowHead(tip: Point, angle: number, color: string): SVGElement {
  const head = [
    { x: 0, y: 0 },
    { x: -ARROW_HEAD, y: -ARROW_HEAD / 2 },
    { x: -ARROW_HEAD, y: ARROW_HEAD / 2 },
  ];
  return element("polygon", {
    points: pointList(head),
    class: "tutorial__head",
    fill: color,
    transform: `translate(${tip.x} ${tip.y}) rotate(${angle})`,
  });
}

function pointList(points: readonly Point[]): string {
  return points.map(({ x, y }) => `${x},${y}`).join(" ");
}

function element(name: string, attributes: Record<string, string | number>): SVGElement {
  const created = document.createElementNS(SVG, name);
  Object.entries(attributes).forEach(([key, value]) => created.setAttribute(key, String(value)));
  return created;
}
