import { describe, expect, it } from "vitest";
import { scriptFrames, scriptLine } from "./line-trace";

// the stacks hold two lines more than the source, from Function's wrapper
const SCRIPT_FRAMES = [
  { file: null, line: 68 },
  { file: "tordont.ts", line: 23 },
  { file: null, line: 131 },
];

describe("scriptFrames", () => {
  it("reads the script's and the helpers' frames from a V8 stack, outermost first, ignoring other code", () => {
    const stack = `Error
    at recordWaits (http://localhost:5199/src/sim/scripting/sandbox/traced-api.ts:52:51)
    at recordWaits.next (<anonymous>)
    at d (eval at runNatively (http://localhost:5199/src/sim/scripting/sandbox/native-script.ts:36:3), <anonymous>:133:15)
    at d.next (<anonymous>)
    at stackInLoop (ba-sim/tordont.ts:25:29)
    at stackInLoop.next (<anonymous>)
    at eval (eval at runNatively (http://localhost:5199/src/sim/scripting/sandbox/native-script.ts:36:3), <anonymous>:70:7)
    at <anonymous>:1:72`;
    expect(scriptFrames(stack)).toEqual(SCRIPT_FRAMES);
  });

  it("reads the frames from a SpiderMonkey stack", () => {
    const stack = `recordWaits@http://localhost:5199/src/sim/scripting/sandbox/traced-api.ts:52:51
d@http://localhost:5199/src/sim/scripting/sandbox/native-script.ts line 36 > Function:133:15
stackInLoop@ba-sim/tordont.ts:25:29
runNatively/info.create/<@http://localhost:5199/src/sim/scripting/sandbox/native-script.ts line 36 > Function:70:7
@debugger eval code:1:72`;
    expect(scriptFrames(stack)).toEqual(SCRIPT_FRAMES);
  });

  it("reads the frames from a QuickJS stack, without the guest program's", () => {
    const stack = `    at step (script.js:78:36)
    at next (native)
    at <anonymous> (<input>:133:15)
    at next (native)
    at stackInLoop (ba-sim/tordont.ts:25:29)
    at next (native)
    at <anonymous> (<input>:70:7)
    at <eval> (script.js:21:11)`;
    expect(scriptFrames(stack)).toEqual(SCRIPT_FRAMES);
  });
});

describe("scriptLine", () => {
  it("returns the innermost line of the script's own source, past the helpers'", () => {
    const stack = `    at hideFromHealerSpawn (ba-sim/healers.ts:7:9)
    at <anonymous> (<input>:70:7)`;
    expect(scriptLine(stack)).toBe(68);
  });
});
