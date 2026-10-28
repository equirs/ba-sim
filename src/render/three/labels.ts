import type { Camera, Vector3 } from "three";

export interface Label {
  readonly text: string;
  readonly at: Vector3;
  readonly color: string;
}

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
      div.style.color = label.color;
      div.textContent = label.text;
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
