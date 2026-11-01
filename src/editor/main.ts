import "../style.css";
import "./editor.css";
import { ScriptLibrary } from "../scripts/script-library";
import { ScriptStore } from "../scripts/script-store";
import { browserStorage, required } from "../ui/dom";
import { createEditor, setUpMonaco } from "./monaco-setup";
import { ProblemsPane } from "./problems-pane";
import { savedTeam } from "./saved-team";
import { ScriptEditor } from "./script-editor";
import { ScriptModels } from "./script-models";

const storage = browserStorage();
const monaco = setUpMonaco();
const library = await ScriptLibrary.load(new ScriptStore(storage));
const root = required(document, ".editor");
const editor = createEditor(required(root, "[data-editor=code]"));
new ProblemsPane(required<HTMLDetailsElement>(root, "[data-editor=problems]"), monaco, editor);
new ScriptEditor(
  root,
  { monaco, editor, models: new ScriptModels(monaco, library) },
  library,
  savedTeam(storage, new URLSearchParams(location.search).get("slot")),
);
