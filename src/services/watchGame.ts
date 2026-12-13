import type {
  EventDetails,
  EventGameState,
  LiveGameSnapshot,
} from "@/types/lolesports";
import { createLiveReader, getEventDetails } from "./lolesports";
import { startPolling } from "./polling";

interface GameHandlers {
  onEvent: (event: EventDetails) => void;
  onSnapshot: (data: LiveGameSnapshot) => void;
  onLoading: (initial: boolean, busy: boolean) => void;
  onError: (message: string | null) => void;
}

export function watchGame(
  matchId: string,
  gameId: string,
  state: EventGameState,
  handlers: GameHandlers,
) {
  const read = createLiveReader(gameId);
  const completed = state === "completed";
  let initial = true;
  let displayed: LiveGameSnapshot | null = null;

  function display(data: LiveGameSnapshot) {
    if (data === displayed) return;
    displayed = data;
    handlers.onSnapshot(data);
  }

  let nextStatusCheck = Date.now() + 60_000;

  async function checkStatus(signal: AbortSignal, force: boolean) {
    const event = await getEventDetails(matchId, { signal, force });
    signal.throwIfAborted();
    handlers.onEvent(event);
    nextStatusCheck = Date.now() + 60_000;
  }

  function report(error: unknown) {
    handlers.onError(
      error instanceof Error ? error.message : "Falha ao sincronizar o placar.",
    );
  }

  return startPolling(async (signal, manual) => {
    handlers.onLoading(initial, true);
    try {
      if (state === "unstarted") {
        // The page already loaded the metadata when picking the game.
        if (!initial || manual) await checkStatus(signal, manual);
        handlers.onError(null);
        return 60_000;
      }

      const data = await read(signal, completed, manual, display);
      signal.throwIfAborted();
      if (data) {
        display(data);
      } else if (!completed && Date.now() >= nextStatusCheck) {
        // Some feeds expire without publishing a finished frame.
        await checkStatus(signal, manual);
      }
      handlers.onError(null);
      if (completed || data?.gameState === "finished") return null;
      return data?.gameState === "in_game" ? 10_000 : 30_000;
    } catch (error) {
      if (!completed) throw error;
      if (!signal.aborted) report(error);
      return null;
    } finally {
      if (!signal.aborted) {
        handlers.onLoading(initial, false);
        initial = false;
      }
    }
  }, report);
}
