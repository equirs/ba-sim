import type { Camera, Vector3 } from "three";
import type { TextRun } from "../text-run";

/** Text at a point, in one color or in colored runs. `counts` sets the runs slightly apart, e.g. egg counts. */
export type Label = {
  readonly at: Vector3;
  readonly small?: boolean;
  readonly counts?: boolean;
  readonly opacity?: number;
} & ({ readonly text: string; readonly color: string } | { readonly runs: readonly TextRun[] });

/** Draws text over the 3D view as HTML, e.g. runners' overhead text. */
export class LabelLayer {
  readonly root: HTMLElement;
  private readonly divs: HTMLElement[] = [];

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.className = "view__labels";
    parent.append(this.root);
  }

  show(labels: readonly Label[], camera: Camera, size: { width: number; height: number }): void {
    labels.forEach((label, i) => {
      const div = this.divs[i] ?? this.addDiv();
      const projected = label.at.clone().project(camera);
      div.hidden = projected.z > 1;
      div.style.left = `${((projected.x + 1) / 2) * size.width}px`;
      div.style.top = `${((1 - projected.y) / 2) * size.height}px`;
      const runs = "runs" in label ? label.runs : [label];
      div.classList.toggle("view__label--small", label.small === true);
      div.classList.toggle("view__label--counts", label.counts === true);
      div.style.opacity = label.opacity === undefined ? "" : `${label.opacity}`;
      div.replaceChildren(...runs.map(({ text, color }) => colored(text, color)));
    });
    this.divs.slice(labels.length).forEach((div) => (div.hidden = true));
  }

  private addDiv(): HTMLElement {
    const div = document.createElement("div");
    div.className = "view__label";
    this.root.append(div);
    this.divs.push(div);
    return div;
  }
}

function colored(text: string, color: string): HTMLSpanElement {
  const span = document.createElement("span");
  span.style.color = color;
  span.textContent = text;
  return span;
}
