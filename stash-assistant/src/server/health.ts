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
  /** Production readiness: why the service is degraded (fixed sentences), when the live server registered its ops checks. */
  problems?: string[];
  /** Production readiness: backups, off-box copy, disk, sends, Plaid, the model, WhatsApp templates (numbers, booleans and names only). */
  ops?: Record<string, unknown>;
}

// ---- production readiness (23 Nov 2026, reviews R6-7 and R6-4): the checks that only a log line used to show --------------------------
//
// The service is also "degraded" (and the route answers 503) when, after OPS_GRACE_MS of uptime:
//   - no verified backup has been made on the volume for BACKUP_STALE_MS (the real-clock server only; a new service counts from its first start),
//   - off-box backup is set up and no verified copy has gone off the volume for BACKUP_STALE_MS,
//   - the free space on the data volume is under FREE_DISK_MIN_FRACTION of it, or under twice the database,
//   - SEND_FAILURES_HOUR_LIMIT or more sends failed in the last hour, and they were at least a fifth of all sends.
// The grace keeps a fresh deploy healthy while Railway checks it (Railway waits 5 minutes and checks health only while deploying), so a
// problem like a full disk never stops the deploy that fixes it. The reasons are fixed sentences, shown only on the detailed view (HEALTH_SECRET).

export const OPS_GRACE_MS = 10 * 60_000;
export const BACKUP_STALE_MS = 36 * 60 * 60_000;
export const FREE_DISK_MIN_FRACTION = 0.15;
export const SEND_FAILURES_HOUR_LIMIT = 10;

/** What the ops checks are worked out from (server/opsHealth.ts gathers it). Numbers and booleans only. */
export interface OpsFacts {
  /** Daily backups run (the real clock): their age is checked. */
  backupsOn: boolean;
  /** Milliseconds since the last verified backup on the volume, or since backups were first tracked when there has been none. */
  backupAgeMs: number | null;
  offsiteOn: boolean;
  offsiteAgeMs: number | null;
  /** The data volume: free and total bytes, or null when it cannot be read. */
  disk: { freeBytes: number; totalBytes: number } | null;
  databaseBytes: number;
  /** Every send tried in the last hour (the failed ones included, as transport/index.ts counts them), and the failed ones. */
  sendsLastHour: number;
  sendFailuresLastHour: number;
}

export interface OpsReport {
  problems: string[];
  /** Shown on the detailed view (no person, no value of a setting). */
  detail: Record<string, unknown>;
}

/** The plain reasons the service is degraded by these facts (empty: none). */
export function opsProblems(f: OpsFacts): string[] {
  const out: string[] = [];
  if (f.backupsOn && f.backupAgeMs !== null && f.backupAgeMs > BACKUP_STALE_MS) out.push('no verified backup in the last 36 hours');
  if (f.offsiteOn && f.offsiteAgeMs !== null && f.offsiteAgeMs > BACKUP_STALE_MS) out.push('no verified off-box backup in the last 36 hours');
  if (f.disk && f.disk.totalBytes > 0 && f.disk.freeBytes / f.disk.totalBytes < FREE_DISK_MIN_FRACTION) out.push('free disk space is under 15 percent');
  if (f.disk && f.disk.freeBytes < 2 * f.databaseBytes) out.push('free disk space is under twice the database size');
  if (f.sendFailuresLastHour >= SEND_FAILURES_HOUR_LIMIT && f.sendFailuresLastHour * 5 >= f.sendsLastHour) {
    out.push(`${SEND_FAILURES_HOUR_LIMIT} or more sends failed in the last hour`);
  }
  return out;
}

let opsSource: (() => OpsReport) | null = null;
/**
 * The live server (server/index.ts) registers where the ops checks come from; buildHealth then adds them. Unset (every test, every
 * other caller): buildHealth is exactly as before. A source that throws counts as no report.
 */
export function setOpsSource(source: (() => OpsReport) | null): void {
  opsSource = source;
}

export function buildHealth(i: HealthInput): Health {
  const last = i.ticker?.lastRunAt() ?? null;
  const staleMs = (i.ticker?.intervalMs ?? 0) * STALE_TICKS;
  const tickerOk = !i.ticker || (last === null ? i.now - i.startedAt <= staleMs : i.now - last <= staleMs);
  let ops: OpsReport | null = null;
  if (opsSource) { try { ops = opsSource(); } catch { ops = null; } }
  const opsCount = ops !== null && i.now - i.startedAt >= OPS_GRACE_MS;
  const ok = i.storeOk && tickerOk && !(opsCount && ops!.problems.length > 0);
  const reasons = [...(i.storeOk ? [] : ['the database cannot be read or written']), ...(tickerOk ? [] : ['the scheduler has not run lately']), ...(ops?.problems ?? [])];
  return {
    ...(ops ? { problems: reasons, ops: { ...ops.detail, checksCount: opsCount } } : {}),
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
