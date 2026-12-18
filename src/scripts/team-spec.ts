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

/** Loads the team's scripts with their parameters. Throws if one doesn't load. */
export async function loadTeam({ scrollOrder, scripts }: TeamSpec, loaders: TeamLoaders): Promise<Team> {
  const specs = Object.entries(scripts) as [Seat, SeatScriptSpec][];
  const user = specs.some(([, spec]) => spec.source !== null) ? await loaders.user() : null;
  let healerPlan: HealerPlan | null = null;
  const loaded = await Promise.all(
    specs.map(async ([seat, { id, source, params }]) => {
      const info = source === null ? await loaders.builtIn(id) : user!(source);
      if (seat === "healer") {
        healerPlan = scriptHealerPlan(info, paramValues(info.params, params));
      }
      return [seat, scriptOf(info, params)] as const;
    }),
  );
  return { scrollOrder, scripts: Object.fromEntries(loaded), healerPlan };
}
