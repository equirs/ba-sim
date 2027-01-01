import { version } from "../../../package.json";
import { required } from "../dom";
import { LIBRARIES, REFERENCES, type Credit } from "./credits";

const REPO_URL: string | undefined = import.meta.env.VITE_REPO_URL;

/** Binds the side panel's About link, which pauses the wave, and shows the version and the GitHub links. */
export function bindAbout(side: HTMLElement, dialog: HTMLDialogElement, pause: () => void): void {
  required(dialog, "[data-about=references]").append(...REFERENCES.map(creditRow));
  required(dialog, "[data-about=libraries]").append(...LIBRARIES.map(creditRow));
  required(side, "[data-about=open]").addEventListener("click", () => {
    pause();
    dialog.showModal();
  });
  // a click on the backdrop targets the dialog itself, and one inside it a child
  dialog.addEventListener("click", ({ target }) => {
    if (target === dialog) {
      dialog.close();
    }
  });
  // keeps the page's shortcuts from playing the wave behind the dialog
  dialog.addEventListener("keydown", (event) => event.stopPropagation());

  showSource(side);
}

// the links need a build that names its repo
function showSource(side: HTMLElement): void {
  const release = required<HTMLAnchorElement>(side, "[data-about=version]");
  release.textContent = `v${version}`;
  if (REPO_URL) {
    release.href = `${REPO_URL}/releases/tag/v${version}`;
    release.title = "Release notes on GitHub";
    const repo = required<HTMLAnchorElement>(side, "[data-about=repo]");
    repo.href = REPO_URL;
    repo.hidden = false;
  }
}

function creditRow({ name, author, url, license }: Credit): HTMLLIElement {
  const project = document.createElement("span");
  project.append(link(name, url), ` by ${author}`);
  const terms = document.createElement("span");
  terms.className = "about__license";
  terms.append(license === null ? "No license stated" : link(license.name, license.url));
  const row = document.createElement("li");
  row.append(project, terms);
  return row;
}

function link(text: string, url: string): HTMLAnchorElement {
  const element = document.createElement("a");
  element.className = "link";
  element.href = url;
  element.target = "_blank";
  element.rel = "noopener";
  element.textContent = text;
  return element;
}
