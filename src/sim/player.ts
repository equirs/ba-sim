import type { Target } from "./commands";
import { Inventory } from "./inventory";
import type { CollisionMap } from "./map/collision-map";
import { findPath } from "./pathing";
import { sameTile, type Tile } from "./tile";
import type { Trap } from "./trap";

/** Something that stalls the player until it finishes, e.g. a repair. */
export type Activity = { readonly kind: "repair"; readonly trap: Trap; readonly finishesOn: number };

export class Player {
  running = true;
  /** The tile at the start of the current tick. */
  previousPosition: Tile;
  /** Each tile entered this tick, in order. */
  stepsThisTick: Tile[] = [];
  movedLastTick = false;
  readonly inventory = new Inventory();
  /** What the player is walking to operate, if anything. */
  interaction: Target | null = null;
  /** An activity in progress, which stalls the player until it finishes. */
  activity: Activity | null = null;
  /** Ticks left of an emote's movement stall. */
  stallTicks = 0;
  private checkpoints: Tile[] = [];

  constructor(public position: Tile) {
    this.previousPosition = position;
  }

  /** Returns the end of the current path, if any. */
  get destination(): Tile | null {
    return this.checkpoints.at(-1) ?? null;
  }

  get path(): readonly Tile[] {
    return this.checkpoints;
  }

  walkTo(map: CollisionMap, target: Tile): void {
    this.checkpoints = findPath(map, this.position, target);
  }

  follow(checkpoints: Tile[]): void {
    this.checkpoints = checkpoints;
  }

  stop(): void {
    this.checkpoints = [];
  }

  beginTick(): void {
    this.movedLastTick = this.stepsThisTick.length > 0;
    this.previousPosition = this.position;
    this.stepsThisTick = [];
  }

  /** Takes up to two steps along the path when running, or one when walking. */
  move(map: CollisionMap): void {
    const steps = this.running ? 2 : 1;
    for (let i = 0; i < steps && this.checkpoints.length > 0; i++) {
      this.step(map, this.checkpoints[0]!);
    }
  }

  private step(map: CollisionMap, target: Tile): void {
    const dx = Math.sign(target.x - this.position.x);
    const dy = Math.sign(target.y - this.position.y);
    if (!map.canStep(this.position, dx, dy)) {
      this.stop();
      return;
    }
    this.position = { x: this.position.x + dx, y: this.position.y + dy };
    this.stepsThisTick.push(this.position);
    if (sameTile(this.position, target)) {
      this.checkpoints.shift();
    }
  }
}
