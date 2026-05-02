import { loadPreferences } from "./config.js";

export interface FetchOpts {
  headers?: Record<string, string>;
  retries?: number;
  backoffMs?: number;
  timeoutMs?: number;
}

export class HttpError extends Error {
  constructor(public readonly status: number, public readonly url: string, public readonly body: string) {
    super(`HTTP ${status} for ${url}`);
  }
}

function userAgent(): string {
  try {
    const p = loadPreferences();
    return `Mozilla/5.0 (Biotech Corp Dev; ${p.user.email})`;
  } catch {
    return `Mozilla/5.0 (Biotech Corp Dev; you@example.com)`;
  }
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOpts = {}): Promise<T> {
  const { retries = 2, backoffMs = 1500, timeoutMs = 30_000, headers = {} } = opts;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": userAgent(),
          "Accept": "application/json",
          ...headers,
        },
      });
      clearTimeout(timer);
      const text = await res.text();
      if (!res.ok) {
        if (res.status === 429 || res.status >= 500) {
          lastErr = new HttpError(res.status, url, text);
          await sleep(backoffMs * Math.pow(2, attempt));
          continue;
        }
        throw new HttpError(res.status, url, text);
      }
      return text ? (JSON.parse(text) as T) : (null as T);
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (attempt === retries) break;
      await sleep(backoffMs * Math.pow(2, attempt));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function fetchText(url: string, opts: FetchOpts = {}): Promise<string> {
  const { retries = 2, backoffMs = 1500, timeoutMs = 30_000, headers = {} } = opts;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: { "User-Agent": userAgent(), ...headers },
      });
      clearTimeout(timer);
      const text = await res.text();
      if (!res.ok) {
        if (res.status === 429 || res.status >= 500) {
          await sleep(backoffMs * Math.pow(2, attempt));
          continue;
        }
        throw new HttpError(res.status, url, text);
      }
      return text;
    } catch (e) {
      clearTimeout(timer);
      if (attempt === retries) throw e;
      await sleep(backoffMs * Math.pow(2, attempt));
    }
  }
  throw new Error("unreachable");
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
