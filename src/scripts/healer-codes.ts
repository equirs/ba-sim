import type { HealerCode, ParamValues } from "../sim/scripting/script-info";

/** Returns the code whose toggle is on, else the first code without a toggle. */
export function pickCode(codes: readonly HealerCode[], values: Partial<ParamValues>): HealerCode | null {
  return (
    codes.find((code) => code.toggle !== undefined && values[code.toggle] === true) ??
    codes.find((code) => code.toggle === undefined) ??
    null
  );
}
