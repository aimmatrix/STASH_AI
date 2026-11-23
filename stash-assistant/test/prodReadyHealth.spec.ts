// Production readiness (23 Nov 2026, reviews R6-7 and R6-4): the health view degrades, and says why behind HEALTH_SECRET, on a stale
// backup, a stale off-box copy, a nearly full disk or failing sends; ALERT_WEBHOOK_URL hears the change. No network: fetch is injected.
import { afterEach, describe, expect, it } from 'vitest';
import { ALERT_MIN_GAP_MS, alertWebhookUrl, createAlerts } from '../src/server/alerts';
import { BACKUP_STALE_MS, OPS_GRACE_MS, buildHealth, opsProblems, setOpsSource, type HealthInput, type OpsFacts } from '../src/server/health';
import { createOpsSource, createSendWindow } from '../src/server/opsHealth';
import type { BackupStatus } from '../src/store/backupStatus';

const H = 60 * 60_000;
const healthy: OpsFacts = {
  backupsOn: true, backupAgeMs: 2 * H, offsiteOn: true, offsiteAgeMs: 2 * H, disk: { freeBytes: 50e9, totalBytes: 100e9 }, databaseBytes: 1e9,
  sendsLastHour: 100, sendFailuresLastHour: 1,
};

afterEach(() => setOpsSource(null));

describe('opsProblems: one fixed sentence per problem', () => {
  it('healthy: none', () => expect(opsProblems(healthy)).toEqual([]));
  it('each rule on its own', () => {
    expect(opsProblems({ ...healthy, backupAgeMs: 37 * H })).toEqual(['no verified backup in the last 36 hours']);
    expect(opsProblems({ ...healthy, backupsOn: false, backupAgeMs: 99 * H })).toEqual([]);
    expect(opsProblems({ ...healthy, offsiteAgeMs: 37 * H })).toEqual(['no verified off-box backup in the last 36 hours']);
    expect(opsProblems({ ...healthy, offsiteOn: false, offsiteAgeMs: 99 * H })).toEqual([]);
    expect(opsProblems({ ...healthy, disk: { freeBytes: 14e9, totalBytes: 100e9 } })).toEqual(['free disk space is under 15 percent']);
    expect(opsProblems({ ...healthy, disk: { freeBytes: 30e9, totalBytes: 100e9 }, databaseBytes: 16e9 })).toEqual(['free disk space is under twice the database size']);
    expect(opsProblems({ ...healthy, sendsLastHour: 40, sendFailuresLastHour: 10 })).toEqual(['10 or more sends failed in the last hour']);
    // Ten failures among a thousand sends is noise, not an outage.
    expect(opsProblems({ ...healthy, sendsLastHour: 1000, sendFailuresLastHour: 10 })).toEqual([]);
    expect(opsProblems({ ...healthy, sendsLastHour: 9, sendFailuresLastHour: 9 })).toEqual([]);
  });
});

const input = (over: Partial<HealthInput> = {}): HealthInput => ({
  now: 1_000_000_000, startedAt: 1_000_000_000 - 2 * H, version: 'abc123def456', storeOk: true, clock: 'real', ticker: null,
  whatsapp: false, imessage: false, llm: false, stripe: false, truelayer: false, mono: false, ...over,
});

describe('buildHealth with the live server\'s ops checks', () => {
  it('no source registered (every other caller): exactly as before', () => {
    const h = buildHealth(input());
    expect(h.ok).toBe(true);
    expect('problems' in h).toBe(false);
    expect('ops' in h).toBe(false);
  });

  it('a problem makes it degraded and is named; the detail carries the facts', () => {
    setOpsSource(() => ({ problems: ['no verified backup in the last 36 hours'], detail: { backup: { on: true } } }));
    const h = buildHealth(input());
    expect(h).toMatchObject({ ok: false, status: 'degraded', problems: ['no verified backup in the last 36 hours'], ops: { backup: { on: true }, checksCount: true } });
  });

  it('inside the first ten minutes the checks are shown but never fail a deploy\'s health check', () => {
    setOpsSource(() => ({ problems: ['free disk space is under 15 percent'], detail: {} }));
    const h = buildHealth(input({ startedAt: 1_000_000_000 - OPS_GRACE_MS + 1000 }));
    expect(h.ok).toBe(true);
    expect(h.problems).toEqual(['free disk space is under 15 percent']);
    expect(h.ops).toMatchObject({ checksCount: false });
  });

  it('the store failing is named too; a source that throws counts as no report', () => {
    setOpsSource(() => ({ problems: [], detail: {} }));
    expect(buildHealth(input({ storeOk: false })).problems).toEqual(['the database cannot be read or written']);
    setOpsSource(() => { throw new Error('boom'); });
    expect(buildHealth(input())).toMatchObject({ ok: true });
  });
});

describe('createOpsSource: from the status file, the disk and the counters', () => {
  const status = (s: BackupStatus) => ({ read: () => s, record: () => {} });
  const now = Date.parse('2026-11-23T12:00:00Z');
  it('a new service counts its 36 hours from its first start; then the last verified copy counts', () => {
    const sends = createSendWindow(() => ({ sends: 0, sendFailures: 0 }));
    const make = (s: BackupStatus) => createOpsSource({ now: () => now, dbFile: '/data/stash.sqlite', dataDir: '/data', status: status(s), backupsOn: true, offsiteOn: true, sends, disk: () => ({ freeBytes: 80e9, totalBytes: 100e9 }) })();
    expect(make({ since: new Date(now - 10 * H).toISOString() }).problems).toEqual([]);
    expect(make({ since: new Date(now - BACKUP_STALE_MS - H).toISOString() }).problems).toEqual(['no verified backup in the last 36 hours', 'no verified off-box backup in the last 36 hours']);
    const r = make({ since: new Date(now - 99 * H).toISOString(), localAt: new Date(now - 3 * H).toISOString(), offsiteAt: new Date(now - 40 * H).toISOString() });
    expect(r.problems).toEqual(['no verified off-box backup in the last 36 hours']);
    expect(r.detail).toMatchObject({ backup: { on: true, lastVerifiedAgeSeconds: 3 * 3600 }, offsiteBackup: { configured: true, lastVerifiedAgeSeconds: 40 * 3600 }, disk: { freePercent: 80 } });
  });

  it('sends in the last hour: the running counters less the newest sample an hour old', () => {
    let c = { sends: 0, sendFailures: 0 };
    const w = createSendWindow(() => c);
    w.sample(0);
    c = { sends: 50, sendFailures: 30 };
    w.sample(30 * 60_000);
    expect(w.lastHour(30 * 60_000)).toEqual({ sends: 50, failures: 30 }); // under an hour since start: everything since start
    c = { sends: 70, sendFailures: 31 };
    w.sample(H + 31 * 60_000);
    expect(w.lastHour(H + 31 * 60_000)).toEqual({ sends: 20, failures: 1 }); // since the 30-minute sample
  });
});

describe('ALERT_WEBHOOK_URL', () => {
  it('https only; anything else is off', () => {
    expect(alertWebhookUrl({ ALERT_WEBHOOK_URL: 'https://hooks.slack.com/services/T/B/x' })).toBe('https://hooks.slack.com/services/T/B/x');
    expect(alertWebhookUrl({ ALERT_WEBHOOK_URL: 'http://hooks.example.com/x' })).toBeNull();
    expect(alertWebhookUrl({})).toBeNull();
  });

  function hook(status = 200) {
    const posts: { url: string; body: unknown }[] = [];
    const fn = (async (url: string | URL | Request, init?: RequestInit) => { posts.push({ url: String(url), body: JSON.parse(String(init?.body)) }); return new Response('ok', { status }); }) as typeof fetch;
    return { fn, posts };
  }

  it('posts {text} only on a change into or out of degraded, at most once per gap, never a retry', async () => {
    let t = 0;
    const h = hook();
    const lines: string[] = [];
    const a = createAlerts({ url: 'https://hooks.example/x', label: 'Stash Assistant (abc)', fetchImpl: h.fn, now: () => t, log: (l) => lines.push(l) });
    a.health(true, []);
    expect(h.posts).toHaveLength(0);
    a.health(false, ['free disk space is under 15 percent']);
    await a.idle();
    expect(h.posts).toEqual([{ url: 'https://hooks.example/x', body: { text: 'Stash Assistant (abc) is degraded: free disk space is under 15 percent.' } }]);
    a.health(false, ['free disk space is under 15 percent']);
    t += 60_000;
    a.health(true, []); // recovered inside the gap: held
    await a.idle();
    expect(h.posts).toHaveLength(1);
    t += ALERT_MIN_GAP_MS;
    a.health(true, []);
    await a.idle();
    expect(h.posts[1].body).toEqual({ text: 'Stash Assistant (abc) is healthy again.' });
    a.note('daily summary (since start): turns 3');
    await a.idle();
    expect(h.posts[2].body).toEqual({ text: 'Stash Assistant (abc): daily summary (since start): turns 3' });
    expect(lines).toEqual([]);
  });

  it('a hook that fails or refuses is logged once per post (status or error name only, never the address) and not retried', async () => {
    const refused = hook(404);
    const lines: string[] = [];
    const a = createAlerts({ url: 'https://hooks.example/secret-token', label: 'S', fetchImpl: refused.fn, now: () => 0, log: (l) => lines.push(l) });
    a.health(false, ['x']);
    await a.idle();
    expect(refused.posts).toHaveLength(1);
    expect(lines).toEqual(['alert webhook answered 404']);
    const down = createAlerts({ url: 'https://hooks.example/secret-token', label: 'S', fetchImpl: (async () => { throw new TypeError('fetch failed'); }) as typeof fetch, now: () => 0, log: (l) => lines.push(l) });
    down.note('x');
    await down.idle();
    expect(lines[1]).toMatch(/^alert webhook failed \(TypeError\)$/);
    expect(lines.join(' ')).not.toContain('secret-token');
  });
});
