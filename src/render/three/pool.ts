import type { Object3D } from "three";

/** Reuses scene objects from frame to frame. Each frame takes what it needs, then `finish` hides the rest. */
export class Pool<T extends Object3D> {
  private readonly items: T[] = [];
  private used = 0;

  constructor(
    private readonly parent: Object3D,
    private readonly create: () => T,
  ) {}

  take(): T {
    let item = this.items[this.used];
    if (item === undefined) {
      item = this.create();
      this.items.push(item);
      this.parent.add(item);
    }
    item.visible = true;
    this.used++;
    return item;
  }

  finish(): void {
    this.items.slice(this.used).forEach((item) => (item.visible = false));
    this.used = 0;
  }
}
