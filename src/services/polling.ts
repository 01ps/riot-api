type Poll = (signal: AbortSignal, manual: boolean) => Promise<number | null>;

export function startPolling(poll: Poll, onError: (error: unknown) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active: AbortController | undefined;
  let failures = 0;
  let stopped = false;
  let finished = false;

  function available() {
    return !document.hidden && navigator.onLine;
  }

  function cancel() {
    clearTimeout(timer);
    active?.abort();
    active = undefined;
  }

  async function run(manual = false) {
    if (stopped || active || !available() || (finished && !manual)) return;
    clearTimeout(timer);
    if (manual) finished = false;
    const controller = new AbortController();
    active = controller;
    const started = Date.now();
    try {
      const interval = await poll(controller.signal, manual);
      if (controller.signal.aborted) return;
      failures = 0;
      finished = interval === null;
      if (interval !== null) {
        // Count from the start of the last request, without overlapping it.
        const delay = Math.max(1000, interval - (Date.now() - started));
        timer = setTimeout(run, delay);
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      onError(error);
      const delay = Math.min(60_000, 20_000 * 2 ** failures++);
      if (!finished) timer = setTimeout(run, delay);
    } finally {
      if (active === controller) active = undefined;
    }
  }

  function resume() {
    if (!available()) cancel();
    else void run();
  }

  document.addEventListener("visibilitychange", resume);
  window.addEventListener("online", resume);
  window.addEventListener("offline", resume);
  void run();
  return {
    refresh: () => run(true),
    stop() {
      stopped = true;
      cancel();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    },
  };
}
