import { ScrollerInterfaces } from "../wave/scroller-interfaces";
import type { Target } from "../commands/commands";
import type { NpcRef } from "../commands/spells";
import { Inventory } from "./inventory";
import type { EggItem, PotionKind, WeaponKind } from "../items/items";
import type { CollisionMap } from "../map/collision-map";
import { findPath } from "./pathing";
import { sameTile, type Tile } from "../tile";
import type { PoisonCheck } from "../wave/food-calls";
import type { Trap } from "../wave/trap";
import type { BonesState } from "../items/jogre-bones";
import type { DestroyConfirm } from "../items/destroy-confirm";
import type { NuffsInterface } from "../items/nuffs-certificate";
import type { OpenRockDialog } from "../items/pet-rock";
import type { SpringUse } from "../items/healing-vial";
import { DEFAULT_PRETYPED_WRONG_PINS } from "../items/bank-pin";
import { Equipment } from "../combat/equipment";
import { SpecialAttack } from "../combat/special-attack";
import { PlayerHealth, REGEN_INTERVAL } from "../health/player-health";
import { categoryOf, defaultStyle, type WeaponCategory } from "../combat/weapons";
import { PlayerAppearance } from "./appearance";
import { type StallName } from "../wave/stalls";
import type { EggColor } from "../cannon/cannon";
import type { EggAim } from "../cannon/egg-targets";

/** Something that freezes the player through the tick it finishes on, e.g. a repair or a skillcape emote. */
export type Activity =
  | { readonly kind: "repair"; readonly trap: Trap; readonly finishesOn: number }
  | { readonly kind: "stall"; readonly stall: StallName; readonly startedOn: number; readonly finishesOn: number }
  | { readonly kind: "shoot"; readonly color: EggColor; readonly at: EggAim; readonly finishesOn: number }
  | { readonly kind: "convert"; readonly finishesOn: number }
  | { readonly kind: "spring"; readonly use: SpringUse; readonly finishesOn: number };

export class Player {
  running = true;
  /** The speed a ctrl-click set for the current path, which overrides `running` until the path ends or the run toggles. */
  pathRunning: boolean | null = null;
  /** The tile at the start of the current tick. */
  previousPosition: Tile;
  /** The tile at the start of the last tick. */
  positionLastTick: Tile;
  /** Whether penance walk through the player, since another player stepped off their tile after their last step. */
  phased = false;
  /** Whether the player spent this tick on an arrive delay, so their action comes before next tick's clicks. */
  arriving = false;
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
  /** The tick each boosting potion was last drunk, oldest first. */
  readonly drunkOn = new Map<PotionKind, number>();
  /** The first tick the player can drink another potion. */
  nextPotionOn = 0;
  /** The tick the player last felt a locator orb. */
  feltOrbOn: number | null = null;
  /** What the player is walking to operate, if anything. */
  interaction: Target | null = null;
  /** The call that the pending poisoned food was checked against, from the turn the player got next to the healer. */
  poisonCheck: PoisonCheck | null = null;
  /** The NPC the player last cast a spell at or attacked, which their red clicks keep from pathing under them. */
  castAt: NpcRef | null = null;
  /** The tick of the player's last interact click (a red click), or null once a walk or an inventory click ends it. */
  redClickedOn: number | null = null;
  /** Whether an inventory click read this tick drops the interaction once a pending action has had its chance to land. */
  dropsInteraction = false;
  /** The egg launcher whose menu the player has open, if any. */
  launcher: Tile | null = null;
  /** The destroy confirm the player has open or has just answered Yes on, if any. */
  destroyConfirm: DestroyConfirm | null = null;
  /** The Nuff's certificate interface open or about to open. A free player's clicks, other than chat, close it. */
  nuffsInterface: NuffsInterface | null = null;
  /** A teammate's open interface and those queued. The scroller's are in the wave's schedule. */
  readonly interfaces = new ScrollerInterfaces();
  /** The pet rock's chat interface the player last opened. It shows while it's also their open interface. */
  rockDialog: OpenRockDialog | null = null;
  /** The tick the bank PIN pad opened, or null while it's closed. */
  pinPadOpenedOn: number | null = null;
  /** Whether the open pad is the one a wrong PIN's stall opens again as it ends, which holds the player in place. */
  heldByPinPad = false;
  /** The wrong PINs entered in a row, before the wave or in it, which lengthen the stall each one starts. */
  wrongPins: number;
  /** Whether an interface held the player's action going into the tick, so the tick's clicks can still replace it. */
  actionHeld = false;
  /** Whether a click this tick set the interaction. */
  clickedThisTick = false;
  /** An activity in progress, which freezes the player until it finishes. */
  activity: Activity | null = null;
  /** The first tick the player's next attack can land. */
  attackReadyOn = 0;
  /** The eggs in a collector's collection bag. */
  eggBag: EggItem[] = [];
  readonly appearance = new PlayerAppearance();
  /** Ticks left of the zombie hand emote's movement stall, which still allows other actions. */
  stallTicks = 0;
  stalledLastTick = false;
  private stalledThisTick = false;
  private checkpoints: Tile[] = [];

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
    pretypedWrongPins = DEFAULT_PRETYPED_WRONG_PINS,
  ) {
    this.health = new PlayerHealth(firstRegenOn);
    this.wrongPins = pretypedWrongPins;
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
    this.appearance.forgetFace();
    this.checkpoints = findPath(map, this.position, target);
  }

  follow(checkpoints: Tile[]): void {
    this.checkpoints = checkpoints;
  }

  /** Closes Nuff's certificate and the PIN pad, as an interface the scroller's queue opens does. */
  closeMainModals(): void {
    this.nuffsInterface = null;
    this.closePinPad();
  }

  closePinPad(): void {
    this.pinPadOpenedOn = null;
    this.heldByPinPad = false;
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
    if (this.stepsThisTick.length > 0) {
      this.appearance.stepped();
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

  /** Toggles the run setting, which also ends a ctrl-click's speed for the current path. */
  toggleRun(): void {
    this.running = !this.running;
    this.pathRunning = null;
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
