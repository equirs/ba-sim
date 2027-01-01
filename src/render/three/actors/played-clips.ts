import type { Game } from "../../../sim/game";
import type { CombatNpc } from "../../../sim/penance/combat-npcs/combat-npc";
import type { Healer } from "../../../sim/penance/healers/healer";
import type { Runner } from "../../../sim/penance/runners/runner";
import { showsWithCape } from "../../../sim/player/appearance";
import type { Player } from "../../../sim/player/player";
import { blowsOn } from "../../motion/blows";
import type { Clip, ClipName } from "../models/model-animations";

const TICK_SECONDS = 0.6;

/** An action or flinch the client starts on a tick, which shows once its delay in ticks is over. */
export interface ClipStart {
  readonly clip: ClipName;
  readonly tick: number;
  readonly delay: number;
}

/** The clip an actor shows, and how far into it. */
export interface PlayedClip {
  readonly clip: ClipName;
  readonly seconds: number;
}

/** Returns an actor's clip by name, or undefined when the export has none. */
export type ClipLookup = (name: ClipName) => Clip | undefined;

/** A start the client let play, until its end in ticks. */
interface Playing {
  readonly start: ClipStart;
  readonly clip: Clip;
  readonly endsAt: number;
}

/**
 * Returns the clip that shows at the time in ticks, or null for plain movement. An actor plays one clip at a time, and
 * a new one only replaces it with at least its priority. A flinch during another changes nothing. One that waits for an
 * arrow or egg to land still replaces the last clip as it starts.
 */
export function playedClip(starts: readonly ClipStart[], clipOf: ClipLookup, now: number): PlayedClip | null {
  let playing: Playing | null = null;
  for (const start of starts.filter(({ tick }) => tick <= now)) {
    const clip = clipOf(start.clip);
    if (clip !== undefined && (playing === null || givesWay(playing, start, clip))) {
      playing = { start, clip, endsAt: start.tick + start.delay + clip.seconds / TICK_SECONDS };
    }
  }
  if (playing === null || now >= playing.endsAt) {
    return null;
  }
  const seconds = (now - playing.start.tick - playing.start.delay) * TICK_SECONDS;
  return seconds < 0 ? null : { clip: playing.start.clip, seconds };
}

// a clip without a priority (e.g. the Uri transform) plays to its end
function givesWay({ start, clip, endsAt }: Playing, next: ClipStart, nextClip: Clip): boolean {
  if (next.tick >= endsAt) {
    return true;
  }
  const flinching = start.clip === "hit" && next.clip === "hit";
  return !flinching && (nextClip.priority ?? 0) >= (clip.priority ?? Infinity);
}

/** Returns a player's actions and flinches in the order the client starts them: penance act before players. */
export function playerStarts(game: Game, player: Player): ClipStart[] {
  const worn = player.equipment.get("cape")?.kind;
  const actions = player.appearance.animations.filter((action) => showsWithCape(action, worn));
  return byTick([...flinches(game, player), ...actions.map(({ kind, tick }) => ({ clip: kind, tick, delay: 0 }))]);
}

/** Returns an npc's attack and flinches in the order the client starts them. */
export function npcStarts(game: Game, npc: Runner | Healer | CombatNpc): ClipStart[] {
  const attackedOn = "attackedOn" in npc ? npc.attackedOn : null;
  const attacks: ClipStart[] = attackedOn === null ? [] : [{ clip: "attack", tick: attackedOn, delay: 0 }];
  return byTick([...attacks, ...flinches(game, npc)]);
}

function flinches(game: Game, actor: object): ClipStart[] {
  return blowsOn(game, actor).map(({ tick, delay }) => ({ clip: "hit", tick, delay }));
}

// keeps the order of starts on the same tick
function byTick(starts: ClipStart[]): ClipStart[] {
  return starts.sort((a, b) => a.tick - b.tick);
}
