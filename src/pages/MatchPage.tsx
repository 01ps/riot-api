import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Radio,
  RefreshCw,
  Shield,
  Trophy,
} from "lucide-react";
import { PlayerRow } from "@/components/match/PlayerRow";
import { TeamSummaryBar } from "@/components/match/TeamSummaryBar";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import {
  DEFAULT_DDRAGON_VERSION,
  getLatestDDragonVersion,
} from "@/services/ddragon";
import {
  getEventDetails,
  getLiveGameSnapshot,
  selectDefaultGameId,
} from "@/services/lolesports";
import type {
  EventDetails,
  EventGame,
  EventTeam,
  LiveGameSnapshot,
} from "@/types/lolesports";

const POLL_INTERVAL_MS = 10_000;

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function formatSeriesStrategy(
  strategy?: EventDetails["match"]["strategy"],
): string | null {
  if (!strategy || !strategy.count) {
    return null;
  }
  if (strategy.type === "bestOf") {
    return `MD${strategy.count}`;
  }
  return `${strategy.type} ${strategy.count}`;
}

function formatSyncTime(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function resolveSideTeams(
  eventDetails: EventDetails,
  selectedGame: EventGame | undefined,
): { blueInfo?: EventTeam; redInfo?: EventTeam } {
  const teams = eventDetails.match.teams;
  const fallbackBlue = teams[0];
  const fallbackRed = teams[1];

  if (!selectedGame?.teams || selectedGame.teams.length === 0) {
    return { blueInfo: fallbackBlue, redInfo: fallbackRed };
  }

  const blueEntry = selectedGame.teams.find((team) => team.side === "blue");
  const redEntry = selectedGame.teams.find((team) => team.side === "red");

  const blueInfo =
    (blueEntry ? teams.find((team) => team.id === blueEntry.id) : undefined) ??
    fallbackBlue;
  const redInfo =
    (redEntry ? teams.find((team) => team.id === redEntry.id) : undefined) ??
    fallbackRed;

  return { blueInfo, redInfo };
}

function getGameStateDot(state: EventGame["state"]): string | null {
  switch (state) {
    case "inProgress":
      return "bg-emerald-400 animate-pulse";
    case "completed":
      return "bg-muted-foreground/70";
    case "unstarted":
      return "bg-amber-400/70";
    case "unneeded":
      return null;
  }
}

function LiveScoreboardSkeleton() {
  return (
    <div className="space-y-6" aria-label="Carregando estatísticas ao vivo">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="grid grid-cols-1 items-center gap-4 md:grid-cols-[1fr_auto_1fr]">
            <div className="flex items-center gap-3">
              <Skeleton className="h-12 w-12 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-10 w-36" />
              <Skeleton className="h-5 w-28 rounded-full" />
            </div>
            <div className="flex items-center justify-end gap-3">
              <div className="flex flex-col items-end space-y-2">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-3.5 w-32" />
              </div>
              <Skeleton className="h-12 w-12 rounded-xl" />
            </div>
          </div>
          <Skeleton className="h-2 w-full rounded-full" />
          <div className="flex flex-wrap justify-between gap-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-7 w-64" />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {[0, 1].map((col) => (
          <Card key={col}>
            <CardHeader className="pb-3">
              <Skeleton className="h-5 w-36" />
              <Skeleton className="h-3.5 w-24" />
            </CardHeader>
            <CardContent className="space-y-3">
              {[0, 1, 2, 3, 4].map((row) => (
                <Skeleton key={row} className="h-20 w-full rounded-lg" />
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

function MatchHeaderSkeleton() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-5 w-28 rounded-full" />
      </div>
      <div className="space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-48" />
      </div>
      <Skeleton className="h-10 w-80 rounded-lg" />
    </div>
  );
}

export function MatchPage() {
  const { matchId } = useParams<{ matchId: string }>();

  const [eventDetails, setEventDetails] = useState<EventDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState<boolean>(true);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsRetryCount, setDetailsRetryCount] = useState<number>(0);

  const [ddragonVersion, setDdragonVersion] = useState<string>(
    DEFAULT_DDRAGON_VERSION,
  );
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<LiveGameSnapshot | null>(null);
  const [snapshotLoading, setSnapshotLoading] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [snapshotError, setSnapshotError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const lastLoadedGameIdRef = useRef<string | null>(null);

  // Fetch event details and latest Data Dragon version once per matchId
  useEffect(() => {
    if (!matchId) {
      setEventDetails(null);
      setDetailsLoading(false);
      setDetailsError("Identificador da partida não informado.");
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    setDetailsLoading(true);
    setDetailsError(null);
    setEventDetails(null);
    setSelectedGameId(null);
    setSnapshot(null);
    setSnapshotError(null);
    setLastSyncedAt(null);
    lastLoadedGameIdRef.current = null;

    const loadMatchMetadata = async () => {
      try {
        const [details, latestVersion] = await Promise.all([
          getEventDetails(matchId, { signal: controller.signal }),
          getLatestDDragonVersion(controller.signal).catch(
            () => DEFAULT_DDRAGON_VERSION,
          ),
        ]);

        if (cancelled || controller.signal.aborted) {
          return;
        }

        setEventDetails(details);
        setDdragonVersion(latestVersion || DEFAULT_DDRAGON_VERSION);
        setSelectedGameId(selectDefaultGameId(details.match.games));
      } catch (error) {
        if (cancelled || controller.signal.aborted || isAbortError(error)) {
          return;
        }
        setDetailsError(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar os detalhes desta partida.",
        );
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setDetailsLoading(false);
        }
      }
    };

    void loadMatchMetadata();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [matchId, detailsRetryCount]);

  // Poll live game snapshot every 10s while game is not finished
  useEffect(() => {
    if (!selectedGameId) {
      setSnapshot(null);
      setSnapshotLoading(false);
      setIsRefreshing(false);
      setSnapshotError(null);
      return;
    }

    let cancelled = false;
    let activeController: AbortController | null = null;
    let intervalId: number | null = null;

    const isGameSwitch = lastLoadedGameIdRef.current !== selectedGameId;
    if (isGameSwitch) {
      setSnapshot(null);
      setSnapshotError(null);
      setLastSyncedAt(null);
      setSnapshotLoading(true);
    }

    const stopPolling = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const loadSnapshot = async (initialForGame: boolean) => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      if (initialForGame) {
        setSnapshotLoading(true);
      } else {
        setIsRefreshing(true);
      }

      try {
        const data = await getLiveGameSnapshot(selectedGameId, {
          signal: controller.signal,
        });

        if (cancelled || controller.signal.aborted) {
          return;
        }

        lastLoadedGameIdRef.current = selectedGameId;
        setSnapshot(data);
        setSnapshotError(null);
        setLastSyncedAt(new Date());

        if (data?.gameState === "finished") {
          stopPolling();
        }
      } catch (error) {
        if (cancelled || controller.signal.aborted || isAbortError(error)) {
          return;
        }
        setSnapshotError(
          error instanceof Error
            ? error.message
            : "Falha ao sincronizar as estatísticas ao vivo.",
        );
      } finally {
        if (!cancelled && !controller.signal.aborted) {
          setSnapshotLoading(false);
          setIsRefreshing(false);
        }
      }
    };

    void loadSnapshot(isGameSwitch);

    intervalId = window.setInterval(() => {
      void loadSnapshot(false);
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      stopPolling();
      activeController?.abort();
    };
  }, [selectedGameId, refreshTick]);

  const handleManualRefresh = useCallback(() => {
    if (!selectedGameId) return;
    setRefreshTick((prev) => prev + 1);
  }, [selectedGameId]);

  const handleRetryDetails = useCallback(() => {
    setDetailsRetryCount((prev) => prev + 1);
  }, []);

  const games = useMemo(
    () => eventDetails?.match.games ?? [],
    [eventDetails],
  );

  const selectedGame = useMemo(
    () => games.find((game) => game.id === selectedGameId),
    [games, selectedGameId],
  );

  const { blueInfo, redInfo } = useMemo(() => {
    if (!eventDetails) {
      return { blueInfo: undefined, redInfo: undefined };
    }
    return resolveSideTeams(eventDetails, selectedGame);
  }, [eventDetails, selectedGame]);

  const teamA = eventDetails?.match.teams[0];
  const teamB = eventDetails?.match.teams[1];
  const matchupTitle =
    teamA && teamB ? `${teamA.name} vs ${teamB.name}` : "Detalhes da Partida";
  const seriesFormat = formatSeriesStrategy(eventDetails?.match.strategy);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Bar: Navigation + Sync Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link to="/">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar
          </Link>
        </Button>

        {selectedGameId && (
          <div className="flex flex-wrap items-center gap-3">
            {lastSyncedAt && (
              <span className="inline-flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Atualizado às {formatSyncTime(lastSyncedAt)}
              </span>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleManualRefresh}
              disabled={snapshotLoading || isRefreshing}
            >
              <RefreshCw
                className={cn(
                  "h-3.5 w-3.5",
                  (snapshotLoading || isRefreshing) && "animate-spin",
                )}
                aria-hidden="true"
              />
              Atualizar
            </Button>
          </div>
        )}
      </div>

      {/* Header Loading State */}
      {detailsLoading && (
        <>
          <MatchHeaderSkeleton />
          <LiveScoreboardSkeleton />
        </>
      )}

      {/* Event Details Error State */}
      {!detailsLoading && detailsError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Erro ao carregar partida</AlertTitle>
          <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <span>{detailsError}</span>
            {matchId && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRetryDetails}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Tentar novamente
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      {/* Loaded Event Header + Game Selector */}
      {!detailsLoading && eventDetails && (
        <>
          <header className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1.5">
                {eventDetails.league.image ? (
                  <img
                    src={eventDetails.league.image}
                    alt={eventDetails.league.name}
                    className="h-3.5 w-3.5 object-contain"
                  />
                ) : (
                  <Trophy className="h-3 w-3" aria-hidden="true" />
                )}
                {eventDetails.league.name}
              </Badge>

              {seriesFormat && (
                <Badge variant="outline" className="font-semibold">
                  {seriesFormat}
                </Badge>
              )}

              {snapshot?.gameState === "in_game" && (
                <Badge variant="live" className="gap-1.5">
                  <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
                  Sincronização automática (10s)
                </Badge>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {matchupTitle}
              </h1>
              {teamA &&
                teamB &&
                teamA.result?.gameWins !== undefined &&
                teamB.result?.gameWins !== undefined && (
                  <p className="text-sm tabular-nums text-muted-foreground">
                    Placar da série: {teamA.code} {teamA.result.gameWins} ×{" "}
                    {teamB.result.gameWins} {teamB.code}
                  </p>
                )}
            </div>

            {/* Game Selector Tabs */}
            {games.length > 0 && (
              <Tabs
                value={selectedGameId ?? ""}
                onValueChange={(value) => setSelectedGameId(value)}
              >
                <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 sm:w-fit">
                  {games.map((game) => {
                    const isUnneeded = game.state === "unneeded";
                    const dotClass = getGameStateDot(game.state);
                    return (
                      <TabsTrigger
                        key={game.id}
                        value={game.id}
                        disabled={isUnneeded}
                        className="gap-2"
                      >
                        {dotClass && (
                          <span
                            className={cn("h-1.5 w-1.5 rounded-full", dotClass)}
                            aria-hidden="true"
                          />
                        )}
                        <span>Jogo {game.number}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
              </Tabs>
            )}
          </header>

          {/* Snapshot Error Alert */}
          {snapshotError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <AlertTitle>Erro ao buscar dados ao vivo</AlertTitle>
              <AlertDescription className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{snapshotError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleManualRefresh}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Tentar novamente
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {/* Live Game Loading Skeleton */}
          {snapshotLoading && !snapshot && <LiveScoreboardSkeleton />}

          {/* Empty State when Snapshot is Unavailable */}
          {!snapshotLoading && !snapshot && !snapshotError && (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-muted/60 text-muted-foreground">
                  <Shield className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="max-w-md space-y-1">
                  <h2 className="text-base font-semibold text-foreground">
                    {selectedGame?.state === "unstarted"
                      ? "Jogo ainda não iniciado"
                      : selectedGame?.state === "completed"
                        ? "Dados ao vivo indisponíveis"
                        : "Estatísticas ao vivo indisponíveis"}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {selectedGame?.state === "unstarted"
                      ? "Este jogo ainda não começou. As estatísticas ao vivo serão carregadas assim que o feed da Riot ficar ativo."
                      : selectedGame?.state === "completed"
                        ? "O feed de estatísticas em tempo real expira após o encerramento da partida na API do LoL Esports."
                        : "Não há dados ao vivo disponíveis para este jogo no momento. Tente selecionar outro jogo da série ou atualizar manualmente."}
                  </p>
                </div>
                {selectedGameId && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleManualRefresh}
                    className="mt-1"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Verificar novamente
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* Live Match Scoreboard + Balanced Blue / Red Columns */}
          {snapshot && (
            <section className="space-y-6" aria-label="Placar ao vivo">
              <TeamSummaryBar
                blueTeam={snapshot.blueTeam}
                redTeam={snapshot.redTeam}
                blueInfo={blueInfo}
                redInfo={redInfo}
                gameState={snapshot.gameState}
                patchVersion={snapshot.patchVersion}
              />

              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
                {/* Blue Side Players */}
                <Card className="border-sky-500/25 bg-card/90">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <span
                          className="h-2.5 w-2.5 rounded-full bg-sky-400"
                          aria-hidden="true"
                        />
                        {blueInfo?.name || "Blue Team"}
                      </CardTitle>
                      <CardDescription>
                        Lado Azul · {blueInfo?.code || "BLUE"}
                      </CardDescription>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-sky-500/40 bg-sky-500/10 tabular-nums text-sky-300"
                    >
                      {snapshot.blueTeam.totalKills} abates
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {snapshot.blueTeam.players.map((player) => (
                      <PlayerRow
                        key={player.participantId}
                        player={player}
                        side="blue"
                        ddragonVersion={ddragonVersion}
                      />
                    ))}
                  </CardContent>
                </Card>

                {/* Red Side Players */}
                <Card className="border-rose-500/25 bg-card/90">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <span
                          className="h-2.5 w-2.5 rounded-full bg-rose-400"
                          aria-hidden="true"
                        />
                        {redInfo?.name || "Red Team"}
                      </CardTitle>
                      <CardDescription>
                        Lado Vermelho · {redInfo?.code || "RED"}
                      </CardDescription>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-rose-500/40 bg-rose-500/10 tabular-nums text-rose-300"
                    >
                      {snapshot.redTeam.totalKills} abates
                    </Badge>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {snapshot.redTeam.players.map((player) => (
                      <PlayerRow
                        key={player.participantId}
                        player={player}
                        side="red"
                        ddragonVersion={ddragonVersion}
                      />
                    ))}
                  </CardContent>
                </Card>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default MatchPage;
