import { describe, expect, it } from "vitest";
import type { GameMessage } from "../../sim/game";
import type { Player } from "../../sim/player/player";
import { ChatAlerts } from "./chat-alerts";
import { ChatFilters, type ChatTab } from "./chat-filters";

const viewer = {} as Player;
const teammate = {} as Player;
const game: GameMessage = { tick: 1, text: "You load the hopper.", to: null };
const friendsChat: GameMessage = { tick: 2, text: "51p", to: null, from: teammate, channel: "friends" };

function alertsWith(open: ChatTab | null): { alerts: ChatAlerts; filters: ChatFilters } {
  const filters = new ChatFilters(null);
  if (open !== "all") {
    filters.press(open ?? "all");
  }
  const alerts = new ChatAlerts(filters);
  alerts.update({ tick: 1, messages: [game], viewer }, 0);
  return { alerts, filters };
}

const LATER = { tick: 2, messages: [game, friendsChat], viewer };

describe("chat alerts", () => {
  it("blinks a tab with a new message, then keeps it blue until it's opened", () => {
    const { alerts } = alertsWith(null);
    alerts.update(LATER, 0);
    const blue = [0, 479, 480, 979, 980, 1480, 3980, 4479, 4480, 60_000].map((now) => alerts.isBlue("channel", now));
    expect(blue).toEqual([false, false, true, true, false, true, false, false, true, true]);
    alerts.stop("channel");
    expect(alerts.isBlue("channel", 60_000)).toBe(false);
  });

  it("leaves messages alone that were there on the first frame", () => {
    expect(alertsWith(null).alerts.isBlue("game", 500)).toBe(false);
  });

  it("skips messages that the open tab shows", () => {
    for (const open of ["all", "channel"] as const) {
      const { alerts } = alertsWith(open);
      alerts.update(LATER, 0);
      expect(alerts.isBlue("channel", 500)).toBe(false);
    }
  });

  it("skips messages that a filter hides", () => {
    const { alerts, filters } = alertsWith("game");
    filters.setFilter("channel", "Off");
    alerts.update(LATER, 0);
    expect(alerts.isBlue("channel", 500)).toBe(false);
  });

  it("ends every flash when the wave goes back or the All tab is pressed", () => {
    const { alerts } = alertsWith(null);
    alerts.update(LATER, 0);
    alerts.stop("all");
    expect(alerts.isBlue("channel", 500)).toBe(false);
    alerts.update({ ...LATER, messages: [...LATER.messages, friendsChat] }, 0);
    expect(alerts.isBlue("channel", 500)).toBe(true);
    alerts.update({ tick: 0, messages: [], viewer }, 500);
    expect(alerts.isBlue("channel", 500)).toBe(false);
  });
});
