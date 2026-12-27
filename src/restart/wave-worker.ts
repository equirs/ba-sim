import { loadBuiltInScript } from "../scripting/sandbox/native-script";
import type { ScriptInfo } from "../scripting/script-info";
import { playOut } from "../scripting/run/wave-run";
import { userScriptLoader } from "../script-library/script-library";
import { loadTeam } from "../script-library/team-spec";
import type { WaveReply, WaveRequest } from "./wave-messages";

// Plays waves out with their scripts off the page's thread, as a restart does.

// how many ticks pass between progress reports
const PROGRESS_EVERY = 5;

const scope = self as unknown as {
  onmessage: (event: MessageEvent<WaveRequest>) => void;
  postMessage: (reply: WaveReply) => void;
};

// the built-in scripts loaded so far, which later restarts reuse
const builtIns = new Map<string, Promise<ScriptInfo>>();
const builtIn = (id: string) => {
  const loaded = builtIns.get(id) ?? loadBuiltInScript(id);
  builtIns.set(id, loaded);
  return loaded;
};

scope.onmessage = ({ data: { id, options, team } }) => {
  void play(id, options, team);
};

async function play(id: number, options: WaveRequest["options"], spec: WaveRequest["team"]): Promise<void> {
  try {
    const team = await loadTeam(spec, { builtIn, user: userScriptLoader });
    const run = playOut(options, team, ({ ticks }) => {
      if (ticks % PROGRESS_EVERY === 0) {
        scope.postMessage({ id, type: "progress", tick: ticks });
      }
    });
    scope.postMessage({ id, type: "done", run });
  } catch (error) {
    scope.postMessage({ id, type: "error", message: error instanceof Error ? error.message : String(error) });
  }
}
