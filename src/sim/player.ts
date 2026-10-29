import type { Target } from "./commands";
import { Inventory } from "./inventory";
import type { CollisionMap } from "./map/collision-map";
import { findPath } from "./pathing";
import { sameTile, type Tile } from "./tile";
import type { Trap } from "./trap";

/** An action animation, which teammates see too. A reach is a pickup from an adjacent tile. */
export type PlayerAnimation = { readonly kind: "stock" | "repair" | "emote" | "reach"; readonly tick: number };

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
  /** The action animation the player last started. */
  animation: PlayerAnimation | null = null;
  /** Ticks left of an emote's movement stall. */
  stallTicks = 0;
  stalledLastTick = false;
  private stalledThisTick = false;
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
    this.stalledLastTick = this.stalledThisTick;
    this.stalledThisTick = false;
    this.previousPosition = this.position;
    this.stepsThisTick = [];
  }

  /** Uses up a tick of an emote stall, if one is running. Returns whether the stall held the player this tick. */
  holdForStall(): boolean {
    if (this.stallTicks === 0) {
      return false;
    }
    this.stallTicks--;
    this.stalledThisTick = true;
    return true;
  }

  /** Takes up to two steps along the path when running, or one when walking. A step ends any action animation. */
  move(map: CollisionMap): void {
    const steps = this.running ? 2 : 1;
    for (let i = 0; i < steps && this.checkpoints.length > 0; i++) {
      this.step(map, this.checkpoints[0]!);
    }
    if (this.stepsThisTick.length > 0) {
      this.animation = null;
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
