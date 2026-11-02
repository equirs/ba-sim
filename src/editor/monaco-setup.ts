import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import { MODULE_FILES } from "../sim/scripting/module-files";
import ScriptWorker from "./worker/script-worker?worker";

export type Monaco = typeof monaco;

const THEME = "ba-sim";

/** Sets up Monaco's workers, the TypeScript service with the "ba-sim" module, and a theme in the page's colors. */
export function setUpMonaco(): Monaco {
  self.MonacoEnvironment = {
    getWorker: (_, label) =>
      label === "typescript" || label === "javascript" ? new ScriptWorker() : new EditorWorker(),
  };
  const { typescriptDefaults, ModuleKind, ModuleResolutionKind, ScriptTarget } = monaco.typescript;
  // strict, and without the DOM, which scripts run without
  typescriptDefaults.setCompilerOptions({
    strict: true,
    noEmit: true,
    target: ScriptTarget.ESNext,
    lib: ["lib.es2022.d.ts"],
    module: ModuleKind.ESNext,
    moduleResolution: ModuleResolutionKind.NodeJs,
  });
  for (const [file, source] of Object.entries(MODULE_FILES)) {
    typescriptDefaults.addExtraLib(source, `file:///node_modules/ba-sim/${file}`);
  }
  monaco.editor.defineTheme(THEME, {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#14110d",
      "editor.lineHighlightBackground": "#2e2820",
      "editorLineNumber.foreground": "#7d6f58",
      "editorLineNumber.activeForeground": "#c9b48a",
    },
  });
  return monaco;
}

/** Creates the editor in the element, with no model until a script is shown. */
export function createEditor(element: HTMLElement): monaco.editor.IStandaloneCodeEditor {
  return monaco.editor.create(element, {
    model: null,
    theme: THEME,
    automaticLayout: true,
    fontSize: 13,
    minimap: { enabled: false },
    // room for line progress, e.g. "✓ 24.0"
    lineDecorationsWidth: 52,
    scrollBeyondLastLine: false,
    tabSize: 2,
  });
}
