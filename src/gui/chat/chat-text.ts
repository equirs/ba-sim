import type { BitmapFont } from "../bitmap-font";
import type { TextRun } from "../../render/text-run";

// the chat's highlight colors on each chatbox background, from client script 9790
const HIGHLIGHTS: Record<string, { readonly transparent: string; readonly solid: string }> = {
  mes_hl_red: { transparent: "#ff3045", solid: "#e00a19" },
  mes_hl_gre: { transparent: "#229628", solid: "#06600c" },
  mes_hl_blu: { transparent: "#3366ff", solid: "#0000b2" },
};
const TAGS = /(@\w+@|<col=[0-9a-f]{6}>|<\/col>)/;

/** Returns a game message's text runs, reading its color tags. Text outside them takes the base color. */
export function chatRuns(text: string, base: string, transparent: boolean): TextRun[] {
  let color = base;
  const runs: TextRun[] = [];
  for (const part of text.split(TAGS)) {
    const tagged = tagColor(part, base, transparent);
    if (tagged !== null) {
      color = tagged;
    } else if (part !== "") {
      runs.push({ text: part, color });
    }
  }
  return runs;
}

// the color the tag starts, or null when the part isn't a known tag
function tagColor(part: string, base: string, transparent: boolean): string | null {
  if (part === "</col>") {
    return base;
  }
  if (part.startsWith("<col=")) {
    return `#${part.slice(5, -1)}`;
  }
  const highlight = HIGHLIGHTS[part.slice(1, -1)];
  return part.startsWith("@") && highlight !== undefined ? highlight[transparent ? "transparent" : "solid"] : null;
}

/** Returns the text broken at spaces into lines no wider than the width, ignoring color tags when measuring. */
export function wrapChatText(font: Pick<BitmapFont, "width">, text: string, width: number): string[] {
  const measure = (line: string) =>
    font.width(
      line
        .split(TAGS)
        .filter((part) => !TAGS.test(part))
        .join(""),
    );
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const longer = line === "" ? word : `${line} ${word}`;
    if (line !== "" && measure(longer) > width) {
      lines.push(line);
      line = word;
    } else {
      line = longer;
    }
  }
  return [...lines, line];
}
