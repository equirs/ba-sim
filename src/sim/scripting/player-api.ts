import type { EggColor } from "../cannon/cannon";
import type { EggAim } from "../cannon/egg-targets";
import type { Command, Target } from "../commands/commands";
import type { Game, Role } from "../game";
import { showsInChatbox, type ChatChannel } from "../wave/chat";
import { callToTell, CHAT_CALL_LETTERS, HORNS, isAttackStyle, knownCall, type HornCall } from "../wave/horn-calls";
import type { ItemKind } from "../items/items";
import type { Player } from "../player/player";
import { previewMovement } from "../player/prediction";
import type { Direction } from "../penance/runners/runner";
import { waveTick } from "../wave/schedule";
import type { StallName } from "../wave/stalls";
import { sameTile, type Tile } from "../tile";
import type * as BaSim from "./module/core/api";
import type { ScriptSteps } from "./module/core/api";
import { busyNextTick, callGoesOut, holdsForFirstCall, type FirstCall } from "./call-timing";
import { TeamCalls } from "./team-calls";
import type { SeatsShared, TeamPlans } from "./team-plans";
import { sureNextSpawn } from "./next-spawn";
import { predictedStallEnd, scrollerOf, stallEndCall, TYPED_TIME } from "./stall-knowledge";
import { typedTime } from "./module/core/time";
import { Clicks } from "./clicks";
import { stallCapeWield, stallClicks } from "./stall-clicks";
import type { LineWait } from "./line-trace";
import { markChange, type MarkChange } from "./script-marks";
import { gameTargets, shownTutorial, type ShownTutorial } from "./tutorial-log";
import { GameView, missedReservesOf, type TeamMember } from "./game-view";
import { PlayerView } from "./player-view";

export interface ScriptNote {
  readonly label: string;
  readonly tick: number;
}

// how long a wait without a limit takes to fail the script, since what it waits for won't happen
const WAIT_LIMIT = 300;

/**
 * The script API of one player. `Heard` is the kind of call the role hears, e.g. food for a defender, and `ToTell` the
 * kind it tells.
 */
export class PlayerApi<Heard extends HornCall = HornCall, ToTell extends HornCall = HornCall>
  implements BaSim.PlayerApi
{
  /** Points the script recorded with `note`. */
  readonly notes: ScriptNote[] = [];
  /** The tiles the script marked and unmarked. */
  readonly markChanges: MarkChange[] = [];
  /** The tutorials the script showed. */
  readonly tutorials: ShownTutorial[] = [];
  /** Where the script waited, which its loader records. */
  readonly waits: LineWait[] = [];
  readonly clicks: Clicks;
  readonly game: GameView;
  readonly me: PlayerView;
  // # fields, unlike TypeScript's private ones, are out of a script's reach at runtime
  readonly #game: Game;
  readonly #player: Player;
  readonly #role: Role;
  readonly #team: readonly TeamMember[];
  #calling = false;
  #firstCall: FirstCall = "role";
  // the call change whose call the seat typed in friends chat, after alching its horn
  #chattedOn: number | null = null;
  // messages the script typed, which go out with its next commands
  #typed: Command[] = [];
  readonly #teamCalls: TeamCalls;
  readonly #plans: TeamPlans | null;

  /** Takes the team in slot order, and penance views shared with the other seats' scripts, if any. */
  constructor(game: Game, me: TeamMember, team: readonly TeamMember[], shared: SeatsShared | null = null) {
    this.#plans = shared?.plans ?? null;
    this.#teamCalls = new TeamCalls(this.#plans);
    this.#game = game;
    this.#player = me.player;
    this.#role = me.role;
    this.#team = team;
    this.game = new GameView(game, team, me.player, shared);
    this.me = new PlayerView(game, me.player, me.slot);
    this.clicks = new Clicks(me.player);
  }

  get tick(): number {
    return this.game.tick;
  }

  get time(): number {
    return this.game.time;
  }

  get heard(): Heard | null {
    return knownCall(this.#game, this.#player) as Heard | null;
  }

  get toTell(): ToTell | null {
    return callToTell(this.#game, this.#role) as ToTell | null;
  }

  *hearCall(): ScriptSteps<Heard> {
    yield* this.waitFor(() => this.heard !== null, "to hear a call");
    return this.heard!;
  }

  // the heard item, for drops that don't name one
  *#hearItem(): ScriptSteps<ItemKind> {
    const call = yield* this.hearCall();
    if (isAttackStyle(call)) {
      throw new Error("An attacker hears a style, so a drop must name its item");
    }
    return call;
  }

  mark(at: Tile, label?: string, color?: string): void {
    this.markChanges.push(markChange(this.tick, at, { label, color }));
  }

  unmark(at: Tile): void {
    this.markChanges.push(markChange(this.tick, at, null));
  }

  showTutorial(slide: BaSim.TutorialSlide, options?: BaSim.TutorialOptions): void {
    this.tutorials.push(shownTutorial(this.tick, slide, options, gameTargets(this.#game, this.#team, this.game)));
  }

  keepCalling({ firstCall = "role" }: { readonly firstCall?: FirstCall } = {}): void {
    this.#calling = true;
    this.#firstCall = firstCall;
  }

  holdCalls(): void {
    this.#calling = false;
  }

  /** Returns whether the seat must make the wave's first call before its script's next clicks go out. */
  get holdsForFirstCall(): boolean {
    return this.#calling && holdsForFirstCall(this.#game, this.#player, this.#role);
  }

  get chatMessages(): BaSim.ChatMessageView[] {
    return this.#game.messages.flatMap((message) => {
      const sender = this.#team.find(({ player }) => player === message.from);
      if (message.channel === undefined || sender === undefined || !showsInChatbox(message, this.#player)) {
        return [];
      }
      const { tick, channel, text } = message;
      return [{ tick, channel, from: sender.slot, role: sender.role, text }];
    });
  }

  /**
   * Returns the messages the script typed since its last commands, and the call the seat owes if it goes out now. A horn
   * call drops the action the player walks to, so the player clicks it again on the same tick.
   */
  dueCalls(sent: readonly Command[]): Command[] {
    const typed = this.#typed;
    this.#typed = [];
    const caller = { player: this.#player, role: this.#role, sent, first: this.#firstCall };
    const calls = callGoesOut(this.#game, caller) ? this.#owedCall() : [];
    const told = calls.some(({ type }) => type === "tell");
    return [...typed, ...this.#owedTeamCalls(typed), ...calls, ...(told ? this.clicks.again() : [])];
  }

  /**
   * Returns the call the seat owes, if it keeps calling and hasn't told the current call since the change: by horn, or
   * in friends chat for a healer who alched the horn.
   */
  #owedCall(): Command[] {
    const call = callToTell(this.#game, this.#role);
    if (!this.#calling || call === null || this.#game.horns.toldBy(this.#player) === call) {
      return [];
    }
    if (this.#player.inventory.count(HORNS[this.#role].horn) > 0) {
      return busyNextTick(this.#game, this.#player) ? [] : [this.clicks.tell(call)];
    }
    const typed = CHAT_CALL_LETTERS[call];
    const changedOn = this.#game.callChangedOn;
    if (this.#role !== "healer" || typed === undefined || this.#chattedOn === changedOn) {
      return [];
    }
    this.#chattedOn = changedOn;
    return [this.clicks.chat(typed)];
  }

  // A scroller who keeps calling types the end of a stall that holds a call change, with its click. A time the script
  // typed for the tick stands in for it.
  #stallEndCall(name: StallName): Command[] {
    const typedTime = this.#typed.some((command) => command.type === "chat" && TYPED_TIME.test(command.text));
    if (!this.#calling || scrollerOf(this.#game) !== this.#player || typedTime) {
      return [];
    }
    const call = stallEndCall(this.#game, this.#player, name);
    return call === null ? [] : [this.clicks.chat(call)];
  }

  #owedTeamCalls(sent: readonly Command[]): Command[] {
    if (!this.#calling) {
      return [];
    }
    const caller = {
      player: this.#player,
      role: this.#role,
      missedReserves: missedReservesOf(this.game),
      typed: sent.flatMap((command) => (command.type === "chat" ? [command.text] : [])),
      sureSpawn: () => sureNextSpawn(this, this.#game.healers.counts.cap),
    };
    return this.#teamCalls.due(this.#game, caller, this.#team).map((text) => this.clicks.chat(text));
  }

  callStallEnd(name: StallName): void {
    this.chat(typedTime(predictedStallEnd(this.#game, this.#player, name)));
  }

  note(label: string): void {
    this.notes.push({ label, tick: this.tick });
  }

  *send(...commands: Command[]): ScriptSteps {
    yield commands;
  }

  *wait(ticks = 1): ScriptSteps {
    for (let i = 0; i < ticks; i++) {
      yield [];
    }
  }

  *waitUntil(condition: () => boolean, limit?: number): ScriptSteps<boolean> {
    if (limit === undefined) {
      yield* this.waitFor(condition, "for a condition");
      return true;
    }
    for (let i = 0; i < limit && !condition(); i++) {
      yield [];
    }
    return condition();
  }

  *waitUntilTime(seconds: number): ScriptSteps {
    yield* this.waitUntil(() => this.tick >= waveTick(seconds), Infinity);
  }

  *startWalking(to: Tile): ScriptSteps {
    yield* this.send(this.clicks.walk(to));
  }

  *shoot(launcher: Tile, egg: EggColor, at: EggAim): ScriptSteps {
    if (!this.me.launcherOpen) {
      yield* this.send(this.clicks.openLauncher(launcher));
      yield* this.waitFor(() => this.me.launcherOpen || this.me.idle, "for the launcher's menu");
    }
    yield* this.send(this.clicks.fire(egg, at));
    yield* this.waitFor(() => this.me.idle, "for the shot's stall");
  }

  *waitUntilOn(at: Tile): ScriptSteps {
    yield* this.waitFor(() => sameTile(this.me.position, at), `to stand on (${at.x}, ${at.y})`);
  }

  *walkTo(to: Tile): ScriptSteps {
    yield* this.startWalking(to);
    const arrived = () => sameTile(this.me.position, to) || this.me.destination === null;
    yield* this.waitFor(arrived, `to walk to (${to.x}, ${to.y})`);
  }

  ticksToArrive(): number {
    return previewMovement(this.#game, this.#player, []).landings.length;
  }

  previewLandings(...commands: Command[]): Tile[] {
    const named = commands.map((command) => this.game.withTrueIds(command));
    return previewMovement(this.#game, this.#player, named).landings.map(({ x, y }) => ({ x, y }));
  }

  previewSteps(...commands: Command[]): Tile[] {
    const named = commands.map((command) => this.game.withTrueIds(command));
    return previewMovement(this.#game, this.#player, named).steps.map(({ x, y }) => ({ x, y }));
  }

  *drop(count: number, kind?: ItemKind, perTick = 1): ScriptSteps {
    // the sandbox passes a missing kind as null
    const named = kind ?? null;
    const { item, walkOn } = named === null ? yield* this.#hearItemHere() : { item: named, walkOn: null };
    const commands = this.clicks.drop(item, count);
    for (let i = 0; i < commands.length; i += perTick) {
      const last = i + perTick >= commands.length;
      yield [...commands.slice(i, i + perTick), ...(last && walkOn !== null ? [this.clicks.walk(walkOn)] : [])];
    }
  }

  // the heard item, stopped on the player's tile until it's heard, and the destination to walk on to after the drop
  *#hearItemHere(): ScriptSteps<{ item: ItemKind; walkOn: Tile | null }> {
    const walkOn = this.heard === null ? this.me.destination : null;
    if (walkOn !== null) {
      yield [this.clicks.walk(this.me.position)];
    }
    return { item: yield* this.#hearItem(), walkOn };
  }

  *dropOnArrival(count: number, thenWalkTo: Tile | (() => Tile | null) | null = null, kind?: ItemKind): ScriptSteps {
    yield* this.waitFor(() => this.ticksToArrive() === 0, "to arrive");
    const dropped = kind ?? (yield* this.#hearItem());
    const next = typeof thenWalkTo === "function" ? thenWalkTo() : thenWalkTo;
    yield [...this.clicks.drop(dropped, count), ...(next === null ? [] : [this.clicks.walk(next)])];
  }

  *dropAndWalk(count: number, to: Tile, kind?: ItemKind): ScriptSteps {
    const item = kind ?? (yield* this.#hearItemHere()).item;
    yield [...this.clicks.drop(item, count), this.clicks.walk(to)];
  }

  *take(at: Tile, kind: ItemKind): ScriptSteps {
    const before = this.me.count(kind);
    yield* this.operate({ kind: "ground-item", tile: at, item: kind }, () => this.me.count(kind) > before);
  }

  *emote(): ScriptSteps {
    yield* this.send(this.clicks.emote());
  }

  chat(text: string, channel: ChatChannel = "friends"): void {
    this.#typed.push(this.clicks.chat(text, channel));
  }

  *wearForStall(name: StallName): ScriptSteps {
    const wield = stallCapeWield(this.#player, this.clicks, name);
    if (wield.length > 0) {
      yield* this.send(...wield);
    }
  }

  *stall(name: StallName, ...first: Command[]): ScriptSteps {
    yield* this.#startStall(name, () => this.#stallEndCall(name), first);
  }

  *expectedStall(name: StallName, ...first: Command[]): ScriptSteps {
    const expect = () => {
      this.#plans?.expectStall(this.#game.ticks + 1);
      return [];
    };
    yield* this.#startStall(name, expect, first);
  }

  // sends the stall's clicks, with what `last` returns on the step of its final click
  *#startStall(name: StallName, last: () => Command[], first: readonly Command[]): ScriptSteps {
    const steps = stallClicks(this.#player, this.clicks, name);
    if (steps === null) {
      throw new Error(`Nothing to start the ${name} stall with: its item must be carried or worn`);
    }
    const [start = [], ...rest] = steps;
    yield* this.send(...first, ...start, ...(rest.length === 0 ? last() : []));
    for (const [i, step] of rest.entries()) {
      yield* this.send(...step, ...(i === rest.length - 1 ? last() : []));
    }
  }

  *firstMovementOf(n: number): ScriptSteps<Direction | null> {
    // a runner that died or left view keeps the moves the player saw it make
    const moves = () => (this.game.runner(n) ?? this.game.lastSeenRunner(n)?.runner)?.freeMovements ?? [];
    yield* this.waitUntil(() => moves().length > 0, WAIT_LIMIT);
    return moves()[0] ?? null;
  }

  /** Waits until the condition holds, failing the script with what it waited for after the wait limit. */
  protected *waitFor(condition: () => boolean, what: string): ScriptSteps {
    for (let i = 0; !condition(); i++) {
      if (i === WAIT_LIMIT) {
        throw new Error(`Waited ${WAIT_LIMIT} ticks ${what}`);
      }
      yield [];
    }
  }

  /** Operates the target, then waits until done, or until the player is idle without it. */
  protected *operate(target: Target, done: () => boolean): ScriptSteps {
    yield* this.send({ type: "interact", target });
    yield* this.waitUntil(() => done() || this.me.idle);
  }
}
