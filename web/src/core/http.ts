/** fetch with polite throttling, retries with backoff, and Retry-After support for 429/503. */

export class HttpError extends Error {
  constructor(readonly status: number, readonly body = "") {
    super(status === 0 ? "Network unavailable" : `HTTP ${status}`);
  }
  get retryable() { return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500; }
}

/** Spaces requests evenly: at most `perSecond` requests start per second. */
export class Throttle {
  private next = 0;
  constructor(private perSecond: number) {}
  /** Returns how long (ms) the caller must wait before sending. */
  reserve(now = Date.now()): number {
    const interval = 1000 / this.perSecond;
    const start = Math.max(now, this.next);
    this.next = start + interval;
    return start - now;
  }
}

export interface RetryPolicy { maxAttempts: number; baseDelayMs: number; maxDelayMs: number }
export const DEFAULT_RETRY: RetryPolicy = { maxAttempts: 3, baseDelayMs: 500, maxDelayMs: 8000 };

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
export type Sleeper = (ms: number) => Promise<void>;
const realSleep: Sleeper = (ms) => new Promise((r) => setTimeout(r, ms));

export class HttpClient {
  constructor(
    private fetcher: Fetcher = (u, i) => fetch(u, i),
    private opts: { throttle?: Throttle; retry?: RetryPolicy; sleep?: Sleeper; timeoutMs?: number } = {},
  ) {}

  async request(url: string, init: RequestInit = {}): Promise<Response> {
    const retry = this.opts.retry ?? DEFAULT_RETRY;
    const sleep = this.opts.sleep ?? realSleep;
    let lastError: unknown;
    for (let attempt = 1; attempt <= retry.maxAttempts; attempt++) {
      const wait = this.opts.throttle?.reserve() ?? 0;
      if (wait > 0) await sleep(wait);
      let response: Response;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.opts.timeoutMs ?? 20000);
        try {
          response = await this.fetcher(url, { ...init, signal: init.signal ?? controller.signal });
        } finally {
          clearTimeout(timer);
        }
      } catch (e) {
        if (init.signal?.aborted) throw e;
        lastError = new HttpError(0);
        if (attempt < retry.maxAttempts) await sleep(Math.min(retry.maxDelayMs, retry.baseDelayMs * 2 ** (attempt - 1)));
        continue;
      }
      if (response.ok) return response;
      const error = new HttpError(response.status, await response.text().catch(() => ""));
      if (!error.retryable || attempt === retry.maxAttempts) throw error;
      lastError = error;
      const retryAfter = Number(response.headers.get("Retry-After"));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retry.maxDelayMs * 4, retryAfter * 1000)
        : Math.min(retry.maxDelayMs, retry.baseDelayMs * 2 ** (attempt - 1));
      await sleep(delay);
    }
    throw lastError ?? new HttpError(0);
  }

  async json<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
    return (await this.request(url, init)).json() as Promise<T>;
  }
}
