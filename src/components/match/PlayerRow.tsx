import { memo, useEffect, useState } from "react";
import csIcon from "@/components/icons/cs.svg";
import goldIcon from "@/components/icons/gold.svg";
import percentIcon from "@/components/icons/percent.svg";
import { cn } from "@/lib/utils";
import { getChampionIconUrl, getItemIconUrl } from "@/services/ddragon";
import type { NormalizedPlayer } from "@/types/lolesports";
import { formatGold } from "@/utils/time";

export interface PlayerRowProps {
  player: NormalizedPlayer;
  side: "blue" | "red";
  ddragonVersion: string;
}

const ROLE_LABELS: Record<string, string> = {
  top: "TOP",
  jungle: "JGL",
  mid: "MID",
  middle: "MID",
  bottom: "BOT",
  bot: "BOT",
  adc: "BOT",
  support: "SUP",
  utility: "SUP",
};

function formatRole(role: string): string {
  const normalized = role.trim().toLowerCase();
  return ROLE_LABELS[normalized] ?? (role ? role.toUpperCase() : "—");
}

function ChampionAvatar({
  championId,
  level,
  ddragonVersion,
  side,
  isDead,
}: {
  championId: string;
  level: number;
  ddragonVersion: string;
  side: "blue" | "red";
  isDead: boolean;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [championId, ddragonVersion]);

  const borderAccent =
    side === "blue" ? "border-sky-500/45" : "border-rose-500/45";
  const fallbackBg =
    side === "blue"
      ? "bg-sky-500/15 text-sky-300"
      : "bg-rose-500/15 text-rose-300";

  return (
    <div className="relative h-12 w-12 shrink-0">
      {!imgError && championId && ddragonVersion ? (
        <img
          src={getChampionIconUrl(championId, ddragonVersion)}
          alt={championId}
          title={championId}
          onError={() => setImgError(true)}
          className={cn(
            "h-12 w-12 rounded-lg border object-cover",
            borderAccent,
            isDead && "grayscale opacity-65",
          )}
          loading="lazy"
        />
      ) : (
        <div
          className={cn(
            "flex h-12 w-12 items-center justify-center rounded-lg border text-xs font-bold uppercase",
            borderAccent,
            fallbackBg,
            isDead && "grayscale opacity-65",
          )}
          title={championId || "Campeão"}
        >
          {(championId || "??").slice(0, 2)}
        </div>
      )}
      <span
        className="absolute -right-1 -bottom-1 flex h-5 min-w-5 items-center justify-center rounded-md border border-border bg-background/95 px-1 text-[10px] font-bold tabular-nums text-foreground shadow-xs"
        title={`Nível ${level}`}
      >
        {level}
      </span>
    </div>
  );
}

function ItemSlot({
  itemId,
  ddragonVersion,
}: {
  itemId: number;
  ddragonVersion: string;
}) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [itemId, ddragonVersion]);

  if (!ddragonVersion || !itemId || itemId <= 0 || imgError) {
    return (
      <div
        className="h-7 w-7 rounded-md border border-border/50 bg-muted/40"
        aria-hidden="true"
      />
    );
  }

  return (
    <div className="h-7 w-7 overflow-hidden rounded-md border border-border/70 bg-background/80">
      <img
        src={getItemIconUrl(itemId, ddragonVersion)}
        alt={`Item ${itemId}`}
        title={`Item #${itemId}`}
        onError={() => setImgError(true)}
        className="h-full w-full object-cover"
        loading="lazy"
      />
    </div>
  );
}

function PlayerRowContent({ player, side, ddragonVersion }: PlayerRowProps) {
  const clampedHp = Math.max(
    0,
    Math.min(
      100,
      Number.isFinite(player.healthPercent) ? player.healthPercent : 0,
    ),
  );
  const isDead = player.maxHealth > 0 && player.currentHealth <= 0;

  const hpBarColor =
    clampedHp >= 50
      ? "bg-emerald-500"
      : clampedHp >= 25
        ? "bg-amber-500"
        : "bg-rose-500";

  const damageShare = Number.isFinite(player.championDamageShare)
    ? player.championDamageShare
    : 0;

  const itemSlots = Array.from(
    { length: 6 },
    (_, index) => player.items[index] ?? 0,
  );

  return (
    <div
      className={cn(
        "rounded-lg border border-border/70 bg-background/50 p-3 transition-colors duration-150 hover:bg-accent/35",
        side === "blue"
          ? "border-l-2 border-l-sky-500/60"
          : "border-l-2 border-l-rose-500/60",
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Portrait + Identity + HP Bar */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ChampionAvatar
            championId={player.championId}
            level={player.level}
            ddragonVersion={ddragonVersion}
            side={side}
            isDead={isDead}
          />

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider",
                  side === "blue"
                    ? "bg-sky-500/15 text-sky-300"
                    : "bg-rose-500/15 text-rose-300",
                )}
              >
                {formatRole(player.role)}
              </span>
              <span className="truncate text-sm font-semibold text-foreground">
                {player.summonerName}
              </span>
              {isDead && (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-300">
                  KO
                </span>
              )}
            </div>

            {/* HP Progress Bar */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] tabular-nums text-muted-foreground">
                <span className="truncate">{player.championId}</span>
                <span>
                  {Math.round(player.currentHealth)} /{" "}
                  {Math.round(player.maxHealth)} HP
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={`Vida de ${player.summonerName}`}
                aria-valuenow={Math.round(clampedHp)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-300",
                    hpBarColor,
                  )}
                  style={{ width: `${clampedHp}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Right: Stats + 6-Slot Item Grid */}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-2">
          {/* KDA, CS, Gold, Damage Share */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
            <div
              className="font-semibold text-foreground"
              title="Abates / Mortes / Assistências"
            >
              <span>{player.kills}</span>
              <span className="mx-0.5 text-muted-foreground">/</span>
              <span className="text-rose-400">{player.deaths}</span>
              <span className="mx-0.5 text-muted-foreground">/</span>
              <span>{player.assists}</span>
            </div>

            <div
              className="inline-flex items-center gap-1 text-muted-foreground"
              title="Tropas abatidas (CS)"
            >
              <img
                src={csIcon}
                alt="CS"
                className="h-3 w-3 opacity-80"
                loading="lazy"
              />
              <span className="font-medium text-foreground">
                {player.creepScore}
              </span>
            </div>

            <div
              className="inline-flex items-center gap-1 text-muted-foreground"
              title="Ouro acumulado"
            >
              <img
                src={goldIcon}
                alt="Ouro"
                className="h-3 w-3 opacity-80"
                loading="lazy"
              />
              <span className="font-medium text-amber-300">
                {formatGold(player.totalGold)}
              </span>
            </div>

            <div
              className="inline-flex items-center gap-1 text-muted-foreground"
              title="Participação no dano a campeões"
            >
              <img
                src={percentIcon}
                alt="Dano"
                className="h-3 w-3 opacity-80"
                loading="lazy"
              />
              <span className="font-medium text-foreground">
                {damageShare.toFixed(1)}%
              </span>
            </div>
          </div>

          {/* 6-slot Item Grid */}
          <div
            className="grid grid-cols-6 gap-1"
            aria-label={`Itens de ${player.summonerName}`}
          >
            {itemSlots.map((itemId, slotIndex) => (
              <ItemSlot
                key={`${player.participantId}-slot-${slotIndex}`}
                itemId={itemId}
                ddragonVersion={ddragonVersion}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export const PlayerRow = memo(PlayerRowContent, (prev, next) => {
  if (prev.side !== next.side || prev.ddragonVersion !== next.ddragonVersion)
    return false;
  const a = prev.player;
  const b = next.player;
  return (Object.keys(a) as (keyof NormalizedPlayer)[]).every((key) =>
    key === "items"
      ? a.items.length === b.items.length &&
        a.items.every((id, i) => id === b.items[i])
      : a[key] === b[key],
  );
});
