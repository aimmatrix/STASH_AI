// The health route's answer (task 6.2): `GET /api/health`. Public, so it holds nothing about anyone: yes/no flags, a version, an uptime and
// ages. No user, no count that could identify one, no key, no value of a setting. Cheap: it never asks a provider anything (a provider is
// "configured" when its settings are present, not when it answers), and the store check is one trivial SQLite query.
//
// `ok` is false (and the route answers 503) when the store cannot be read, or when the real-time ticker is on and has not finished a tick for
// STALE_TICKS intervals (or never has, that long after start-up): the scheduler is the part that fails silently, so this is how it is noticed.

import { createHash, timingSafeEqual } from 'node:crypto';
/** How many tick intervals without a finished tick make the service "degraded". */
export const STALE_TICKS = 5;

export interface TickerStatus {
  /** Wall-clock milliseconds when the last tick finished, or null when none has yet. */
  lastRunAt(): number | null;
  intervalMs: number;
}

export interface HealthInput {
  /** Wall-clock milliseconds now, and when the server was built. */
  now: number;
  startedAt: number;
  version: string;
  storeOk: boolean;
  /** Which clock the server runs on: wall time ('real') or the simulator's ('virtual'). A live server should be 'real'. */
  clock: 'real' | 'virtual';
  /** null: the real-time ticker is not running (the virtual clock: nothing ticks by itself). */
  ticker: TickerStatus | null;
  whatsapp: boolean;
  imessage: boolean;
  llm: boolean;
  stripe: boolean;
  truelayer: boolean;
  mono: boolean;
}

export interface Health {
  ok: boolean;
  status: 'ok' | 'degraded';
  version: string;
  uptimeSeconds: number;
  store: { ok: boolean };
  clock: 'real' | 'virtual';
  ticker: { on: boolean; lastRunAgeSeconds?: number | null };
  whatsapp: { configured: boolean };
  imessage: { configured: boolean };
  llm: boolean;
  stripe: { configured: boolean };
  bank: { truelayer: { configured: boolean }; mono: { configured: boolean } };
}

export function buildHealth(i: HealthInput): Health {
  const last = i.ticker?.lastRunAt() ?? null;
  const staleMs = (i.ticker?.intervalMs ?? 0) * STALE_TICKS;
  const tickerOk = !i.ticker || (last === null ? i.now - i.startedAt <= staleMs : i.now - last <= staleMs);
  const ok = i.storeOk && tickerOk;
  return {
    ok,
    status: ok ? 'ok' : 'degraded',
    version: i.version,
    uptimeSeconds: Math.max(0, Math.floor((i.now - i.startedAt) / 1000)),
    store: { ok: i.storeOk },
    clock: i.clock,
    ticker: i.ticker ? { on: true, lastRunAgeSeconds: last === null ? null : Math.max(0, Math.floor((i.now - last) / 1000)) } : { on: false },
    whatsapp: { configured: i.whatsapp },
    imessage: { configured: i.imessage },
    llm: i.llm,
    stripe: { configured: i.stripe },
    bank: { truelayer: { configured: i.truelayer }, mono: { configured: i.mono } },
  };
}

/**
 * The version to show: the git commit the host built from (GIT_SHA, SOURCE_VERSION or COMMIT_SHA: the first twelve characters of a
 * hex hash) when one is set, otherwise the package version. Anything else in those variables is ignored, never echoed.
 */
export function versionFrom(env: Record<string, string | undefined>, packageVersion: string): string {
  for (const key of ['GIT_SHA', 'SOURCE_VERSION', 'COMMIT_SHA']) {
    const v = env[key]?.trim();
    if (v && /^[0-9a-f]{7,40}$/i.test(v)) return v.slice(0, 12).toLowerCase();
  }
  return /^[0-9A-Za-z.+-]{1,30}$/.test(packageVersion) ? packageVersion : 'unknown';
}

/** Hardening D2 (SRV-9): the header that carries HEALTH_SECRET for the detailed health view. */
export const HEALTH_SECRET_HEADER = 'x-health-secret';
/** A HEALTH_SECRET shorter than this is treated as unset (the detail is never served). */
export const HEALTH_SECRET_MIN_LENGTH = 16;

/**
 * Hardening D2 (SRV-9): may this request see the detailed health view? Only when HEALTH_SECRET is set (16+ characters) and the request's
 * X-Health-Secret header equals it (constant time). Unset or short: never. The public view is ok, status and version only.
 */
export function healthDetailAllowed(env: Record<string, string | undefined>, header: unknown): boolean {
  const secret = env.HEALTH_SECRET?.trim() ?? '';
  if (secret.length < HEALTH_SECRET_MIN_LENGTH || typeof header !== 'string' || header.length === 0) return false;
  const want = createHash('sha256').update(secret).digest();
  const got = createHash('sha256').update(header).digest();
  return timingSafeEqual(want, got);
}
