import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const INCLUDE = /<!--#include file="([^"]+)" -->/g;

/**
 * Fills in a page's `<!--#include file="..." -->` comments, whose paths are relative to the file they're in.
 * @param {string} html
 * @param {string} folder
 * @returns {string}
 */
function expandIncludes(html, folder) {
  return html.replace(INCLUDE, (_, file) => readPage(resolve(folder, file)));
}

/**
 * Returns an HTML file with its includes filled in.
 * @param {string} path
 * @returns {string}
 */
export function readPage(path) {
  return expandIncludes(readFileSync(path, "utf8").trimEnd(), dirname(path));
}

/**
 * Builds and serves pages with their includes filled in.
 * @returns {import("vite").Plugin}
 */
export function htmlIncludes() {
  return {
    name: "html-includes",
    transformIndexHtml: {
      // before Vite looks for the page's scripts and styles
      order: "pre",
      handler: (html, { filename }) => expandIncludes(html, dirname(filename)),
    },
    // Vite only reloads a page for its own file
    hotUpdate({ file }) {
      if (this.environment.name === "client" && file.endsWith(".html") && file.includes("/src/")) {
        this.environment.hot.send({ type: "full-reload", path: "/index.html" });
      }
    },
  };
}
