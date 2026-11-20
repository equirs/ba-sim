import type { Target } from "./commands";
import { Inventory } from "./inventory";
import type { EggItem, PotionKind, StallShield, WeaponKind } from "./items";
import type { CollisionMap } from "./map/collision-map";
import { findPath } from "./pathing";
import { sameTile, type Tile } from "./tile";
import type { Trap } from "./trap";
import type { BonesState } from "./jogre-bones";
import type { DestroyConfirm } from "./destroy-confirm";
import type { NuffsInterface } from "./nuffs-certificate";
import { Equipment } from "./combat/equipment";
import { SpecialAttack } from "./combat/special-attack";
import { PlayerHealth, REGEN_INTERVAL } from "./health/player-health";
import { categoryOf, defaultStyle, type WeaponCategory } from "./combat/weapons";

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

/** Something that freezes the player through the tick it finishes on, e.g. a repair or a skillcape emote. */
export type Activity =
  | { readonly kind: "repair"; readonly trap: Trap; readonly finishesOn: number }
  | { readonly kind: "stall"; readonly finishesOn: number }
  | { readonly kind: "shoot"; readonly finishesOn: number }
  | { readonly kind: "convert"; readonly finishesOn: number };

export class Player {
  running = true;
  /** The speed a ctrl-click set for the current path, which overrides `running` until the path ends. */
  pathRunning: boolean | null = null;
  /** The tile at the start of the current tick. */
  previousPosition: Tile;
  /** The tile at the start of the last tick. */
  positionLastTick: Tile;
  /** Whether penance walk through the player, since another player stepped off their tile after their last step. */
  phased = false;
  /** Whether the player spent this tick on an arrive delay, so their action comes before next tick's clicks. */
  arriving = false;
  /** The tick an action that landed before the tick's clicks holds the player, so a walk clicked then starts a tick later. */
  heldOn: number | null = null;
  /** Each tile entered this tick, in order. */
  stepsThisTick: Tile[] = [];
  movedLastTick = false;
  bones: BonesState = { clawsOn: null, burn: null };
  /** The tick the player last cast alchemy, which reopens the client's spellbook tab. */
  alchedOn: number | null = null;
  readonly inventory = new Inventory();
  readonly equipment = new Equipment();
  // the combat tab button picked in each weapon category
  private readonly stylesPicked = new Map<WeaponCategory, number>();
  readonly spec = new SpecialAttack();
  /** The boosting potions drunk, whose boosts last the wave. */
  readonly drunk = new Set<PotionKind>();
  /** The first tick the player can drink another potion. */
  nextPotionOn = 0;
  /** What the player is walking to operate, if anything. */
  interaction: Target | null = null;
  /** The egg launcher whose menu the player has open, if any. */
  launcher: Tile | null = null;
  /** The destroy confirm the player has open or has just answered Yes on, if any. */
  destroyConfirm: DestroyConfirm | null = null;
  /** The Nuff's certificate interface open or about to open. A free player's clicks, other than chat, close it. */
  nuffsInterface: NuffsInterface | null = null;
  /** Whether a click this tick set the interaction. */
  clickedThisTick = false;
  /** An activity in progress, which freezes the player until it finishes. */
  activity: Activity | null = null;
  /** The first tick the player's next attack can land. */
  attackReadyOn = 0;
  /** The eggs in a collector's collection bag. */
  eggBag: EggItem[] = [];
  /** The action animation the player last started. */
  animation: PlayerAnimation | null = null;
  /** The shield whose Wield graphic the player last showed, which plays over any animation. */
  graphic: { readonly shield: StallShield; readonly tick: number } | null = null;
  /** Ticks left of the zombie hand emote's movement stall, which still allows other actions. */
  stallTicks = 0;
  stalledLastTick = false;
  /** The tile the player turned to face since their last step, if any. */
  facing: Tile | null = null;
  private stalledThisTick = false;
  private checkpoints: Tile[] = [];
  private faceRequest: Tile | null = null;

  /** The combat tab button picked for the worn weapon's category, from 0 at the top left. */
  get attackStyle(): number {
    return this.styleFor(this.equipment.weapon);
  }

  set attackStyle(button: number) {
    this.stylesPicked.set(categoryOf(this.equipment.weapon), button);
  }

  /** Returns the combat tab button picked for the weapon's category, which the weapon starts on when wielded. */
  styleFor(weapon: WeaponKind | null): number {
    const category = categoryOf(weapon);
    return this.stylesPicked.get(category) ?? defaultStyle(category);
  }

  readonly health: PlayerHealth;

  /** Takes the start tile and the wave tick the player's regen timer first heals on. */
  constructor(
    public position: Tile,
    firstRegenOn = REGEN_INTERVAL,
  ) {
    this.health = new PlayerHealth(firstRegenOn);
    this.previousPosition = position;
    this.positionLastTick = position;
  }

  /** Returns the end of the current path, if any. */
  get destination(): Tile | null {
    return this.checkpoints.at(-1) ?? null;
  }

  get path(): readonly Tile[] {
    return this.checkpoints;
  }

  walkTo(map: CollisionMap, target: Tile): void {
    this.faceRequest = null;
    this.checkpoints = findPath(map, this.position, target);
  }

  /** Asks the player to face a tile, e.g. an object they clicked. The client turns them once they stand still. */
  requestFace(t: Tile): void {
    this.faceRequest = t;
  }

  /** Turns to the requested tile if the player stood still this tick, or forgets the last turn if they stepped. */
  settleFacing(): void {
    if (this.stepsThisTick.length > 0) {
      this.facing = null;
    } else if (this.faceRequest !== null) {
      // a target on the player's own tile leaves them facing the way they were
      this.facing = sameTile(this.faceRequest, this.position) ? this.facing : this.faceRequest;
      this.faceRequest = null;
    }
  }

  follow(checkpoints: Tile[]): void {
    this.checkpoints = checkpoints;
  }

  stop(): void {
    this.checkpoints = [];
  }

  beginTick(): void {
    this.movedLastTick = this.stepsThisTick.length > 0;
    this.clickedThisTick = false;
    this.stalledLastTick = this.stalledThisTick;
    this.stalledThisTick = false;
    this.positionLastTick = this.previousPosition;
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

  /** Takes up to two steps along the path when running, or one when walking. A step ends most action animations. */
  move(map: CollisionMap): void {
    const steps = (this.pathRunning ?? this.running) ? 2 : 1;
    for (let i = 0; i < steps && this.checkpoints.length > 0; i++) {
      this.step(map, this.checkpoints[0]!);
    }
    if (this.stepsThisTick.length > 0 && this.animation !== null && !PLAYS_WHILE_MOVING.has(this.animation.kind)) {
      this.animation = null;
    }
    // a target the player still walks to may repath, e.g. one that moves
    if (this.checkpoints.length === 0 && this.interaction === null) {
      this.pathRunning = null;
    }
  }

  /** Sets the speed for a path a click just started. Ctrl inverts the run setting until the path ends. */
  setPathSpeed(ctrl: boolean | undefined): void {
    this.pathRunning = ctrl === true ? !this.running : null;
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
