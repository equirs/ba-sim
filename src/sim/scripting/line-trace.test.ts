import { describe, expect, it } from "vitest";
import { scriptLines } from "./line-trace";

describe("scriptLines", () => {
  it("reads the script's frames from a V8 stack, outermost first, ignoring other anonymous code", () => {
    const stack = `Error
    at recordWaits (http://localhost:5199/src/sim/scripting/sandbox/traced-api.ts:52:51)
    at recordWaits.next (<anonymous>)
    at d (eval at runNatively (http://localhost:5199/src/sim/scripting/sandbox/native-script.ts:36:3), <anonymous>:133:15)
    at d.next (<anonymous>)
    at eval (eval at runNatively (http://localhost:5199/src/sim/scripting/sandbox/native-script.ts:36:3), <anonymous>:70:7)
    at <anonymous>:1:72`;
    expect(scriptLines(stack)).toEqual([68, 131]);
  });

  it("reads the script's frames from a SpiderMonkey stack", () => {
    const stack = `recordWaits@http://localhost:5199/src/sim/scripting/sandbox/traced-api.ts:52:51
d@http://localhost:5199/src/sim/scripting/sandbox/native-script.ts line 36 > Function:133:15
runNatively/info.create/<@http://localhost:5199/src/sim/scripting/sandbox/native-script.ts line 36 > Function:70:7
@debugger eval code:1:72`;
    expect(scriptLines(stack)).toEqual([68, 131]);
  });

  it("reads the script's frames from a QuickJS stack, without the module's", () => {
    const stack = `    at <anonymous> (<input>:8:35)
    at next (native)
    at stackInLoop (script.js:120:9)
    at next (native)
    at <anonymous> (<input>:6:20)
    at <eval> (script.js:21:11)`;
    expect(scriptLines(stack)).toEqual([4, 6]);
  });
});
