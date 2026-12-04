import type { StallShield } from "../items/items";
import { sameTile, type Tile } from "../tile";

/** An action animation, which teammates see too. A reach is a pickup from an adjacent tile. */
export type PlayerAnimation = { readonly kind: ActionAnimation; readonly tick: number };

export type ActionAnimation =
  | "stock"
  | "repair"
  | "emote"
  | "shrink"
  | "preach"
  | "uri"
  | "skillcape"
  | "reach"
  | "low-alch"
  | "high-alch"
  | "shoot"
  | "attack"
  | "spec";

// the client plays these over the player's movement, so a step doesn't end them
const PLAYS_WHILE_MOVING: ReadonlySet<ActionAnimation> = new Set(["low-alch", "high-alch"]);

/** What the server shows other clients of a player besides their tile and gear. The game's rules never read it. */
export class PlayerAppearance {
  /** The action animation the player last started. */
  animation: PlayerAnimation | null = null;
  /** The shield whose Wield graphic the player last showed, which plays over any animation. */
  graphic: { readonly shield: StallShield; readonly tick: number } | null = null;
  /** The tile the player turned to face since their last step, if any. */
  facing: Tile | null = null;
  private faceRequest: Tile | null = null;

  /** Starts an action animation on the tick. */
  play(kind: ActionAnimation, tick: number): void {
    this.animation = { kind, tick };
  }

  /** Asks the player to face a tile, e.g. an object they clicked. The client turns them once they stand still. */
  face(at: Tile): void {
    this.faceRequest = at;
  }

  /** Drops a turn asked for before a new walk. */
  forgetFace(): void {
    this.faceRequest = null;
  }

  /** Ends the action animation a step interrupts. */
  stepped(): void {
    if (this.animation !== null && !PLAYS_WHILE_MOVING.has(this.animation.kind)) {
      this.animation = null;
    }
  }

  /** Turns to the requested tile if the player stood still this tick, or forgets the last turn if they stepped. */
  settleFacing({ position, stepsThisTick }: { position: Tile; stepsThisTick: readonly Tile[] }): void {
    if (stepsThisTick.length > 0) {
      this.facing = null;
    } else if (this.faceRequest !== null) {
      // a target on the player's own tile leaves them facing the way they were
      this.facing = sameTile(this.faceRequest, position) ? this.facing : this.faceRequest;
      this.faceRequest = null;
    }
  }
}
