import { scriptHealerPlan, type HealerPlan } from "../sim/scripting/healer-plan";
import type { ParamValues, ScriptInfo } from "../sim/scripting/script-info";
import { paramValues, scriptOf } from "../sim/scripting/script-info";
import type { Team } from "../sim/scripting/scripted-game";
import type { ScrollOrder, Seat } from "../sim/player/scroll-order";
import type { Loader } from "./script-library";

/** A seat's script by its id, with the source of yours, and its parameters. */
export interface SeatScriptSpec {
  readonly id: string;
  /** Null for a built-in script. */
  readonly source: string | null;
  readonly params: Partial<ParamValues>;
}

/** A team as plain data, which another thread (e.g. a worker) can load its scripts from. */
export interface TeamSpec {
  readonly scrollOrder: ScrollOrder;
  readonly scripts: Partial<Record<Seat, SeatScriptSpec>>;
}

/** The ways to load a team's scripts: built-in ones by id, and yours by source. */
export interface TeamLoaders {
  readonly builtIn: (id: string) => Promise<ScriptInfo>;
  readonly user: () => Promise<Loader>;
}

/** A seat's loaded script with its parameters. */
export interface SeatScript {
  readonly seat: Seat;
  readonly info: ScriptInfo;
  readonly params: Partial<ParamValues>;
}

/** Returns the team of the seats' scripts, with the healer code's plan the healer seat's script plays. */
export function teamOf(scrollOrder: ScrollOrder, seats: readonly SeatScript[]): Team {
  const healer = seats.find(({ seat }) => seat === "healer");
  const healerPlan: HealerPlan | null =
    healer === undefined ? null : scriptHealerPlan(healer.info, paramValues(healer.info.params, healer.params));
  const scripts = seats.map(({ seat, info, params }) => [seat, scriptOf(info, params)] as const);
  return { scrollOrder, scripts: Object.fromEntries(scripts), healerPlan };
}

/** Loads the team's scripts with their parameters. Throws if one doesn't load. */
export async function loadTeam({ scrollOrder, scripts }: TeamSpec, loaders: TeamLoaders): Promise<Team> {
  const specs = Object.entries(scripts) as [Seat, SeatScriptSpec][];
  const user = specs.some(([, spec]) => spec.source !== null) ? await loaders.user() : null;
  const loaded = await Promise.all(
    specs.map(async ([seat, { id, source, params }]) => {
      const info = source === null ? await loaders.builtIn(id) : user!(source);
      return { seat, info, params };
    }),
  );
  return teamOf(scrollOrder, loaded);
}
