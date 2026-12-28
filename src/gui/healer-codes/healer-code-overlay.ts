import { showsInChatbox } from "../../sim/wave/chat";
import type { Game } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import type { HealerCode } from "../../scripting/script-info";
import { SEAT_ROLES, type Seat } from "../../sim/player/scroll-order";
import type { Point } from "../../render/camera";
import type { GuiCanvas, Size } from "../gui-canvas";
import type { GuiFrame } from "../gui-frame";
import { BORDER, drawPanel, LINE_HEIGHT, MIN_WIDTH } from "../overlays/overlay-panel";
import { codeState, type CodeStatus } from "./code-status";
import { codeStatuses } from "./code-statuses";
import { playedCode, type SwapState } from "./code-swaps";
import { openingTakes, parseCode, type CodeRow } from "./code-text";

/** What picks the code the overlay shows. */
export interface HealerCodeOptions {
  /** A code typed in the settings, which takes the place of the script's. */
  readonly healerCodeText: string;
  /** The codes of the healer scripts the wave plays with, by seat. */
  readonly scriptHealerCodes: Partial<Record<Seat, HealerCode>>;
  /** Whether each healer takes its status's color, or all show plain. */
  readonly colorHealerCodes: boolean;
  /** Whether a script's code changes to its alternate one once that's played, e.g. on a bad yolo. */
  readonly swapHealerCodes: boolean;
}

// RuneLite's colors
const COLORS: Readonly<Record<CodeStatus, string>> = {
  none: "#ffffff",
  pending: "#ffff00",
  done: "#00ff00",
  missed: "#ff0000",
};
// RuneLite's light gray, for the name and text lines such as restock steps
const TEXT_COLOR = "#c0c0c0";
// the smaller font's line height for text lines
const TEXT_LINE_HEIGHT = 14;
// the space between healers' columns
const COLUMN_GAP = 6;

type Font = GuiCanvas["assets"]["fonts"]["plain12"];
type Run = { readonly text: string; readonly color: string };

// a line of the panel: its font, height and runs, a cell per healer on a call's line
interface PanelLine {
  readonly font: Font;
  readonly height: number;
  readonly cells: readonly (readonly Run[])[];
  readonly columns: boolean;
}

/**
 * Draws the healer code in a RuneLite panel for a player in the healer seat. A gray name comes first, then a line per
 * call with a column per healer. Text lines are smaller and gray. With color coding, each healer's foods and times show
 * whether they're still owed, done or missed. Returns the panel's size, or null when it isn't drawn.
 */
export function drawHealerCode(
  { ctx, assets }: GuiCanvas,
  { game, player, seat }: GuiFrame,
  options: HealerCodeOptions,
  { x: left, y: top }: Point,
): Size | null {
  const typed = options.healerCodeText.trim();
  const script = options.scriptHealerCodes[seat];
  if (SEAT_ROLES[seat] !== "healer" || (typed === "" && script === undefined)) {
    return null;
  }
  // a typed code aims for the script's end
  const swaps = swapState(game, player, options);
  const played = script === undefined ? null : playedCode(script, swaps, player);
  const { header, rows } = parseCode(typed !== "" ? typed : played!.text);
  const { plain12 } = assets.fonts;
  const statuses = options.colorHealerCodes
    ? codeStatuses(rows, codeState(game, openingTakes(header)), played ?? undefined)
    : plainStatuses(rows);
  const lines = panelLines(rows, assets.fonts, statuses);
  const columns = columnWidths(lines);
  const width = Math.max(
    MIN_WIDTH,
    columns.reduce((sum, column) => sum + column + COLUMN_GAP, -COLUMN_GAP) + 2 * BORDER,
    plain12.width(header ?? "") + 2 * BORDER,
    ...lines.map(({ font, cells, columns }) => (columns ? 0 : font.width(textOf(cells[0]!)) + 2 * BORDER)),
  );
  const height = 2 * BORDER + (header === null ? 0 : LINE_HEIGHT) + lines.reduce((sum, line) => sum + line.height, 0);
  drawPanel(ctx, { x: left, y: top, width, height });
  let y = top + BORDER;
  if (header !== null) {
    y += LINE_HEIGHT;
    plain12.draw(ctx, [{ text: header, color: TEXT_COLOR }], {
      x: left + Math.trunc((width - plain12.width(header)) / 2),
      y,
    });
  }
  for (const line of lines) {
    y += line.height;
    let x = left + BORDER;
    line.cells.forEach((cell, column) => {
      line.font.draw(ctx, cell, { x, y });
      x += (line.columns ? columns[column]! : 0) + COLUMN_GAP;
    });
  }
  return { width, height };
}

// every healer on a call's line in the plain color
function plainStatuses(rows: readonly CodeRow[]): CodeStatus[][][] {
  return rows.map((row) => (row.kind === "text" ? [] : row.cells.map((cell) => cell.map((): CodeStatus => "none"))));
}

function swapState(game: Game, player: Player, { swapHealerCodes }: HealerCodeOptions): SwapState | null {
  if (!swapHealerCodes) {
    return null;
  }
  const chat = game.messages.flatMap((message) =>
    message.channel !== undefined && showsInChatbox(message, player) ? [message.text.toLowerCase()] : [],
  );
  return { sprays: game.healers.playerSprays, firstEgg: game.eggCalls[0], chat };
}

// text lines in the smaller font, and each healer's text on a call's line colored by its status
function panelLines(
  rows: readonly CodeRow[],
  { plain11, plain12 }: GuiCanvas["assets"]["fonts"],
  statuses: readonly (readonly (readonly CodeStatus[])[])[],
): PanelLine[] {
  return rows.map((row, r) => {
    if (row.kind === "text") {
      return {
        font: plain11,
        height: TEXT_LINE_HEIGHT,
        cells: [[{ text: row.text, color: TEXT_COLOR }]],
        columns: false,
      };
    }
    const cells = row.cells.map((cell, c) =>
      cell.map((part, i) => ({ text: part.text, color: COLORS[statuses[r]![c]![i]!] })),
    );
    return { font: plain12, height: LINE_HEIGHT, cells, columns: true };
  });
}

// the widest healer's text in each column of the calls' lines, so a healer's foods line up across calls
function columnWidths(lines: readonly PanelLine[]): number[] {
  const widths: number[] = [];
  for (const { font, cells } of lines.filter(({ columns }) => columns)) {
    cells.forEach((cell, column) => {
      widths[column] = Math.max(widths[column] ?? 0, font.width(textOf(cell)));
    });
  }
  return widths;
}

function textOf(runs: readonly Run[]): string {
  return runs.map(({ text }) => text).join("");
}
