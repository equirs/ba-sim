import type { TutorialSlide } from "../../ba-sim/core/tutorials";

/** A piece of a paragraph, which is a link when it has a URL. */
export interface TextPiece {
  readonly text: string;
  readonly bold?: true;
  readonly url?: string;
}

// "**text**" or "[text](https://...)". Any other scheme (e.g. javascript:) stays text, since anyone can share a script
const MARKUP = /\*\*(?<bold>[^*]+)\*\*|\[(?<link>[^\]]+)\]\((?<url>https?:\/\/[^\s)]+)\)/g;

/** Returns the body's paragraphs, which blank lines separate, with their links and bold text. */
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
  return [heading, ...textElements(body)];
}

/** Returns the slide's tip as page elements, or none without one. */
export function tipElements({ tip }: TutorialSlide): HTMLElement[] {
  return tip === undefined ? [] : textElements(`**Tip:** ${tip}`);
}

function textElements(text: string): HTMLElement[] {
  return slideParagraphs(text).map((paragraph) => {
    const element = document.createElement("p");
    element.className = "slide__text";
    element.append(...paragraph.map(pieceNode));
    return element;
  });
}

function pieces(paragraph: string): TextPiece[] {
  const found: TextPiece[] = [];
  let end = 0;
  for (const match of paragraph.matchAll(MARKUP)) {
    const { bold, link, url } = match.groups!;
    const marked: TextPiece = bold === undefined ? { text: link!, url: url! } : { text: bold, bold: true };
    found.push({ text: paragraph.slice(end, match.index) }, marked);
    end = match.index + match[0].length;
  }
  return [...found, { text: paragraph.slice(end) }].filter(({ text }) => text !== "");
}

function pieceNode({ text, bold, url }: TextPiece): Node {
  if (bold === true) {
    const strong = document.createElement("strong");
    strong.textContent = text;
    return strong;
  }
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
