export const DAY = 86_400_000;

interface Pending<T> {
  promise: Promise<T>;
  controller: AbortController;
  readers: number;
}

// A caller can leave without cancelling a request still needed by another reader.
export function createCache<T>(limit = 64) {
  const values = new Map<string, { data: T; expires: number }>();
  const pending = new Map<string, Pending<T>>();

  function read(key: string) {
    const entry = values.get(key);
    if (entry && entry.expires > Date.now()) return entry.data;
    values.delete(key);
    return undefined;
  }

  function write(key: string, data: T, ttl: number) {
    values.delete(key);
    if (ttl <= 0) return;
    if (values.size >= limit) values.delete(values.keys().next().value!);
    values.set(key, { data, expires: Date.now() + ttl });
  }

  async function get(
    key: string,
    load: (signal: AbortSignal) => Promise<T>,
    ttl: number | ((data: T) => number),
    options: { signal?: AbortSignal; force?: boolean } = {},
  ): Promise<T> {
    const { signal, force } = options;
    signal?.throwIfAborted();
    const cached = read(key);
    if (!force && cached !== undefined) return cached;

    let request = pending.get(key);
    if (!request) {
      const controller = new AbortController();
      const promise = load(controller.signal)
        .then((data) => {
          controller.signal.throwIfAborted();
          write(key, data, typeof ttl === "number" ? ttl : ttl(data));
          return data;
        })
        .finally(() => {
          if (pending.get(key)?.controller === controller) pending.delete(key);
        });
      request = { controller, promise, readers: 0 };
      pending.set(key, request);
    }

    request.readers++;
    const shared = request;
    return new Promise<T>((resolve, reject) => {
      const cancel = () => reject(signal?.reason);
      signal?.addEventListener("abort", cancel, { once: true });
      shared.promise
        .then(resolve, reject)
        .finally(() => signal?.removeEventListener("abort", cancel));
    }).finally(() => {
      if (--shared.readers === 0 && pending.get(key) === shared) {
        pending.delete(key);
        shared.controller.abort();
      }
    });
  }

  return { read, write, get };
}
