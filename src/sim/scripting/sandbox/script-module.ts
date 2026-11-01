import { chebyshev, sameTile, tile } from "../../tile";
import type * as BaSim from "../ba-sim";
import { defenderScript, teammateScript } from "../script-info";

/** The module a script imports helpers from. */
export const SCRIPT_MODULE_NAME = "ba-sim";

/** What a script imports from {@link SCRIPT_MODULE_NAME}. Each is self-contained, so the sandbox copies its source. */
export const SCRIPT_MODULE = {
  tile,
  sameTile,
  chebyshev,
  defenderScript,
  teammateScript,
} as const satisfies typeof BaSim;
