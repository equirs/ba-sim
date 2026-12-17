import type { UseOn } from "../sim/commands/commands";
import { isArgb } from "./marker-color";

const STORAGE_KEY = "ba-sim.object-markers";
// RuneLite offers this many colors in its color submenus
const MAX_USED_COLORS = 5;

/** Something the plugin can mark: an object whose menu lists "Examine" as an object. */
export type MarkableObject = Extract<
  UseOn,
  { kind: "dispenser" | "healer-dispenser" | "trap" | "egg-hopper" | "converter" | "attacker-dispenser" | "object" }
>;

const MARKABLE_KINDS: ReadonlySet<string> = new Set<MarkableObject["kind"]>([
  "dispenser",
  "healer-dispenser",
  "trap",
  "egg-hopper",
  "converter",
  "attacker-dispenser",
  "object",
]);

export function isMarkable(target: { readonly kind: string }): target is MarkableObject {
  return MARKABLE_KINDS.has(target.kind);
}

export const MARK_STYLES = ["hull", "outline", "clickbox", "tile"] as const;
export type MarkStyle = (typeof MARK_STYLES)[number];

/** A marked object, like RuneLite's ObjectPoint. Colors are "#AARRGGBB". */
export interface ObjectMark {
  readonly region: number;
  readonly object: MarkableObject;
  readonly name: string;
  /** The border color, or null for the plugin's marker color. */
  readonly borderColor: string | null;
  /** The fill color, or null for each style's default fill. */
  readonly fillColor: string | null;
  /** The styles the mark turned on, or none to follow the plugin's settings. */
  readonly styles: readonly MarkStyle[];
}

type MarkChanges = Partial<Pick<ObjectMark, "borderColor" | "fillColor" | "styles">>;

/** RuneLite's Object Markers marks, kept in local storage by region. */
export class ObjectMarkers {
  private marks: ObjectMark[];

  constructor(private readonly storage: Storage | null) {
    this.marks = parseMarks(read(storage));
  }

  marksIn(region: number): ObjectMark[] {
    return this.marks.filter((mark) => mark.region === region);
  }

  markOf(region: number, object: MarkableObject): ObjectMark | undefined {
    const key = JSON.stringify(object);
    return this.marks.find((mark) => mark.region === region && JSON.stringify(mark.object) === key);
  }

  /** Marks the object with the colors, or unmarks it if it is marked. */
  toggle(
    region: number,
    object: MarkableObject,
    name: string,
    colors: Pick<ObjectMark, "borderColor" | "fillColor">,
  ): void {
    const marked = this.markOf(region, object);
    this.marks = marked
      ? this.marks.filter((mark) => mark !== marked)
      : [...this.marks, { region, object, name, ...colors, styles: [] }];
    this.save();
  }

  update(region: number, object: MarkableObject, changes: MarkChanges): void {
    const marked = this.markOf(region, object);
    if (marked === undefined) {
      return;
    }
    this.marks = this.marks.map((mark) => (mark === marked ? { ...mark, ...changes } : mark));
    this.save();
  }

  /** Turns one style of the mark on or off. */
  toggleStyle(region: number, object: MarkableObject, style: MarkStyle): void {
    const styles = this.markOf(region, object)?.styles ?? [];
    const toggled = styles.includes(style) ? styles.filter((each) => each !== style) : [...styles, style];
    this.update(region, object, { styles: toggled });
  }

  /** Returns up to five colors that marks in the region use, oldest mark first. */
  usedColors(region: number, color: "borderColor" | "fillColor"): string[] {
    const used = this.marksIn(region)
      .map((mark) => mark[color])
      .filter((each): each is string => each !== null);
    return [...new Set(used)].slice(0, MAX_USED_COLORS);
  }

  private save(): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.marks));
    } catch {
      // storage can be full or blocked; marks still work for this visit
    }
  }
}

function read(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

// a corrupt list starts empty, and marks with bad fields are dropped
function parseMarks(json: string | null): ObjectMark[] {
  if (json === null) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter(isMark) : [];
  } catch {
    return [];
  }
}

function isMark(value: unknown): value is ObjectMark {
  const mark = value as Partial<ObjectMark> | null;
  const color = (each: unknown) => each === null || (typeof each === "string" && isArgb(each));
  return (
    typeof mark === "object" &&
    mark !== null &&
    typeof mark.region === "number" &&
    typeof mark.object === "object" &&
    mark.object !== null &&
    isMarkable(mark.object) &&
    typeof mark.name === "string" &&
    color(mark.borderColor) &&
    color(mark.fillColor) &&
    Array.isArray(mark.styles) &&
    mark.styles.every((style) => (MARK_STYLES as readonly unknown[]).includes(style))
  );
}
