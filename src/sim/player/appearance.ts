import type { GearKind, StallShield } from "../items/items";
import { sameTile, type Tile } from "../tile";
import { addSteps, type HeldWalk } from "./held-walk";

/**
 * An action animation, which teammates see too. A reach is a pickup from an adjacent tile. A Skill Cape emote keeps the
 * cape it plays for.
 */
export type PlayerAnimation = { readonly kind: ActionAnimation; readonly tick: number; readonly cape?: GearKind };

export type ActionAnimation =
  | "stock"
  | "repair"
  | "emote"
  | "shrink"
  | "preach"
  | "scan"
  | "stroke"
  | "stay"
  | "fetch"
  | "uri"
  | "skillcape"
  | "reach"
  | "low-alch"
  | "high-alch"
  | "shoot"
  | "attack"
  | "spec";

// a step doesn't end these. The client plays an alch over the player's movement, and holds the model for the shrink
const PLAYS_WHILE_MOVING: ReadonlySet<ActionAnimation> = new Set(["low-alch", "high-alch", "shrink"]);
const HOLDS_MODEL: ActionAnimation = "shrink";

/**
 * Returns whether the animation shows with the cape worn: any but a Skill Cape emote, which shows only while its own cape
 * is worn, so wearing another cape after it doesn't start that cape's emote.
 */
export function showsWithCape(animation: PlayerAnimation, worn: GearKind | undefined): boolean {
  return animation.kind !== "skillcape" || animation.cape === worn;
}

interface MovedPlayer {
  readonly previousPosition: Tile;
  readonly position: Tile;
  readonly stepsThisTick: readonly Tile[];
}

/** What the server shows other clients of a player besides their tile and gear. The game's rules never read it. */
export class PlayerAppearance {
  /** The action animation the player last started. */
  animation: PlayerAnimation | null = null;
  /** The shield whose Wield graphic the player last showed, which plays over any animation. */
  graphic: { readonly shield: StallShield; readonly tick: number } | null = null;
  /** The tile the player turned to face since their last step, if any. */
  facing: Tile | null = null;
  /** The steps the player's model has yet to catch up on since an animation held it, if any. */
  heldWalk: HeldWalk | null = null;
  private faceRequest: Tile | null = null;

  /** Starts an action animation on the tick. */
  play(kind: ActionAnimation, tick: number): void {
    this.animation = { kind, tick };
  }

  /** Starts the Skill Cape emote of the worn cape on the tick. */
  playCapeEmote(cape: GearKind, tick: number): void {
    this.animation = { kind: "skillcape", tick, cape };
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

  /** Settles the player's turn and their model's walk after they moved. */
  endTick(player: MovedPlayer, tick: number): void {
    this.settleFacing(player);
    this.trackHeldWalk(player, tick);
  }

  // adds the tick's steps to the ones the model has to catch up on, starting on the tick an animation holds it
  private trackHeldWalk({ previousPosition, stepsThisTick }: MovedPlayer, tick: number): void {
    if (this.animation?.kind === HOLDS_MODEL && this.animation.tick === tick) {
      this.heldWalk = { startedOn: tick, from: previousPosition, steps: [] };
    }
    this.heldWalk = this.heldWalk === null ? null : addSteps(this.heldWalk, stepsThisTick);
  }

  // turns to the requested tile if the player stood still this tick, or forgets the last turn if they stepped
  private settleFacing({ position, stepsThisTick }: MovedPlayer): void {
    if (stepsThisTick.length > 0) {
      this.facing = null;
    } else if (this.faceRequest !== null) {
      // a target on the player's own tile leaves them facing the way they were
      this.facing = sameTile(this.faceRequest, position) ? this.facing : this.faceRequest;
      this.faceRequest = null;
    }
  }
}
