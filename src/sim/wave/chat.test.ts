import { describe, expect, it } from "vitest";
import { chat, FRIENDS_CHAT, MAX_CHAT_LENGTH, showsInChatbox, typedChat } from "./chat";
import { InputQueue } from "../controller";
import type { DefenderScript, HealerScript } from "../../scripting/script";
import { lateReserveCalls } from "../../ba-sim/utils/penance/reserves";
import { typedTime } from "../../ba-sim/utils/wave-end/wave-end";
import { ScriptedGame } from "../../scripting/run/scripted-game";
import { testGame } from "../test-game";
import { pushStall } from "../../scripting/api/test-stalls";
import { tile } from "../tile";

const chatOf = (game: ReturnType<typeof testGame>["game"]) =>
  game.messages.filter(({ channel }) => channel !== undefined);

// a defender with a healer next to them and a collector across the arena
function team() {
  const { game, input } = testGame();
  game.defender.position = tile(30, 30);
  const healer = game.addPlayer(tile(31, 30), "healer", new InputQueue());
  const collector = game.addPlayer(tile(30, 50), "collector", new InputQueue());
  return { game, input, healer, collector };
}

describe("typed chat", () => {
  it("sends a line with a leading slash to friends chat", () => {
    expect(typedChat("/t")).toEqual({ type: "chat", channel: "friends", text: "t" });
    expect(typedChat("hi")).toEqual({ type: "chat", channel: "public", text: "hi" });
    expect(typedChat("/ ")).toBeNull();
  });

  it("shows friends chat to the whole team", () => {
    const { game, healer, collector } = team();
    chat(game, healer, "friends", "t");
    const [message] = chatOf(game);
    expect([game.defender, healer, collector].map((player) => showsInChatbox(message!, player))).toEqual([
      true,
      true,
      true,
    ]);
    expect(FRIENDS_CHAT).toBe("Ba Sim");
  });

  it("takes only a player's first message each tick", () => {
    const { game, healer, collector } = team();
    chat(game, healer, "friends", "t");
    chat(game, healer, "public", "hi");
    chat(game, collector, "friends", "r");
    expect(chatOf(game).map(({ text }) => text)).toEqual(["T", "R"]);
    game.tick();
    chat(game, healer, "public", "hi");
    expect(chatOf(game).map(({ text }) => text)).toEqual(["T", "R", "Hi"]);
  });

  it("shows public chat only to players in render range", () => {
    const { game, healer, collector } = team();
    chat(game, healer, "public", "hi");
    const [message] = chatOf(game);
    expect([game.defender, healer, collector].map((player) => showsInChatbox(message!, player))).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("cuts a message to the client's limit and skips a blank one", () => {
    const { game, healer } = team();
    chat(game, healer, "friends", "   ");
    chat(game, healer, "friends", "x".repeat(MAX_CHAT_LENGTH + 5));
    expect(chatOf(game).map(({ text }) => text.length)).toEqual([MAX_CHAT_LENGTH]);
  });

  it("capitalizes the first letter", () => {
    const { game, healer } = team();
    chat(game, healer, "friends", "  hello team");
    expect(chatOf(game).map(({ text }) => text)).toEqual(["Hello team"]);
  });

  it("goes out while the player is busy", () => {
    const { game, input } = team();
    pushStall(input, game.defender, "herblore-cape");
    game.tick();
    input.push({ type: "chat", channel: "friends", text: "r" });
    game.tick();
    expect(chatOf(game).map(({ text }) => text)).toEqual(["R"]);
  });
});

describe("chat in scripts", () => {
  it("reads teammates' friends chat by slot and role", () => {
    const healer: HealerScript = function* (h) {
      h.chat("t");
      yield* h.wait();
    };
    const read: string[] = [];
    const defender: DefenderScript = function* (d) {
      yield* d.waitUntil(() => d.chatMessages.length > 0, 5);
      read.push(...d.chatMessages.map(({ role, channel, text }) => `${role} ${channel} ${text}`));
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [
      { seat: "healer", script: healer },
      { seat: "defender", script: defender },
    ]);
    for (let i = 0; i < 4; i++) {
      scripted.tick();
    }
    expect(read).toEqual(["healer friends T"]);
    scripted.dispose();
  });

  it("types the defender's call in friends chat once a calling healer has alched the horn", () => {
    const script: HealerScript = function* (h) {
      h.keepCalling({ firstCall: "asap" });
      yield* h.alchHorn();
      yield* h.wait(Infinity);
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [{ seat: "healer", script }]);
    const calls = new Set<string>();
    while (scripted.game.ticks < 60) {
      scripted.tick();
      if (scripted.game.callsStarted) {
        calls.add(scripted.game.call);
      }
    }
    // the alch lands before the first horn call, so each call goes to chat: the first, then the change at 30.6
    const typed = chatOf(scripted.game).map(({ channel, text }) => `${channel} ${text}`);
    expect(typed).toEqual([...calls].map((call) => `friends ${call[0]!.toUpperCase()}`));
    expect(scripted.game.horns.heardBy("defender")).toBeNull();
    scripted.dispose();
  });

  it("goes out one message a tick, in order", () => {
    const script: HealerScript = function* (h) {
      h.chat("coll render");
      h.chat("rp me");
      yield* h.wait(3);
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [{ seat: "healer", script }]);
    for (let i = 0; i < 4; i++) {
      scripted.tick();
    }
    const [first, second, ...rest] = chatOf(scripted.game);
    expect([first!.text, second!.text, rest.length]).toEqual(["Coll render", "Rp me", 0]);
    expect(second!.tick - first!.tick).toBe(1);
    scripted.dispose();
  });

  it("goes out with the script's next commands, costing no tick", () => {
    const sent: string[][] = [];
    const script: HealerScript = function* (h) {
      h.chat("s");
      yield* h.send(h.clicks.walk(tile(40, 30)));
    };
    const scripted = new ScriptedGame({ ...testGame().game.options }, [{ seat: "healer", script }]);
    scripted.tick();
    scripted.tick();
    const healer = scripted.recording().seats.find(({ role }) => role === "healer")!;
    sent.push(...[...healer.commands.values()].map((commands) => commands.map(({ type }) => type)));
    expect(sent).toEqual([["chat", "walk"]]);
    scripted.dispose();
  });
});

describe("typed calls", () => {
  it("types wave times without a trailing .0", () => {
    expect([typedTime(110), typedTime(104), typedTime(63)]).toEqual(["66", "62.4", "37.8"]);
  });

  it("calls the reserves coming later than the code's", () => {
    const goal = { cap: 4, spawnOn: { 5: 70, 6: 80, 7: 100 }, code: {} };
    expect(lateReserveCalls(goal, (id) => ({ 5: 70, 6: 90, 7: Infinity })[id]!)).toEqual(["54sp"]);
  });
});
