// Security run S3.0: `npm run retention:report` counts what the record retention would remove. Read-only, counts only, switch off.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { createSqliteStore, readRecordsFromFile, StoreError } from '../src/store/sqlite';
import { founderListFrom, setFounderList } from '../src/billing/founders';
import { formatRetentionReport, retentionReport } from '../src/store/recordRetention';
import type { Deps, Store, UserState } from '../src/types';

const NOW = new Date('2026-11-16T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const ago = (d: number) => new Date(NOW.getTime() - d * DAY).toISOString();
const KEY = 'e'.repeat(64);

afterEach(() => setFounderList(null));

const PEOPLE = [
  ['free_week_ended', '+447700900801', 'Ada Lovelace', 'ada@example.com'],
  ['subscription_ended', '+447700900802', 'Bo Diddley', 'bo@example.com'],
  ['stopped', '+447700900803', 'Cy Twombly', 'cy@example.com'],
  ['paying', '+447700900804', 'Di Fossey', 'di@example.com'],
  ['free_week', '+447700900805', 'Ed Ruscha', 'ed@example.com'],
  ['founder', '+447700900806', 'Flo Jo', 'flo@example.com'],
  ['unsure', '+447700900807', 'Gil Scott', 'gil@example.com'],
  ['recent', '+447700900808', 'Hal Ashby', 'hal@example.com'],
] as const;

/** One person of each kind, each with old message text and an old bank row. */
async function fill(store: Store): Promise<void> {
  const clock = createClock(ago(400));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  setFounderList(founderListFrom([{ phone: '+447700900806' }]));
  for (const [kind, phone, name, email] of PEOPLE) {
    const { userId } = await onboardUser(deps, { name, phone, email, personaId: 'sam', consent: true });
    const s = store.require(userId) as UserState;
    s.inbox = [{ id: `in_${kind}`, userId, text: 'old words', at: ago(kind === 'recent' ? 10 : 120), channel: 'whatsapp' }];
    delete s.flags.lastInboundAt;
    s.txns.push({ id: `old_${kind}`, date: addDays('2026-11-16', -500), amount: -300, description: 'CORNER CAFE', type: 'card' });
    const p = s.profile;
    delete p.trialEndsAt;
    if (kind === 'free_week_ended' || kind === 'founder' || kind === 'recent') p.trialEndsAt = ago(200);
    if (kind === 'subscription_ended') p.subscription = { subscriptionId: 's1', status: 'canceled', currentPeriodEnd: ago(150), cancelAtPeriodEnd: false, eventAt: 1 };
    if (kind === 'stopped') Object.assign(p, { stopped: true, paused: true, stoppedAt: ago(130) });
    if (kind === 'paying') p.subscription = { subscriptionId: 's2', status: 'active', currentPeriodEnd: ago(-10), cancelAtPeriodEnd: false, eventAt: 1 };
    if (kind === 'free_week') p.trialEndsAt = ago(-2);
    if (kind === 'unsure') p.subscription = { subscriptionId: 's3', status: 'incomplete', cancelAtPeriodEnd: false, eventAt: 1 };
    store.put(s);
  }
}

describe('retentionReport (S3.0)', () => {
  it('counts each kind, with the switch off, and changes nothing', async () => {
    const store = createStore();
    await fill(store);
    const before = JSON.stringify(store.list());
    const r = retentionReport(store.list(), NOW, {});
    expect(r.people).toBe(8);
    expect(r.lapsed).toEqual({ free_week_ended: 1, subscription_ended: 1, stopped: 1 });
    expect(r.kept).toEqual({ recent: 1, paying: 1, free_week: 1, founder: 1, customer: 0, unsure: 1 });
    expect(r.peopleWithOldBankRows).toBe(8);
    expect(r.oldBankRows).toBeGreaterThanOrEqual(8);
    expect(r.peopleWithOldText).toBeGreaterThanOrEqual(7);
    expect(JSON.stringify(store.list())).toBe(before);
  });

  it('the printed report holds counts only: no name, number, email or id', async () => {
    const store = createStore();
    await fill(store);
    const text = formatRetentionReport(retentionReport(store.list(), NOW, {}));
    expect(text).toMatch(/Lapsed after 90 days, would be removed: free week ended 1, subscription ended 1, stopped 1/);
    expect(text).toMatch(/kept, unsure 1/);
    for (const [, phone, name, email] of PEOPLE) {
      for (const v of [phone, phone.slice(3), name, name.split(' ')[0], email]) expect(text).not.toContain(v);
    }
    for (const u of store.list()) expect(text).not.toContain(u.profile.userId);
  });
});

describe('the read-only database read and the command', () => {
  it('reads every record while the server holds the database, writes nothing, and refuses a wrong key', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-s30-'));
    try {
      const file = join(dir, 'stash.sqlite');
      const env = { STORE_KEY: KEY };
      const live = createSqliteStore({ file, env, autoPrune: false });
      await fill(live);
      live.flush();
      const hash = (f: string) => (existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : 'none');
      const before = [hash(file), hash(`${file}-wal`)];
      const { users } = readRecordsFromFile(file, env); // the live store still holds its lock
      expect(users).toHaveLength(8);
      expect([hash(file), hash(`${file}-wal`)]).toEqual(before);
      expect(() => readRecordsFromFile(file, { STORE_KEY: 'f'.repeat(64) })).toThrow(StoreError);
      live.close();

      // The command itself: counts only, from a database it opens read-only.
      const out = execFileSync('npx', ['tsx', 'scripts/retention-report.ts', file], {
        env: { ...process.env, STORE_KEY: KEY, RECORD_RETENTION: '' }, encoding: 'utf8',
      });
      expect(out).toMatch(/^Records: 8$/m);
      // (The child process counts from the wall clock and reads no founder list, so only the shape is checked here; the counts are above.)
      expect(out).toMatch(/^Lapsed after 90 days, would be removed: free week ended \d+, subscription ended \d+, stopped \d+$/m);
      for (const [, phone, name, email] of PEOPLE) for (const v of [phone, name, email]) expect(out).not.toContain(v);
    } finally {
      setFounderList(null);
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
