import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import { MODULE_FILES } from "../sim/scripting/module-files";
import { registerFolding } from "./folding/folding";
import ScriptWorker from "./worker/script-worker?worker";

export type Monaco = typeof monaco;

const THEME = "ba-sim";
const MODULE_DIRECTORY = "/node_modules/ba-sim/";

const PAGE_STYLE = getComputedStyle(document.documentElement);
const MONO_FONT = PAGE_STYLE.getPropertyValue("--mono");
const FONT_SIZE = 13;

// shared by the script editor and the helper peeks
const EDITOR_OPTIONS: monaco.editor.IStandaloneEditorConstructionOptions = {
  theme: THEME,
  automaticLayout: true,
  fontFamily: MONO_FONT,
  fontSize: FONT_SIZE,
  minimap: { enabled: false },
  // room for line progress, e.g. "✓ 24.0"
  lineDecorationsWidth: 52,
  scrollBeyondLastLine: false,
  tabSize: 2,
};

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
  // checking every "ba-sim" file would hold up the worker for seconds as the page opens, but it needs them for imports
  typescriptDefaults.setDiagnosticsOptions({ onlyVisible: true });
  typescriptDefaults.setEagerModelSync(true);
  // models rather than extra libs, so the helper peeks can show them
  for (const [file, source] of Object.entries(MODULE_FILES)) {
    monaco.editor.createModel(source, "typescript", monaco.Uri.file(`${MODULE_DIRECTORY}${file}`));
  }
  registerFolding(monaco);
  monaco.editor.defineTheme(THEME, {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": PAGE_STYLE.getPropertyValue("--bg"),
      "editor.lineHighlightBackground": PAGE_STYLE.getPropertyValue("--slot"),
      "editorLineNumber.foreground": "#7d6f58",
      "editorLineNumber.activeForeground": PAGE_STYLE.getPropertyValue("--muted"),
    },
  });
  // Monaco measures its characters once, maybe before the font loads
  void document.fonts.load(`${FONT_SIZE}px ${MONO_FONT}`).then(() => monaco.editor.remeasureFonts());
  return monaco;
}

/** Creates the editor in the element, with no model until a script is shown. A script opens with its imports folded. */
export function createEditor(element: HTMLElement): monaco.editor.IStandaloneCodeEditor {
  return monaco.editor.create(element, { ...EDITOR_OPTIONS, model: null, foldingImportsByDefault: true });
}

/** Creates a read-only editor for a helper peek, which passes the wheel on at its scroll limits. */
export function createPeekEditor(element: HTMLElement): monaco.editor.IStandaloneCodeEditor {
  return monaco.editor.create(element, {
    ...EDITOR_OPTIONS,
    model: null,
    readOnly: true,
    scrollbar: { alwaysConsumeMouseWheel: false },
    // its header would cover a definition's first line
    stickyScroll: { enabled: false },
  });
}

/** Returns the "ba-sim" file a model's URI names (e.g. "tordont.ts"), or null for another model. */
export function moduleFileOf(uri: monaco.Uri): string | null {
  return uri.path.startsWith(MODULE_DIRECTORY) ? uri.path.slice(MODULE_DIRECTORY.length) : null;
}
