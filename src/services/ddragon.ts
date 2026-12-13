import { createCache, DAY } from "./cache";

export const DEFAULT_DDRAGON_VERSION = "15.10.1";

const DDRAGON_VERSIONS_URL =
  "https://ddragon.leagueoflegends.com/api/versions.json";
const DDRAGON_CDN_BASE_URL = "https://ddragon.leagueoflegends.com/cdn";

const CHAMPION_KEY_OVERRIDES: Record<string, string> = {
  FiddleSticks: "Fiddlesticks",
  Wukong: "MonkeyKing",
};

const versions = createCache<string>(1);
const STORAGE_KEY = "ddragon-version";

export async function getLatestDDragonVersion(
  signal?: AbortSignal,
): Promise<string> {
  try {
    const saved = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) ?? "null",
    );
    if (
      saved?.expires > Date.now() &&
      typeof saved.version === "string" &&
      saved.version
    ) {
      return saved.version;
    }
  } catch {
    // Storage may be unavailable in private browsing.
  }

  return versions
    .get(
      STORAGE_KEY,
      async (sharedSignal) => {
        const response = await fetch(DDRAGON_VERSIONS_URL, {
          signal: AbortSignal.any([sharedSignal, AbortSignal.timeout(8_000)]),
        });
        if (!response.ok) throw new Error("Data Dragon indisponível");
        const data: unknown = await response.json();
        const version =
          Array.isArray(data) && typeof data[0] === "string" && data[0].trim();
        if (!version) throw new Error("Versão indisponível");
        try {
          window.localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({ version, expires: Date.now() + DAY }),
          );
        } catch {
          // The in-memory cache still works.
        }
        return version;
      },
      DAY,
      { signal },
    )
    .catch(() => DEFAULT_DDRAGON_VERSION);
}

export function normalizeChampionKey(championId: string): string {
  const trimmed = championId.trim();
  return CHAMPION_KEY_OVERRIDES[trimmed] ?? trimmed;
}

export function getChampionIconUrl(
  championId: string,
  version = DEFAULT_DDRAGON_VERSION,
): string {
  const normalizedKey = normalizeChampionKey(championId);
  return `${DDRAGON_CDN_BASE_URL}/${version}/img/champion/${normalizedKey}.png`;
}

export function getItemIconUrl(
  itemId: number,
  version = DEFAULT_DDRAGON_VERSION,
): string {
  return `${DDRAGON_CDN_BASE_URL}/${version}/img/item/${itemId}.png`;
}
