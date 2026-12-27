import type { ScrollOrder } from "../sim/player/scroll-order";
import type { Format } from "../ba-sim/core/api";
import type { ScriptInfo } from "./script-info";

interface FormatInfo {
  readonly format: Format;
  readonly label: string;
  readonly order: ScrollOrder;
}

/** The team formats in the order the UI lists them, each with its scroll order. */
export const FORMATS: readonly FormatInfo[] = [
  { format: "DuoAtt", label: "Duo att", order: "AAHCD" },
  { format: "4Man", label: "4 man", order: "ACHLD" },
  { format: "DuoHeal", label: "Duo heal", order: "AHHCD" },
];

/** Returns the format that scrolls in the order. */
export function formatOf(order: ScrollOrder): FormatInfo {
  return FORMATS.find((info) => info.order === order)!;
}

/** Returns whether the script plays in the scroll order's format. A script that lists no formats plays in all. */
export function playsFormat({ formats }: Pick<ScriptInfo, "formats">, order: ScrollOrder): boolean {
  return formats?.includes(formatOf(order).format) ?? true;
}
