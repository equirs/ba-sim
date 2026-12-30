import { transform } from "sucrase";
import { ROLES } from "../../sim/game";
import { FORMATS } from "../formats";
import type { Format, TutorialSlide } from "../../ba-sim/core/api";
import { isSlide } from "../run/tutorial-log";
import type { HealerCode, Params } from "../script-info";

/** A script's info without `run`, as a sandbox reports it. */
export interface ScriptMetadata {
  readonly id: string;
  readonly name: string;
  readonly role: (typeof ROLES)[number];
  readonly waves: readonly number[];
  readonly formats?: readonly Format[];
  readonly params: Params;
  readonly bonesKit?: boolean;
  readonly codes?: readonly HealerCode[];
  readonly tutorials?: readonly TutorialSlide[];
}

/** Compiles a TypeScript script module to CommonJS, which both the sandbox and the dev build's native loader run. */
export function compileScript(source: string): string {
  return transform(source, { transforms: ["typescript", "imports"], production: true }).code;
}

type Fields = Record<string, unknown>;

const FORMAT_NAMES: readonly unknown[] = FORMATS.map(({ format }) => format);

// what a script info needs, and the check for each
const RULES: readonly (readonly [string, (info: Fields) => boolean])[] = [
  ["an id", (info) => typeof info.id === "string" && info.id !== ""],
  ["a name", (info) => typeof info.name === "string" && info.name !== ""],
  [`a role (${ROLES.join(", ")})`, (info) => ROLES.includes(info.role as ScriptMetadata["role"])],
  ["waves from 1 to 10", (info) => Array.isArray(info.waves) && info.waves.every((wave) => isInRange(wave, 1, 10))],
  [`formats, if any (${FORMAT_NAMES.join(", ")})`, (info) => info.formats === undefined || areFormats(info.formats)],
  ["params, if any", (info) => info.params === undefined || isParams(info.params)],
  ["bonesKit true or false, if given", (info) => info.bonesKit === undefined || typeof info.bonesKit === "boolean"],
  ["codes, if any", (info) => info.codes === undefined || (Array.isArray(info.codes) && info.codes.every(isCode))],
  ["tutorials with a title and body, if any", ({ tutorials }) => tutorials === undefined || areSlides(tutorials)],
];

/** Returns the metadata of a script's default export, or throws if it isn't a script info. */
export function checkMetadata(value: unknown): ScriptMetadata {
  const fields = (typeof value === "object" && value !== null ? value : {}) as Fields;
  const listed = fields.tutorials;
  const info: Fields = typeof listed === "function" ? { ...fields, tutorials: listed() as unknown } : fields;
  const problems = RULES.filter(([, passes]) => !passes(info)).map(([needs]) => needs);
  if (problems.length > 0) {
    throw new Error(`A script's default export needs ${problems.join(", ")}`);
  }
  const {
    id,
    name,
    role,
    waves,
    formats,
    params = {},
    bonesKit,
    codes,
    tutorials,
  } = info as unknown as Omit<ScriptMetadata, "params"> & { readonly params?: Params };
  return {
    id,
    name,
    role,
    waves,
    params,
    ...(formats ? { formats } : {}),
    ...(bonesKit === true ? { bonesKit } : {}),
    ...(codes ? { codes } : {}),
    ...(tutorials ? { tutorials } : {}),
  };
}

function areSlides(slides: unknown): boolean {
  return Array.isArray(slides) && slides.every(isSlide);
}

function areFormats(formats: unknown): boolean {
  return Array.isArray(formats) && formats.length > 0 && formats.every((format) => FORMAT_NAMES.includes(format));
}

function isCode(code: Fields): boolean {
  const swaps = code.swaps ?? [];
  return (
    typeof code.text === "string" &&
    (code.toggle === undefined || typeof code.toggle === "string") &&
    (code.end === undefined || typeof code.end === "number") &&
    (code.latePoison === undefined || (Array.isArray(code.latePoison) && code.latePoison.every(Number.isInteger))) &&
    Array.isArray(swaps) &&
    swaps.every(
      (swap: Fields) =>
        typeof swap.text === "string" &&
        (swap.end === undefined || typeof swap.end === "number") &&
        (isSpraySwap(swap) || isEggSwap(swap) || isChatSwap(swap)),
    )
  );
}

function isSpraySwap(swap: Fields): boolean {
  return Number.isInteger(swap.sprayedBy) && typeof swap.before === "number";
}

function isEggSwap(swap: Fields): boolean {
  return ["red-egg", "green-egg", "blue-egg"].includes(swap.firstEgg as string);
}

function isChatSwap(swap: Fields): boolean {
  return Array.isArray(swap.chat) && swap.chat.every((call) => typeof call === "string");
}

function isParams(value: unknown): value is Params {
  return typeof value === "object" && value !== null && Object.values(value).every(isParam);
}

function isParam(param: Fields): boolean {
  const fitsKind =
    (param.kind === "seconds" && typeof param.default === "number") ||
    (param.kind === "tile" && isTile(param.default)) ||
    (param.kind === "toggle" && typeof param.default === "boolean");
  return typeof param.label === "string" && fitsKind;
}

function isTile(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    Number.isInteger((value as Fields).x) &&
    Number.isInteger((value as Fields).y)
  );
}

function isInRange(value: unknown, min: number, max: number): boolean {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
}
