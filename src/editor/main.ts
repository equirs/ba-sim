import { EditorChannel } from "../script-library/editor-channel";
import { ScriptLibrary } from "../script-library/script-library";
import { ScriptStore } from "../script-library/script-store";
import { PickStore } from "../script-library/team-picks";
import { browserStorage, required } from "../ui/dom";
import { promptRefreshOnFailedLoad } from "../ui/refresh-prompt";
import { saveSettings, watchSettings } from "../ui/settings/saved-settings";
import { createEditor, setUpMonaco } from "./monaco-setup";
import { ProblemsPane } from "./problems-pane";
import { savedTeam } from "./saved-team";
import { ScriptEditor } from "./script-editor";
import { ScriptModels } from "./script-models";
import { ScriptFiles } from "./script-files";
import { ScriptSaver } from "./script-saver";
import { HelperPeeks } from "./peek/helper-peeks";
import { storedPeekHeights } from "./peek/peek-zone";
import { LineProgress } from "./progress/line-progress";
import { TileHighlighter } from "./tiles/tile-highlighter";

const storage = browserStorage();
promptRefreshOnFailedLoad();
const monaco = setUpMonaco();
const scriptStore = new ScriptStore(storage);
const picks = new PickStore(storage);
const channel = new EditorChannel();
const library = await ScriptLibrary.load(scriptStore);
const root = required(document, ".editor");
const editor = createEditor(required(root, "[data-editor=code]"));
const models = new ScriptModels(monaco, library);
new ProblemsPane(required<HTMLDetailsElement>(root, "[data-editor=problems]"), monaco, editor);
const slot = new URLSearchParams(location.search).get("slot");
const scriptEditor = new ScriptEditor(root, { monaco, editor, models }, library, {
  load: () => savedTeam(storage, slot),
  saveWave: (wave) => saveSettings(storage, { wave: String(wave) }),
});
const saver = new ScriptSaver(
  { monaco, library, models, picks, channel },
  scriptEditor,
  required(root, "[data-editor=save-status]"),
);

const progress = new LineProgress({ monaco, editor, models }, () => scriptEditor.selection);
scriptEditor.onShow(() => void progress.refresh());
new HelperPeeks({ monaco, editor, models }, progress, storedPeekHeights(storage));

// the game window saves scripts, picks and settings too
scriptStore.watch(() => void library.reload());
library.onChange(() => scriptEditor.refresh());
picks.watch(() => scriptEditor.refresh());
watchSettings(() => scriptEditor.refresh());

channel.on((message) => {
  if (message.type === "show-seat") {
    scriptEditor.showSlot(message.slot);
  } else if (message.type === "failures") {
    models.setFailures(message.failures);
  } else if (message.type === "line-traces") {
    progress.setTraces(message.traces);
  } else if (message.type === "shown-tick") {
    progress.setTick(message.tick);
  } else if (message.type === "applied" || message.type === "apply-failed") {
    saver.answer(message);
  }
});
channel.post({ type: "hello" });
new TileHighlighter(monaco, editor, channel);

const save = () => void saver.save();
const files = new ScriptFiles(library, models, scriptEditor, required(root, "[data-editor=save-status]"));
required(root, "[data-editor=save]").addEventListener("click", save);
required(root, "[data-editor=new]").addEventListener("click", () => void files.add());
required(root, "[data-editor=rename]").addEventListener("click", () => void files.rename());
required(root, "[data-editor=delete]").addEventListener("click", () => files.delete());
window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "s") {
    event.preventDefault();
    save();
  }
});
window.addEventListener("beforeunload", (event) => {
  if (models.hasUnsaved()) {
    event.preventDefault();
  }
});
required(document, "[data-editor=overlay]").hidden = true;
