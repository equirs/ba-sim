import { SEAT_ROLES, type Seat } from "../../sim/player/scroll-order";
import type { Rect } from "./side-panel-layout";
import type { SpellFilter } from "./spell-filters";
import { isAlchemy, SPELLS, type Spell } from "./spell-list";

// the spell area inside the tab's 190 by 261 content, above the filter button (218.1)
export const SPELL_AREA: Rect = { x: 3, y: 0, width: 184, height: 240 };
const SMALL_ICON = 24;
const LARGE_ICON = 40;
// the most spells that keep large icons with 3 and with 4 columns, and the most that keep 4 small columns
const LARGE_THREE_COLUMNS = 15;
const LARGE_FOUR_COLUMNS = 20;
const SMALL_FOUR_COLUMNS = 28;

/** What about a player's seat changes their spellbook. */
export interface BookOwner {
  /** Whether the player has the explorer's ring, which casts alchemy without runes. */
  readonly hasRing: boolean;
  /** Whether Low Level Alchemy leads the order, as RuneLite's Spellbook plugin can set, over the horn's slot. */
  readonly lowAlchFirst: boolean;
}

/** Returns the seat's spellbook owner: the sim gives only healers the explorer's ring, and the order setting is theirs. */
export function bookOwner(seat: Seat, lowAlchFirst: boolean): BookOwner {
  const healer = SEAT_ROLES[seat] === "healer";
  return { hasRing: healer, lowAlchFirst: healer && lowAlchFirst };
}

/** A spell the book shows, where it draws in the tab. */
export interface PlacedSpell extends Rect {
  readonly spell: Spell;
  /** Whether the icon draws as castable. */
  readonly lit: boolean;
}

interface Grid {
  readonly icon: number;
  readonly columns: number;
  readonly gapX: number;
  readonly rows: number;
  readonly gapY: number;
  readonly height: number;
}

/**
 * Returns the spells that pass the filters, laid out as client script 2611 does. The explorer's ring lights the alchemy
 * icons, but the runes filter ignores it, as in the client. Players have max stats and every spell's requirements, so
 * those two filters hide nothing.
 */
export function placeSpells(
  isOn: (filter: SpellFilter) => boolean,
  { hasRing, lowAlchFirst }: BookOwner,
): PlacedSpell[] {
  const orderOf = ({ name, level }: Spell) => (lowAlchFirst && name === "Low Level Alchemy" ? -1 : level);
  const shown = SPELLS.filter((spell) => passes(spell, isOn))
    .map((spell, index) => ({ spell, index }))
    .sort((a, b) => orderOf(a.spell) - orderOf(b.spell) || a.index - b.index)
    .map(({ spell }) => spell);
  const grid = gridFor(shown.length, isOn("resizing"));
  const width = grid.columns * grid.icon + (grid.columns - 1) * grid.gapX;
  const left = SPELL_AREA.x + Math.trunc((SPELL_AREA.width - width) / 2);
  const top = SPELL_AREA.y + Math.trunc((SPELL_AREA.height - grid.height) / 2);
  return shown.map((spell, i) => ({
    spell,
    lit: !spell.needsRunes || (hasRing && isAlchemy(spell)),
    x: left + (i % grid.columns) * (grid.icon + grid.gapX),
    y: top + Math.trunc(i / grid.columns) * (grid.icon + grid.gapY),
    width: grid.icon,
    height: grid.icon,
  }));
}

function passes(spell: Spell, isOn: (filter: SpellFilter) => boolean): boolean {
  return isOn(spell.type) && (isOn("runes") || !spell.needsRunes);
}

function gridFor(count: number, resizing: boolean): Grid {
  const large = resizing && count <= LARGE_FOUR_COLUMNS;
  const icon = large ? LARGE_ICON : SMALL_ICON;
  const columns = columnsFor(count, resizing);
  const widestGap = resizing ? Math.trunc((icon * 5) / 7) : icon;
  const gapX = clamp(Math.trunc((SPELL_AREA.width - icon * columns) / (columns - 1)), 0, widestGap);
  const rows = Math.max(1, Math.trunc((count + columns - 1) / columns));
  const gapY = rows < 2 ? 0 : clamp(Math.trunc((SPELL_AREA.height - icon * rows) / (rows - 1)), 0, gapX);
  const used = rows * icon + (rows - 1) * gapY;
  return { icon, columns, gapX, rows, gapY, height: resizing ? used : Math.max(used, SPELL_AREA.height - 30) };
}

function columnsFor(count: number, resizing: boolean): number {
  if (resizing && count <= LARGE_THREE_COLUMNS) {
    return 3;
  }
  if (count <= (resizing ? LARGE_FOUR_COLUMNS : SMALL_FOUR_COLUMNS)) {
    return 4;
  }
  return clamp(Math.trunc((count + 8) / 9), 4, 7);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
