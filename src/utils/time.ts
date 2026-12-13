const TEN_SECONDS_MS = 10_000;
const DEFAULT_OFFSET_MS = -60_000;

export function getLatestWindowTimestamp(
  offsetMs = DEFAULT_OFFSET_MS,
  now = new Date(),
): string {
  const baseMs = Number.isFinite(now.getTime()) ? now.getTime() : Date.now();
  const targetMs = baseMs + offsetMs;
  const flooredMs = Math.floor(targetMs / TEN_SECONDS_MS) * TEN_SECONDS_MS;
  return new Date(flooredMs).toISOString();
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

export function formatMatchDateTime(
  isoString: string,
  locale = "pt-BR",
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  try {
    let formatter = dateFormatters.get(locale);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      dateFormatters.set(locale, formatter);
    }
    return formatter.format(date);
  } catch {
    return isoString;
  }
}

export function formatGold(gold: number): string {
  if (!Number.isFinite(gold)) {
    return "0";
  }

  if (Math.abs(gold) >= 1000) {
    return `${(gold / 1000).toFixed(1)}k`;
  }

  const rounded = Math.round(gold);
  return rounded === 0 ? "0" : String(rounded);
}

export function formatGoldDiff(diff: number): string {
  if (!Number.isFinite(diff) || diff === 0) {
    return "0";
  }

  const absDiff = Math.abs(diff);
  const sign = diff > 0 ? "+" : "-";

  if (absDiff >= 1000) {
    return `${sign}${(absDiff / 1000).toFixed(1)}k`;
  }

  const rounded = Math.round(absDiff);
  if (rounded === 0) {
    return "0";
  }

  return `${sign}${rounded}`;
}
