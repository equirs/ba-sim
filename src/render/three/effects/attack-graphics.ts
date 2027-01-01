import type { Mesh } from "three";
import type { MeleeAttack, Shot } from "../../../sim/combat/shots";
import type { Game } from "../../../sim/game";
import type { Arrow, WeaponKind } from "../../../sim/items/items";
import { Player } from "../../../sim/player/player";
import { projectilesOf } from "../../motion/projectiles";
import type { LazyModels } from "../models/lazy-models";
import { ActorGraphics } from "./actor-graphics";

const CYCLES_PER_TICK = 30;
// the client's heights in tiles, from fine units
const ARROW_LAUNCH_HEIGHT = 96 / 128;
const SNAPSHOT_HEIGHT = 92 / 128;
const ARROW_HIT_HEIGHT = 92 / 128;
const ARROW_HIT = "ranger-arrow-hit";
// the longest a graphic can show after its attack starts
const SHOWN_TICKS = 8;

/** A graphic's file, and when it starts on its player in ticks after the attack. */
interface AttackGraphic {
  readonly file: string;
  readonly delay?: number;
  readonly height?: number;
}

const ARROW_LAUNCHES: readonly Arrow[] = ["bullet-arrow", "field-arrow", "blunt-arrow", "barbed-arrow"];
const SPEC_GRAPHICS: Readonly<Partial<Record<WeaponKind, AttackGraphic>>> = {
  "dragon-claws": { file: "spec-dragon-claws", delay: 10 / CYCLES_PER_TICK },
  "burning-claws": { file: "spec-burning-claws" },
};

/** Draws what attacks show on players: a bow's launch, a claw spec and a penance ranger's arrow landing. */
export class AttackGraphics {
  private readonly graphics = new ActorGraphics();
  readonly group = this.graphics.group;

  constructor(private readonly models: LazyModels) {
    // loads the small ones up front, so the first of each shows
    const launches = ARROW_LAUNCHES.flatMap((arrow) => [launchFile(arrow), launchFile(arrow, true)]);
    [...launches, "launch-venator", "launch-msb-spec", "spec-dragon-claws", ARROW_HIT].forEach((file) =>
      models.get([file]),
    );
  }

  /** Shows the graphics on each player's model at the frame's time in ticks. */
  update(game: Game, bodies: ReadonlyMap<Player, Mesh>, ticks: number): void {
    const recent = ({ tick }: { readonly tick: number }) => ticks - tick < SHOWN_TICKS;
    for (const player of bodies.keys()) {
      if (player.equipment.weapon === "burning-claws") {
        this.models.get([SPEC_GRAPHICS["burning-claws"]!.file]);
      }
    }
    game.shots.filter(recent).forEach((shot) => {
      if (shot.by instanceof Player) {
        this.show(bodies.get(shot.by), launchOf(shot), shot.tick, ticks);
      } else if (shot.target instanceof Player) {
        const delay = projectilesOf(shot)[0]!.endCycle / CYCLES_PER_TICK - shot.tick;
        this.show(bodies.get(shot.target), { file: ARROW_HIT, delay, height: ARROW_HIT_HEIGHT }, shot.tick, ticks);
      }
    });
    game.meleeAttacks.filter(recent).forEach((attack) => {
      if (attack.by instanceof Player) {
        this.show(bodies.get(attack.by), specOf(attack), attack.tick, ticks);
      }
    });
    this.graphics.finish();
  }

  private show(body: Mesh | undefined, graphic: AttackGraphic | null, tick: number, ticks: number): void {
    if (body !== undefined && graphic !== null) {
      const { file, delay = 0, height = 0 } = graphic;
      this.graphics.show(body, { loaded: this.models.get([file]), tick, delay, height }, ticks);
    }
  }
}

/** Returns what the shot shows on its shooter. */
export function launchOf(shot: Shot): AttackGraphic | null {
  switch (shot.kind) {
    case "arrow":
      return shot.arrow === "ranger-arrow" ? null : { file: launchFile(shot.arrow), height: ARROW_LAUNCH_HEIGHT };
    case "dark-bow":
      return { file: launchFile(shot.arrow, shot.arrows > 1), height: ARROW_LAUNCH_HEIGHT };
    case "msb-spec":
      // shows with the second arrow. A single arrow's start is a stand-in
      return { file: "launch-msb-spec", delay: shot.arrows > 1 ? 1 : 0, height: SNAPSHOT_HEIGHT };
    case "venator":
      return { file: "launch-venator" };
    case "dart":
      return null;
  }
}

function specOf({ spec }: MeleeAttack): AttackGraphic | null {
  return spec === null ? null : (SPEC_GRAPHICS[spec] ?? null);
}

function launchFile(arrow: Arrow, double = false): string {
  return `launch-${double ? "double-" : ""}${arrow}`;
}
