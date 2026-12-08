import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Trophy,
  X,
} from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { getSchedule } from "@/services/lolesports";
import type {
  ScheduleEvent,
  ScheduleEventState,
  ScheduleResult,
  ScheduleTeam,
} from "@/types/lolesports";
import { formatMatchDateTime } from "@/utils/time";

const STATUS_OPTIONS: ReadonlyArray<{
  value: ScheduleEventState;
  label: string;
}> = [
  { value: "inProgress", label: "Ao vivo" },
  { value: "unstarted", label: "Agendadas" },
  { value: "completed", label: "Finalizadas" },
];

const SKELETON_ROWS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

function getEventKey(event: ScheduleEvent): string {
  return (
    event.match?.id ?? `${event.type}-${event.league.slug}-${event.startTime}`
  );
}

function getStatusBadgeProps(state: ScheduleEventState): {
  variant: "live" | "secondary" | "success";
  label: string;
} {
  switch (state) {
    case "inProgress":
      return { variant: "live", label: "Ao vivo" };
    case "completed":
      return { variant: "success", label: "Finalizada" };
    case "unstarted":
    default:
      return { variant: "secondary", label: "Agendada" };
  }
}

function formatEventType(type: string): string {
  if (!type) {
    return "Evento";
  }
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function matchesSearchQuery(event: ScheduleEvent, normalizedQuery: string): boolean {
  if (!normalizedQuery) {
    return true;
  }

  if (
    event.league.name.toLowerCase().includes(normalizedQuery) ||
    event.league.slug.toLowerCase().includes(normalizedQuery)
  ) {
    return true;
  }

  const teams = event.match?.teams ?? [];
  return teams.some(
    (team) =>
      team.name.toLowerCase().includes(normalizedQuery) ||
      team.code.toLowerCase().includes(normalizedQuery),
  );
}

interface TeamLogoProps {
  team: ScheduleTeam;
}

function TeamLogo({ team }: TeamLogoProps) {
  const [failed, setFailed] = useState(false);

  if (!team.image || failed) {
    return (
      <span
        aria-hidden="true"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border/80 bg-muted text-[10px] font-semibold tracking-tight text-muted-foreground"
      >
        {team.code.slice(0, 3).toUpperCase()}
      </span>
    );
  }

  return (
    <img
      src={team.image}
      alt={team.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-7 w-7 shrink-0 object-contain"
    />
  );
}

interface TeamSlotProps {
  team?: ScheduleTeam;
  align: "left" | "right";
}

function TeamSlot({ team, align }: TeamSlotProps) {
  if (!team) {
    return (
      <div
        className={cn(
          "flex items-center gap-2.5 text-sm text-muted-foreground",
          align === "right" ? "justify-end text-right" : "justify-start text-left",
        )}
      >
        <span className="font-medium">TBD</span>
      </div>
    );
  }

  const isLoser = team.result?.outcome === "loss";

  const info = (
    <div
      className={cn(
        "min-w-0",
        align === "right" ? "text-right" : "text-left",
      )}
    >
      <div
        className={cn(
          "truncate text-sm font-semibold leading-tight tracking-tight",
          isLoser ? "text-muted-foreground" : "text-foreground",
        )}
      >
        {team.code}
      </div>
      <div className="hidden truncate text-xs text-muted-foreground sm:block">
        {team.name}
      </div>
    </div>
  );

  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2.5",
        align === "right" ? "justify-end" : "justify-start",
      )}
    >
      {align === "right" ? (
        <>
          {info}
          <TeamLogo key={`${team.code}-${team.image ?? ""}`} team={team} />
        </>
      ) : (
        <>
          <TeamLogo key={`${team.code}-${team.image ?? ""}`} team={team} />
          {info}
        </>
      )}
    </div>
  );
}

interface MatchupCellProps {
  event: ScheduleEvent;
}

function MatchupCell({ event }: MatchupCellProps) {
  if (!event.match) {
    return (
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="font-normal text-muted-foreground">
          {formatEventType(event.type)}
        </Badge>
        {event.blockName ? (
          <span className="truncate text-sm text-muted-foreground">
            {event.blockName}
          </span>
        ) : null}
      </div>
    );
  }

  const [teamA, teamB] = event.match.teams;
  const winsA = teamA?.result?.gameWins;
  const winsB = teamB?.result?.gameWins;
  const hasScore =
    typeof winsA === "number" &&
    typeof winsB === "number" &&
    (event.state !== "unstarted" ||
      winsA > 0 ||
      winsB > 0 ||
      teamA?.result?.outcome != null ||
      teamB?.result?.outcome != null);

  const strategyCount = event.match.strategy?.count;

  return (
    <div className="flex items-center gap-3">
      <div className="grid min-w-[220px] max-w-[420px] flex-1 grid-cols-[1fr_auto_1fr] items-center gap-3">
        <TeamSlot team={teamA} align="right" />

        <div className="flex min-w-[54px] flex-col items-center justify-center">
          {hasScore ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-muted/60 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-foreground">
              <span
                className={cn(
                  teamA?.result?.outcome === "loss" && "text-muted-foreground",
                )}
              >
                {winsA}
              </span>
              <span className="text-muted-foreground">-</span>
              <span
                className={cn(
                  teamB?.result?.outcome === "loss" && "text-muted-foreground",
                )}
              >
                {winsB}
              </span>
            </span>
          ) : (
            <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              vs
            </span>
          )}
        </div>

        <TeamSlot team={teamB} align="left" />
      </div>

      {typeof strategyCount === "number" && strategyCount > 0 ? (
        <Badge
          variant="outline"
          className="shrink-0 font-mono text-[11px] text-muted-foreground"
        >
          BO{strategyCount}
        </Badge>
      ) : null}
    </div>
  );
}

export function GamesListPage() {
  const [schedule, setSchedule] = useState<ScheduleResult>({
    events: [],
    pages: { older: null, newer: null },
  });
  const [pageToken, setPageToken] = useState<string | undefined>(undefined);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStatuses, setSelectedStatuses] = useState<ScheduleEventState[]>(
    [],
  );
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let isActive = true;

    setLoading(true);
    setError(null);

    getSchedule({
      pageToken,
      signal: controller.signal,
    })
      .then((result) => {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        setSchedule(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!isActive || controller.signal.aborted) {
          return;
        }
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : "Não foi possível carregar a programação de partidas.";
        setError(message);
        setLoading(false);
      });

    return () => {
      isActive = false;
      controller.abort();
    };
  }, [pageToken, refreshCounter]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const searchFilteredEvents = useMemo(
    () =>
      schedule.events.filter((event) =>
        matchesSearchQuery(event, normalizedQuery),
      ),
    [schedule.events, normalizedQuery],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<ScheduleEventState, number> = {
      inProgress: 0,
      unstarted: 0,
      completed: 0,
    };
    for (const event of searchFilteredEvents) {
      counts[event.state] += 1;
    }
    return counts;
  }, [searchFilteredEvents]);

  const filteredEvents = useMemo(() => {
    if (selectedStatuses.length === 0) {
      return searchFilteredEvents;
    }
    const activeSet = new Set(selectedStatuses);
    return searchFilteredEvents.filter((event) => activeSet.has(event.state));
  }, [searchFilteredEvents, selectedStatuses]);

  const hasActiveFilters =
    selectedStatuses.length > 0 || normalizedQuery.length > 0;

  function toggleStatus(status: ScheduleEventState) {
    setSelectedStatuses((prev) =>
      prev.includes(status)
        ? prev.filter((item) => item !== status)
        : [...prev, status],
    );
  }

  function resetStatuses() {
    setSelectedStatuses([]);
  }

  function clearAllFilters() {
    setSelectedStatuses([]);
    setSearchQuery("");
  }

  function handleRefresh() {
    setRefreshCounter((count) => count + 1);
  }

  function handleNavigatePage(token: string | null) {
    if (!token) {
      return;
    }
    setPageToken(token);
  }

  const showTableCard = loading || !error || schedule.events.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Programação de Partidas
          </h1>
          <p className="text-sm text-muted-foreground">
            Acompanhe confrontos ao vivo, próximas séries agendadas e resultados
            recentes do circuito oficial.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pageToken ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setPageToken(undefined)}
              disabled={loading}
            >
              Voltar ao início
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={loading}
          >
            <RefreshCw
              className={cn("h-4 w-4", loading && "animate-spin")}
              aria-hidden="true"
            />
            Atualizar
          </Button>
        </div>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Erro ao carregar programação</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{error}</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefresh}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {showTableCard ? (
        <Card>
          <CardHeader className="space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Agenda Oficial</CardTitle>
                <CardDescription>
                  {loading
                    ? "Carregando eventos da programação..."
                    : `${filteredEvents.length} de ${schedule.events.length} eventos exibidos`}
                </CardDescription>
              </div>
            </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Filtrar partidas por status"
            >
              <Button
                type="button"
                size="sm"
                variant={selectedStatuses.length === 0 ? "default" : "outline"}
                aria-pressed={selectedStatuses.length === 0}
                onClick={resetStatuses}
              >
                <span>Todas</span>
                <span className="ml-1 rounded-sm bg-background/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                  {searchFilteredEvents.length}
                </span>
              </Button>

              {STATUS_OPTIONS.map(({ value, label }) => {
                const isSelected = selectedStatuses.includes(value);
                const count = statusCounts[value];

                return (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={isSelected ? "default" : "outline"}
                    aria-pressed={isSelected}
                    onClick={() => toggleStatus(value)}
                  >
                    {value === "inProgress" && count > 0 ? (
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-red-500"
                      />
                    ) : null}
                    <span>{label}</span>
                    <span className="ml-1 rounded-sm bg-background/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                      {count}
                    </span>
                  </Button>
                );
              })}
            </div>

            <div className="relative w-full lg:max-w-xs">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Buscar por liga ou time..."
                aria-label="Buscar por liga ou time"
                className="pl-9 pr-9"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="rounded-lg border border-border/70">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[210px]">Liga</TableHead>
                  <TableHead>Confronto</TableHead>
                  <TableHead className="w-[180px]">Horário</TableHead>
                  <TableHead className="w-[130px]">Status</TableHead>
                  <TableHead className="w-[130px] text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {loading ? (
                  SKELETON_ROWS.map((rowIndex) => (
                    <TableRow key={rowIndex}>
                      <TableCell>
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Skeleton className="h-6 w-24" />
                          <Skeleton className="h-5 w-12" />
                          <Skeleton className="h-6 w-24" />
                        </div>
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-4 w-32" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-20 rounded-full" />
                      </TableCell>
                      <TableCell className="text-right">
                        <Skeleton className="ml-auto h-8 w-24" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : filteredEvents.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-40 text-center">
                      <div className="mx-auto flex max-w-sm flex-col items-center justify-center gap-2 py-4">
                        <Trophy
                          className="h-7 w-7 text-muted-foreground/60"
                          aria-hidden="true"
                        />
                        <p className="text-sm font-medium text-foreground">
                          {hasActiveFilters
                            ? "Nenhuma partida encontrada para os filtros atuais"
                            : "Nenhum evento disponível nesta página"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {hasActiveFilters
                            ? "Tente ajustar o termo de busca ou redefinir os filtros de status."
                            : "Navegue para páginas anteriores ou mais recentes para ver outros confrontos."}
                        </p>
                        {hasActiveFilters ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={clearAllFilters}
                            className="mt-1"
                          >
                            Limpar filtros
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredEvents.map((event) => {
                    const statusBadge = getStatusBadgeProps(event.state);

                    return (
                      <TableRow
                        key={getEventKey(event)}
                        className={cn(
                          event.state === "inProgress" && "bg-primary/[0.04]",
                        )}
                      >
                        <TableCell>
                          <div className="flex items-center gap-2.5">
                            {event.league.image ? (
                              <img
                                src={event.league.image}
                                alt={event.league.name}
                                loading="lazy"
                                className="h-5 w-5 shrink-0 object-contain"
                              />
                            ) : null}
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-foreground">
                                {event.league.name}
                              </div>
                              {event.blockName ? (
                                <div className="truncate text-xs text-muted-foreground">
                                  {event.blockName}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </TableCell>

                        <TableCell>
                          <MatchupCell event={event} />
                        </TableCell>

                        <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                          {formatMatchDateTime(event.startTime)}
                        </TableCell>

                        <TableCell>
                          <Badge variant={statusBadge.variant}>
                            {statusBadge.label}
                          </Badge>
                        </TableCell>

                        <TableCell className="text-right">
                          {event.match ? (
                            <Button
                              asChild
                              size="sm"
                              variant={
                                event.state === "inProgress"
                                  ? "default"
                                  : "outline"
                              }
                            >
                              <Link to={`/match/${event.match.id}`}>
                                Ver partida
                              </Link>
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {!loading && (schedule.pages.older || schedule.pages.newer) ? (
            <div className="flex items-center justify-between pt-1">
              <div>
                {schedule.pages.older ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleNavigatePage(schedule.pages.older)}
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Anteriores
                  </Button>
                ) : null}
              </div>

              <div>
                {schedule.pages.newer ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleNavigatePage(schedule.pages.newer)}
                  >
                    Mais recentes
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
      ) : null}
    </div>
  );
}

export default GamesListPage;
