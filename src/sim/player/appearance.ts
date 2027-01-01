import type { GearKind, StallShield } from "../items/items";
import { sameTile, type Tile } from "../tile";
import { addSteps, HOLD_CYCLES, type HeldWalk } from "./held-walk";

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
  | "load"
  | "convert"
  | "drink"
  | "fill-vial"
  | "use-vial"
  | "drink-spring"
  | "wield"
  | "low-alch"
  | "high-alch"
  | "shoot"
  | "attack"
  | "spec";

// a step doesn't end these, which the client plays over the player's movement, nor the ones that hold the model
const PLAYS_OVER_MOVEMENT: ReadonlySet<ActionAnimation> = new Set([
  "low-alch",
  "high-alch",
  "attack",
  "spec",
  "drink",
  "reach",
]);
// enough for the dispensers' 9 tick animation, which attacks don't replace
const KEPT_TICKS = 10;

/** A graphic that shows on a player from the tick, over any animation. */
export interface PlayerGraphic {
  readonly kind: StallShield | "divine-potion";
  readonly tick: number;
}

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
  /** The graphic the player last showed. */
  graphic: PlayerGraphic | null = null;
  /** The tile the player turned to face since their last step, if any. */
  facing: Tile | null = null;
  /** The steps the player's model has yet to catch up on since an animation held it, if any. */
  heldWalk: HeldWalk | null = null;
  private recent: readonly PlayerAnimation[] = [];
  private faceRequest: Tile | null = null;

  /** The action animation the player last started. */
  get animation(): PlayerAnimation | null {
    return this.recent.at(-1) ?? null;
  }

  /** The action animations of the last few ticks, oldest first. The client can keep an earlier one over the last. */
  get animations(): readonly PlayerAnimation[] {
    return this.recent;
  }

  /** Starts an action animation on the tick. */
  play(kind: ActionAnimation, tick: number): void {
    this.start({ kind, tick });
  }

  /** Starts the Skill Cape emote of the worn cape on the tick. */
  playCapeEmote(cape: GearKind, tick: number): void {
    this.start({ kind: "skillcape", tick, cape });
  }

  /** Ends the player's action animations. */
  endAnimations(): void {
    this.recent = [];
  }

  /** Shows a graphic on the player from the tick. */
  showGraphic(kind: PlayerGraphic["kind"], tick: number): void {
    this.graphic = { kind, tick };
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
    this.recent = this.animation !== null && outlivesStep(this.animation) ? this.recent.filter(outlivesStep) : [];
  }

  /** Settles the player's turn and their model's walk after they moved. */
  endTick(player: MovedPlayer, tick: number): void {
    this.settleFacing(player);
    this.trackHeldWalk(player, tick);
  }

  private start(animation: PlayerAnimation): void {
    this.recent = [...this.recent.filter(({ tick }) => animation.tick - tick < KEPT_TICKS), animation];
  }

  // adds the tick's steps to the ones the model has to catch up on, starting on the tick an animation holds it
  private trackHeldWalk({ previousPosition, stepsThisTick }: MovedPlayer, tick: number): void {
    const cycles = this.animation?.tick === tick ? HOLD_CYCLES[this.animation.kind] : undefined;
    if (cycles !== undefined) {
      this.heldWalk = { startedOn: tick, cycles, from: previousPosition, steps: [] };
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

function outlivesStep({ kind }: PlayerAnimation): boolean {
  return PLAYS_OVER_MOVEMENT.has(kind) || HOLD_CYCLES[kind] !== undefined;
}
