import { createCache } from "../src/services/cache.js";

const feed = createCache<{ body: string; status: number }>(128);
const base = "https://feed.lolesports.com/livestats/v1";

async function loadFrame(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  const empty = { status: 204, body: "" };
  if (response.status === 204 || response.status === 404) return empty;
  if (!response.ok) return { status: response.status, body: "" };

  const body = await response.text();
  if (!body.trim()) return empty;
  const data = JSON.parse(body);
  if (!Array.isArray(data?.frames)) throw new Error("Invalid frame list");
  if (!data.frames.length) return empty;

  // The scoreboard only renders the latest frame. Keep the match metadata.
  data.frames = [data.frames.at(-1)];
  return { status: 200, body: JSON.stringify(data) };
}

interface ResponseWriter {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

export default async function handler(
  req: { method?: string; url?: string },
  res: ResponseWriter,
) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.statusCode = 405;
    res.end();
    return;
  }
  const params = new URLSearchParams(req.url?.split("?")[1]);
  const kind = params.get("kind");
  const id = params.get("id") ?? "";
  const time = Number(params.get("time"));
  if (
    (kind !== "window" && kind !== "details") ||
    !/^\d{1,24}$/.test(id) ||
    !Number.isSafeInteger(time) ||
    time % 10_000 !== 0 ||
    Math.abs(Date.now() - time) > 300_000
  ) {
    res.statusCode = 400;
    res.end();
    return;
  }

  const stamp = encodeURIComponent(new Date(time).toISOString());
  const url = `${base}/${kind}/${id}?startingTime=${stamp}`;
  try {
    const result = await feed.get(
      url,
      () => loadFrame(url),
      ({ status }) => (status === 200 ? 10_000 : status === 204 ? 2_000 : 0),
    );
    res.statusCode = result.status;
    if (result.status === 200) {
      res.setHeader("Cache-Control", "public, max-age=0, s-maxage=10");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
    }
    res.end(result.body);
  } catch {
    res.statusCode = 502;
    res.end();
  }
}
