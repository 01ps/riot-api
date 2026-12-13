import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../../../api/feed";
import type { EventGameState, LiveGameState } from "@/types/lolesports";
import { getLatestDDragonVersion } from "../ddragon";
import { createCache, DAY } from "../cache";
import { getEventDetails, getSchedule } from "../lolesports";
import { startPolling } from "../polling";
import { watchGame } from "../watchGame";

const network = vi.fn<typeof fetch>();
const clock = vi.advanceTimersByTimeAsync;
const start = Date.parse("2026-01-01T12:00:00Z");
let documentMock: EventTarget & { hidden: boolean };
let connection: { onLine: boolean };
let game = 100;

function frame(
  state: LiveGameState = "in_game",
  timestamp = new Date().toISOString(),
) {
  const team = { participants: [], dragons: [], totalGold: 1000 };
  return Response.json({
    frames: [
      {
        gameState: state,
        rfc460Timestamp: timestamp,
        blueTeam: team,
        redTeam: team,
      },
    ],
  });
}

function live(state: LiveGameState = "in_game") {
  network.mockImplementation(async (url) =>
    String(url).includes("kind=window")
      ? frame(state)
      : Response.json({
          frames: [
            { rfc460Timestamp: new Date().toISOString(), participants: [] },
          ],
        }),
  );
}

function watch(state: EventGameState = "inProgress", id = String(++game)) {
  const callbacks = {
    onEvent: vi.fn(),
    onSnapshot: vi.fn(),
    onError: vi.fn(),
    onLoading: vi.fn(),
  };
  const watcher = watchGame("match-" + id, id, state, callbacks);
  return { ...watcher, ...callbacks, id };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(start);
  documentMock = Object.assign(new EventTarget(), { hidden: false });
  connection = { onLine: true };
  vi.stubGlobal("document", documentMock);
  vi.stubGlobal("navigator", connection);
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("fetch", network.mockReset());
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("scoreboard traffic", () => {
  it("makes six window and two details requests per active minute", async () => {
    live();
    const watcher = watch();
    await clock(59_999);
    const urls = network.mock.calls.map(([url]) => String(url));
    expect(urls.filter((url) => url.includes("kind=window"))).toHaveLength(6);
    expect(urls.filter((url) => url.includes("kind=details"))).toHaveLength(2);
    expect(urls[0]).toContain("time=" + (start - 30_000));
    watcher.stop();
  });

  it("uses a 30 second interval while paused", async () => {
    live("paused");
    watch();
    await clock(59_999);
    expect(network).toHaveBeenCalledTimes(4);
  });

  it("checks only metadata for a scheduled game", async () => {
    network.mockImplementation(async () =>
      Response.json({
        data: { event: { match: { games: [{ state: "inProgress" }] } } },
      }),
    );
    const watcher = watch("unstarted");
    await clock(59_999);
    expect(network).not.toHaveBeenCalled();
    await clock(1);
    expect(network).toHaveBeenCalledTimes(1);
    expect(String(network.mock.calls[0][0])).toContain("getEventDetails");
    expect(watcher.onEvent).toHaveBeenCalledOnce();
  });

  it("stops on an expired completed game, but allows manual refresh", async () => {
    network.mockImplementation(async () => new Response(null, { status: 204 }));
    const watcher = watch("completed");
    await clock(180_000);
    expect(network).toHaveBeenCalledOnce();
    await watcher.refresh();
    expect(network).toHaveBeenCalledTimes(2);
  });

  it("does not retry a failed completed game indefinitely", async () => {
    network.mockRejectedValue(new Error("unavailable"));
    const watcher = watch("completed");
    await clock(180_000);
    expect(network).toHaveBeenCalledOnce();
    expect(watcher.onError).toHaveBeenCalledWith("unavailable");
  });

  it("reuses a finished frame when switching back to the same game", async () => {
    live("finished");
    const first = watch();
    await clock(90_000);
    first.stop();
    const second = watch("completed", first.id);
    await clock(60_000);
    expect(network).toHaveBeenCalledTimes(2);
    expect(second.onSnapshot).toHaveBeenCalledOnce();
  });

  it("falls back once and keeps details aligned with the older window", async () => {
    live();
    network.mockResolvedValueOnce(new Response(null, { status: 204 }));
    watch();
    await clock(10_000);
    const times = network.mock.calls.map(
      ([url]) =>
        Number(
          new URL(String(url), "https://local.test").searchParams.get("time"),
        ) - start,
    );
    expect(times).toEqual([-30_000, -60_000, -60_000, -50_000]);
  });

  it("renders the window while details take 12 seconds without overlapping polls", async () => {
    network.mockImplementation(async (url) => {
      if (String(url).includes("kind=window")) return frame();
      await new Promise((resolve) => setTimeout(resolve, 12_000));
      return Response.json({ frames: [] });
    });
    const watcher = watch();
    await clock(11_000);
    expect(watcher.onSnapshot).toHaveBeenCalledOnce();
    expect(network).toHaveBeenCalledTimes(2);
    expect(network.mock.calls[1][1]?.signal?.aborted).toBe(false);
    await clock(2000);
    expect(network).toHaveBeenCalledTimes(3);
  });

  it("ignores duplicate frames, but refreshes both feeds manually", async () => {
    network.mockImplementation(async (url) =>
      String(url).includes("kind=window")
        ? frame("in_game", new Date(start).toISOString())
        : Response.json({ frames: [] }),
    );
    const watcher = watch();
    await clock(10_000);
    expect(watcher.onSnapshot).toHaveBeenCalledOnce();
    expect(network).toHaveBeenCalledTimes(3);
    await watcher.refresh();
    expect(network).toHaveBeenCalledTimes(5);
    expect(watcher.onSnapshot).toHaveBeenCalledOnce();
  });

  it("checks the match state when the live feed disappears", async () => {
    network.mockImplementation(async (url) =>
      String(url).includes("getEventDetails")
        ? Response.json({
            data: { event: { match: { games: [{ state: "completed" }] } } },
          })
        : new Response(null, { status: 204 }),
    );
    const watcher = watch();
    await clock(60_000);
    expect(watcher.onEvent).toHaveBeenCalledOnce();
    expect(
      network.mock.calls.every(
        ([url]) => !String(url).includes("kind=details"),
      ),
    ).toBe(true);
  });

  it("suspends hidden and offline games and resumes immediately", async () => {
    live();
    const watcher = watch();
    await clock(1);
    documentMock.hidden = true;
    documentMock.dispatchEvent(new Event("visibilitychange"));
    await clock(60_000);
    expect(network).toHaveBeenCalledTimes(2);
    connection.onLine = false;
    window.dispatchEvent(new Event("offline"));
    documentMock.hidden = false;
    documentMock.dispatchEvent(new Event("visibilitychange"));
    await clock(60_000);
    expect(network).toHaveBeenCalledTimes(2);
    connection.onLine = true;
    window.dispatchEvent(new Event("online"));
    await clock(1);
    expect(network).toHaveBeenCalledTimes(4);
    watcher.stop();
    await clock(60_000);
    expect(network).toHaveBeenCalledTimes(4);
  });

  it("backs off for 20, 40 and 60 seconds, then returns to normal", async () => {
    const poll = vi
      .fn()
      .mockRejectedValueOnce(1)
      .mockRejectedValueOnce(2)
      .mockRejectedValueOnce(3)
      .mockResolvedValue(10_000);
    startPolling(poll, vi.fn());
    for (const delay of [20, 40, 60, 10]) {
      const count = poll.mock.calls.length;
      await clock(delay * 1000 - 1);
      expect(poll).toHaveBeenCalledTimes(count);
      await clock(1);
      expect(poll).toHaveBeenCalledTimes(count + 1);
    }
  });
});

describe("cache and request sharing", () => {
  it("isolates cancelled callers, expires data and bypasses it on refresh", async () => {
    const cache = createCache<number>();
    const load = vi.fn(async (signal: AbortSignal) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      signal.throwIfAborted();
      return 42;
    });
    const controller = new AbortController();
    const cancelled = cache.get("a", load, 100, { signal: controller.signal });
    const other = cache.get("a", load, 100);
    controller.abort();
    await expect(cancelled).rejects.toMatchObject({ name: "AbortError" });
    await clock(10);
    expect(await other).toBe(42);
    expect(await cache.get("a", load, 100)).toBe(42);
    expect(load).toHaveBeenCalledOnce();
    const fresh = cache.get("a", load, 100, { force: true });
    await clock(10);
    await fresh;
    expect(load).toHaveBeenCalledTimes(2);
    await clock(100);
    expect(cache.read("a")).toBeUndefined();
  });

  it("caches the agenda for 30s and past pages for 5 minutes", async () => {
    network.mockImplementation(async () =>
      Response.json({ data: { schedule: { events: [] } } }),
    );
    for (const t of [0, 29_999, 30_000, 300_000]) {
      vi.setSystemTime(start + t);
      await getSchedule();
      await getSchedule({ pageToken: "past" });
    }
    expect(network).toHaveBeenCalledTimes(5);
    await getSchedule({ force: true });
    expect(network).toHaveBeenCalledTimes(6);
  });

  it("shares the Data Dragon version for 24 hours without browser storage", async () => {
    network.mockImplementation(async () => Response.json(["16.1.1"]));
    expect(await getLatestDDragonVersion()).toBe("16.1.1");
    await clock(DAY - 1);
    await getLatestDDragonVersion();
    expect(network).toHaveBeenCalledOnce();
    await clock(1);
    await getLatestDDragonVersion();
    expect(network).toHaveBeenCalledTimes(2);
  });

  it("retains completed series metadata for a day", async () => {
    network.mockImplementation(async () =>
      Response.json({
        data: {
          event: {
            match: { games: [{ state: "completed" }, { state: "unneeded" }] },
          },
        },
      }),
    );
    await getEventDetails("done");
    await clock(DAY - 1);
    await getEventDetails("done");
    expect(network).toHaveBeenCalledOnce();
    await clock(1);
    await getEventDetails("done");
    expect(network).toHaveBeenCalledTimes(2);
  });
});

describe("shared feed", () => {
  async function request(url: string) {
    const res = { statusCode: 0, setHeader: vi.fn(), end: vi.fn() };
    await handler({ method: "GET", url }, res);
    return res;
  }

  it("shares 100 concurrent reads and only sends the latest frame", async () => {
    network.mockImplementation(async () =>
      Response.json({ frames: [1, 2, 3], esportsGameId: "42" }),
    );
    const url = "/api/feed?kind=window&id=42&time=" + start;
    const results = await Promise.all(
      Array.from({ length: 100 }, () => request(url)),
    );
    await request(url);
    expect(network).toHaveBeenCalledOnce();
    for (const res of results) {
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.end.mock.calls[0][0])).toEqual({
        frames: [3],
        esportsGameId: "42",
      });
    }
    await clock(10_000);
    await request(url);
    expect(network).toHaveBeenCalledTimes(2);
  });

  it("does not cache upstream failures", async () => {
    network
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    const url = "/api/feed?kind=details&id=41&time=" + start;
    expect((await request(url)).statusCode).toBe(503);
    expect((await request(url)).statusCode).toBe(204);
  });
});
