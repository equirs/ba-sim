import type { HealerCode, ParamValues, ScriptInfo } from "./script-info";

/** Returns the code whose toggle is on, else the first code without a toggle. */
export function pickCode(codes: readonly HealerCode[], values: Partial<ParamValues>): HealerCode | null {
  return (
    codes.find((code) => code.toggle !== undefined && values[code.toggle] === true) ??
    codes.find((code) => code.toggle === undefined) ??
    null
  );
}

/** What every teammate knows of the healers from the strat: the reserves' spawn times and the end, in seconds. */
export interface HealerPlan {
  readonly reserves: readonly number[];
  readonly end: number | null;
  /** The plans the team switches to on a chat call, e.g. "bad". */
  readonly swaps?: readonly { readonly chat: readonly string[]; readonly plan: HealerPlan }[];
}

/** Returns the plan the code's header and end give, e.g. reserves at 36 and 42 from "W6 3x (36 42)". */
export function healerPlanOf(code: HealerCode): HealerPlan {
  const swaps = (code.swaps ?? []).flatMap((swap) =>
    "chat" in swap ? [{ chat: swap.chat, plan: planOf({ text: swap.text, end: swap.end ?? code.end }) }] : [],
  );
  const plan = planOf(code);
  return swaps.length === 0 ? plan : { ...plan, swaps };
}

function planOf(code: { readonly text: string; readonly end?: number | undefined }): HealerPlan {
  const header = code.text.split("\n")[0] ?? "";
  const times = /\(([\d. ]+)\)\s*$/.exec(header)?.[1] ?? "";
  return {
    reserves: times
      .split(" ")
      .filter((time) => time !== "")
      .map(Number),
    end: code.end ?? null,
  };
}

/** Returns the plan of the healer script's code with the parameters given, or null without a code. */
export function scriptHealerPlan(info: ScriptInfo, values: Partial<ParamValues>): HealerPlan | null {
  const code = "codes" in info ? pickCode(info.codes ?? [], values) : null;
  return code === null ? null : healerPlanOf(code);
}
