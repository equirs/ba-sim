import type { TutorialSlide } from "../../sim/scripting/module/core/tutorials";

/** A piece of a paragraph, which is a link when it has a URL. */
export interface TextPiece {
  readonly text: string;
  readonly url?: string;
}

// "[text](https://...)". Any other scheme (e.g. javascript:) stays text, since anyone can share a script
const LINK = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;

/** Returns the body's paragraphs, which blank lines separate, with their links. */
export function slideParagraphs(body: string): TextPiece[][] {
  return body
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph !== "")
    .map(pieces);
}

/** Returns the slide's title and paragraphs as page elements. Its links open in new tabs. */
export function slideElements({ title, body }: TutorialSlide): HTMLElement[] {
  const heading = document.createElement("h2");
  heading.className = "slide__title";
  heading.textContent = title;
  const paragraphs = slideParagraphs(body).map((paragraph) => {
    const element = document.createElement("p");
    element.className = "slide__text";
    element.append(...paragraph.map(pieceNode));
    return element;
  });
  return [heading, ...paragraphs];
}

function pieces(paragraph: string): TextPiece[] {
  const found: TextPiece[] = [];
  let end = 0;
  for (const match of paragraph.matchAll(LINK)) {
    found.push({ text: paragraph.slice(end, match.index) }, { text: match[1]!, url: match[2]! });
    end = match.index + match[0].length;
  }
  return [...found, { text: paragraph.slice(end) }].filter(({ text }) => text !== "");
}

function pieceNode({ text, url }: TextPiece): Node {
  if (url === undefined) {
    return document.createTextNode(text);
  }
  const link = document.createElement("a");
  link.className = "slide__link";
  link.href = url;
  link.title = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = text;
  return link;
}
