export const DEFAULT_DDRAGON_VERSION = "15.10.1";

const DDRAGON_VERSIONS_URL =
  "https://ddragon.leagueoflegends.com/api/versions.json";
const DDRAGON_CDN_BASE_URL = "https://ddragon.leagueoflegends.com/cdn";

const CHAMPION_KEY_OVERRIDES: Record<string, string> = {
  FiddleSticks: "Fiddlesticks",
  Wukong: "MonkeyKing",
};

let cachedVersion: string | null = null;
let pendingVersionPromise: Promise<string> | null = null;

export async function getLatestDDragonVersion(
  signal?: AbortSignal,
): Promise<string> {
  if (cachedVersion !== null) {
    return cachedVersion;
  }

  if (!pendingVersionPromise) {
    pendingVersionPromise = fetch(DDRAGON_VERSIONS_URL, { signal })
      .then(async (response): Promise<string> => {
        if (!response.ok) {
          return DEFAULT_DDRAGON_VERSION;
        }

        const versions: unknown = await response.json();
        if (
          Array.isArray(versions) &&
          versions.length > 0 &&
          typeof versions[0] === "string" &&
          versions[0].trim().length > 0
        ) {
          cachedVersion = versions[0].trim();
          return cachedVersion;
        }

        return DEFAULT_DDRAGON_VERSION;
      })
      .catch(() => DEFAULT_DDRAGON_VERSION)
      .finally(() => {
        pendingVersionPromise = null;
      });
  }

  return pendingVersionPromise;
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
