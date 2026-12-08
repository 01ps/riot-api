import { useEffect, useState } from "react";
import { Swords } from "lucide-react";
import baronIcon from "@/components/icons/baron.svg";
import goldIcon from "@/components/icons/gold.svg";
import inhibitorIcon from "@/components/icons/inhibitor.svg";
import towerIcon from "@/components/icons/tower.svg";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { DragonIcons } from "@/components/match/DragonIcons";
import { cn } from "@/lib/utils";
import type {
  EventTeam,
  LiveGameState,
  NormalizedTeam,
} from "@/types/lolesports";
import { formatGold, formatGoldDiff } from "@/utils/time";

export interface TeamSummaryBarProps {
  blueTeam: NormalizedTeam;
  redTeam: NormalizedTeam;
  blueInfo?: EventTeam;
  redInfo?: EventTeam;
  gameState: LiveGameState;
  patchVersion?: string;
}

function TeamLogo({
  src,
  code,
  name,
  side,
}: {
  src?: string;
  code: string;
  name: string;
  side: "blue" | "red";
}) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const accentClass =
    side === "blue"
      ? "border-sky-500/35 bg-sky-500/10 text-sky-300"
      : "border-rose-500/35 bg-rose-500/10 text-rose-300";

  if (!src || hasError) {
    return (
      <div
        className={cn(
          "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-sm font-bold tracking-wide",
          accentClass,
        )}
        aria-hidden="true"
      >
        {code.slice(0, 3).toUpperCase()}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border p-1.5",
        accentClass,
      )}
    >
      <img
        src={src}
        alt={name}
        className="h-full w-full object-contain"
        onError={() => setHasError(true)}
      />
    </div>
  );
}

function getGameStatusBadge(gameState: LiveGameState): {
  label: string;
  variant: "live" | "warning" | "secondary";
} {
  switch (gameState) {
    case "in_game":
      return { label: "LIVE", variant: "live" };
    case "paused":
      return { label: "PAUSADO", variant: "warning" };
    case "finished":
      return { label: "FINALIZADO", variant: "secondary" };
  }
}

interface ObjectivePillProps {
  icon: string;
  label: string;
  value: string | number;
}

function ObjectivePill({ icon, label, value }: ObjectivePillProps) {
  return (
    <div
      className="inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-background/50 px-2.5 py-1 text-xs"
      title={label}
    >
      <img
        src={icon}
        alt={label}
        className="h-3.5 w-3.5 shrink-0 object-contain opacity-90"
      />
      <span className="font-semibold tabular-nums text-foreground">
        {value}
      </span>
      <span className="hidden text-[11px] text-muted-foreground xl:inline">
        {label}
      </span>
    </div>
  );
}

export function TeamSummaryBar({
  blueTeam,
  redTeam,
  blueInfo,
  redInfo,
  gameState,
  patchVersion,
}: TeamSummaryBarProps) {
  const blueCode = blueInfo?.code || "BLUE";
  const redCode = redInfo?.code || "RED";
  const blueName = blueInfo?.name || "Blue Team";
  const redName = redInfo?.name || "Red Team";

  const status = getGameStatusBadge(gameState);
  const goldDiff = blueTeam.totalGold - redTeam.totalGold;
  const totalCombinedGold = blueTeam.totalGold + redTeam.totalGold;
  const blueGoldPercent =
    totalCombinedGold > 0
      ? Math.max(15, Math.min(85, (blueTeam.totalGold / totalCombinedGold) * 100))
      : 50;

  return (
    <Card className="overflow-hidden border-border/80 bg-card/95 shadow-sm">
      <div
        className="h-1 w-full bg-gradient-to-r from-sky-500 via-border to-rose-500"
        aria-hidden="true"
      />
      <CardContent className="space-y-4 p-4 sm:p-5">
        {/* Top Row: Teams + Scoreboard */}
        <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
          {/* Blue Side */}
          <div className="flex items-center gap-3">
            <TeamLogo
              src={blueInfo?.image}
              code={blueCode}
              name={blueName}
              side="blue"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  {blueCode}
                </span>
                {blueInfo?.result?.gameWins !== undefined && (
                  <Badge
                    variant="outline"
                    className="border-sky-500/40 bg-sky-500/10 px-1.5 py-0 text-[11px] tabular-nums text-sky-300"
                  >
                    {blueInfo.result.gameWins}V
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {blueName}
              </p>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                Lado Azul
              </span>
            </div>
          </div>

          {/* Center Scoreboard */}
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-border/70 bg-background/60 px-5 py-3">
            <div className="flex items-center gap-2">
              <Badge variant={status.variant} className="gap-1.5">
                {gameState === "in_game" && (
                  <span
                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-current"
                    aria-hidden="true"
                  />
                )}
                {status.label}
              </Badge>
              {patchVersion && (
                <Badge variant="outline" className="text-[11px] font-normal">
                  Patch {patchVersion}
                </Badge>
              )}
            </div>

            <div
              className="flex items-center gap-4"
              aria-label={`Abates: ${blueCode} ${blueTeam.totalKills} contra ${redCode} ${redTeam.totalKills}`}
            >
              <span className="text-3xl font-extrabold tabular-nums tracking-tight text-sky-400 sm:text-4xl">
                {blueTeam.totalKills}
              </span>
              <Swords
                className="h-5 w-5 text-muted-foreground"
                aria-hidden="true"
              />
              <span className="text-3xl font-extrabold tabular-nums tracking-tight text-rose-400 sm:text-4xl">
                {redTeam.totalKills}
              </span>
            </div>

            <div>
              {goldDiff === 0 ? (
                <Badge variant="outline" className="text-[11px] tabular-nums">
                  Ouro empatado
                </Badge>
              ) : goldDiff > 0 ? (
                <Badge
                  variant="outline"
                  className="border-sky-500/40 bg-sky-500/10 text-[11px] tabular-nums text-sky-300"
                >
                  {blueCode} {formatGoldDiff(goldDiff)} ouro
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-rose-500/40 bg-rose-500/10 text-[11px] tabular-nums text-rose-300"
                >
                  {redCode} {formatGoldDiff(Math.abs(goldDiff))} ouro
                </Badge>
              )}
            </div>
          </div>

          {/* Red Side */}
          <div className="flex items-center justify-end gap-3 md:flex-row">
            <div className="min-w-0 text-right">
              <div className="flex items-center justify-end gap-2">
                {redInfo?.result?.gameWins !== undefined && (
                  <Badge
                    variant="outline"
                    className="border-rose-500/40 bg-rose-500/10 px-1.5 py-0 text-[11px] tabular-nums text-rose-300"
                  >
                    {redInfo.result.gameWins}V
                  </Badge>
                )}
                <span className="truncate text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  {redCode}
                </span>
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {redName}
              </p>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">
                Lado Vermelho
              </span>
            </div>
            <TeamLogo
              src={redInfo?.image}
              code={redCode}
              name={redName}
              side="red"
            />
          </div>
        </div>

        {/* Gold Ratio Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-medium tabular-nums">
            <span className="text-sky-300">
              {formatGold(blueTeam.totalGold)} ouro
            </span>
            <span className="text-muted-foreground">Economia</span>
            <span className="text-rose-300">
              {formatGold(redTeam.totalGold)} ouro
            </span>
          </div>
          <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-sky-500/85 transition-all duration-500"
              style={{ width: `${blueGoldPercent}%` }}
            />
            <div
              className="h-full bg-rose-500/85 transition-all duration-500"
              style={{ width: `${100 - blueGoldPercent}%` }}
            />
          </div>
        </div>

        <Separator />

        {/* Bottom Row: Objectives & Dragons */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Blue Objectives */}
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ObjectivePill
                icon={goldIcon}
                label="Ouro"
                value={formatGold(blueTeam.totalGold)}
              />
              <ObjectivePill
                icon={towerIcon}
                label="Torres"
                value={blueTeam.towers}
              />
              <ObjectivePill
                icon={inhibitorIcon}
                label="Inibidores"
                value={blueTeam.inhibitors}
              />
              <ObjectivePill
                icon={baronIcon}
                label="Barões"
                value={blueTeam.barons}
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Dragões:
              </span>
              <DragonIcons dragons={blueTeam.dragons} align="left" />
            </div>
          </div>

          {/* Red Objectives */}
          <div className="flex flex-col gap-2.5 lg:items-end">
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <ObjectivePill
                icon={goldIcon}
                label="Ouro"
                value={formatGold(redTeam.totalGold)}
              />
              <ObjectivePill
                icon={towerIcon}
                label="Torres"
                value={redTeam.towers}
              />
              <ObjectivePill
                icon={inhibitorIcon}
                label="Inibidores"
                value={redTeam.inhibitors}
              />
              <ObjectivePill
                icon={baronIcon}
                label="Barões"
                value={redTeam.barons}
              />
            </div>
            <div className="flex items-center gap-2 lg:justify-end">
              <span className="text-[11px] font-medium text-muted-foreground">
                Dragões:
              </span>
              <DragonIcons dragons={redTeam.dragons} align="right" />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
