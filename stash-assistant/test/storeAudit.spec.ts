// Security audit (16 Nov, branch fix/assistant-security-audit): what is kept on the server, and the tools that delete, re-key and stop.
// Each test here failed on the code before its fix. Synthetic personas, temp folders, mocked providers: nothing reaches a live service.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClock } from '../src/clock';
import { createVault } from '../src/bank/vault';
import type { Providers } from '../src/bank';
import { setFounderList } from '../src/billing/founders';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { takeHeld } from '../src/lock/privateMode';
import { runLockdown } from '../src/server/lockdown';
import { lapsedVerdict, oldTextCount, pruneMessageText, retentionReport, runRecordRetention } from '../src/store/recordRetention';
import { rekeyDatabase } from '../src/store/rekey';
import { writeSideFile } from '../src/store/sealedFile';
import { createSqliteStore, loadSqlite } from '../src/store/sqlite';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import type { BankSync, Deps, Question, UserState } from '../src/types';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-11-16T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const KEY_A = 'a1'.repeat(32);
const KEY_B = 'c3'.repeat(32);
const BANK_KEY = 'b2'.repeat(32);

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'stash-store-audit-')); });
afterEach(() => { vi.unstubAllEnvs(); setFounderList(null); rmSync(dir, { recursive: true, force: true }); });

function person(userId: string, phone: string): UserState {
  return newUserState({
    userId, name: 'Lee Test', phone, personaId: 'bank', tz: 'Europe/London', dailyReminders: false, paused: false,
    consentAt: ago(400), joinedAt: ago(400),
  }, []);
}

// ---- record retention ------------------------------------------------------------------------------------------------------------------

describe('record retention: a founder is never removed because the founders list could not be read', () => {
  /** A founder in the beta: on the buyers list by number, silent 300 days, their own free week long over. */
  async function founder(store: ReturnType<typeof createStore>, phone: string): Promise<string> {
    const clock = createClock(ago(400));
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Lee', phone, personaId: 'sam', consent: true });
    const s = store.require(userId);
    s.inbox = [{ id: 'in_x', userId, text: 'hi', at: ago(300), channel: 'whatsapp' }];
    delete s.flags.lastInboundAt;
    delete s.flags.lastIMessageAt;
    s.profile.joinedAt = ago(400);
    s.profile.trialEndsAt = ago(200);
    store.put(s);
    return userId;
  }
  const csv = (phone: string) => `paid_at,email,phone,app,amount_pence,currency,stripe_session\n2026-10-01T00:00:00.000Z,lee@example.net,${phone},whatsapp,499,gbp,cs_test_1\n`;

  it('readable list: kept as a founder (the control)', async () => {
    const phone = '+447700900801';
    const file = join(dir, 'buyers-ok.csv');
    writeSideFile(file, csv(phone), { SEAL_SIDE_FILES: '1', STORE_KEY: KEY_A });
    vi.stubEnv('EARLY_ACCESS_BUYERS_FILE', file);
    vi.stubEnv('STORE_KEY', KEY_A);
    const store = createStore();
    const id = await founder(store, phone);
    expect(lapsedVerdict(store.require(id), NOW, 90)).toEqual({ lapsed: false, why: 'founder' });
  });

  it('a sealed list that does not open with this STORE_KEY (a rekey stopped before its side files moved): kept, counted unsure', async () => {
    const phone = '+447700900802';
    const file = join(dir, 'buyers-old-key.csv');
    writeSideFile(file, csv(phone), { SEAL_SIDE_FILES: '1', STORE_KEY: KEY_A }); // sealed with the OLD key
    vi.stubEnv('EARLY_ACCESS_BUYERS_FILE', file);
    vi.stubEnv('STORE_KEY', KEY_B); // the server now runs with the new one
    const store = createStore();
    const id = await founder(store, phone);
    const env = { RECORD_RETENTION: '1', EARLY_ACCESS_BUYERS_FILE: file, STORE_KEY: KEY_B };
    const report = retentionReport(store.list(), NOW, env);
    expect(report.lapsed.free_week_ended).toBe(0);
    expect(report.kept.unsure).toBe(1);
    const lines: string[] = [];
    const r = await runRecordRetention({ store, log: (l) => lines.push(l) }, NOW, env);
    expect(store.get(id)).toBeDefined();
    expect(r!.keptUnsure).toBe(1);
    expect(r!.removed.free_week_ended).toBe(0);
    expect(lines.join('\n')).not.toMatch(/\+44|Lee|u_|lee@/);
  });
});

describe('record retention: old message words held for private mode are cleared like the thread', () => {
  it('a held private-mode message older than the limit loses its words; the result matches what the next text would leave', () => {
    const s = person('u_priv', '+447700900811');
    const heldAt = ago(40);
    const q = { id: 'q1', kind: 'maybe_refund', subjectId: 'JAY', prompt: 'Was the £40 from Jay Smith a refund?', options: [], allowFreeText: false, impactWeekly: 0, status: 'asked', askedAt: heldAt } as unknown as Question;
    s.questions = [q];
    s.lock = {
      privateSince: ago(60),
      privateHeld: [{ at: heldAt, kind: 'weekly_review', open: 'Your week: you spent £52.10 at Tesco.', locked: 'Rent £950 left Monday.', question: q.prompt }] as never,
    };
    // What the person's next text would leave: takeHeld drops it unread and puts its question back in the queue.
    const twin = structuredClone(s);
    expect(takeHeld(twin, NOW)).toEqual([]);

    expect(oldTextCount(s, NOW, 30)).toBe(1);
    expect(pruneMessageText(s, NOW, 30)).toBe(1);
    const json = JSON.stringify(s.lock);
    for (const words of ['52.10', 'Tesco', 'Rent', '950', 'Jay Smith']) expect(json).not.toContain(words);
    expect(s.lock?.privateHeld).toBeUndefined();
    expect(s.questions).toEqual(twin.questions);
    expect(s.lock).toEqual(twin.lock);
  });

  it('a held message inside its 12-hour window is never touched (it is still to be released)', () => {
    const s = person('u_priv2', '+447700900812');
    s.lock = { privateSince: ago(60), privateHeld: [{ at: new Date(NOW.getTime() - 60 * 60 * 1000).toISOString(), kind: 'weekly_review', open: 'Your week: £52.10.' }] as never };
    const before = JSON.stringify(s);
    expect(pruneMessageText(s, NOW, 30)).toBe(0);
    expect(JSON.stringify(s)).toBe(before);
  });
});

// ---- "delete my data" ------------------------------------------------------------------------------------------------------------------

describe('"delete my data": every bank on the record is ended at its provider', () => {
  it('with MULTI_BANK_ENABLED unset (turned off after people added a second bank), the second bank is revoked too', async () => {
    vi.stubEnv('MULTI_BANK_ENABLED', '');
    const store = createStore();
    const clock = createClock(NOW.toISOString());
    const vault = createVault({ BANK_TOKEN_KEY: BANK_KEY });
    const userId = 'u_del';
    const s = person(userId, '+447700900821');
    s.bank = { provider: 'plaid', credential: vault.seal('access-first', userId), accounts: [], ownNames: [], status: 'ok' };
    s.moreBanks = [{ provider: 'truelayer', credential: vault.seal('refresh-second', userId), accounts: [], ownNames: [], status: 'ok' }];
    store.put(s);
    const revoked: string[] = [];
    const providers = {
      plaid: { id: 'plaid', revoke: async (c: string) => { revoked.push(`plaid:${c}`); } },
      truelayer: { id: 'truelayer', revoke: async (c: string) => { revoked.push(`truelayer:${c}`); } },
    } as unknown as Providers;
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), bank: { providers, vault } };
    await handleInbound(deps, { userId, text: 'delete my data', channel: 'simulator' });
    await handleInbound(deps, { userId, text: 'DELETE', channel: 'simulator' });
    expect(store.get(userId)).toBeUndefined();
    expect(revoked.sort()).toEqual(['plaid:access-first', 'truelayer:refresh-second']);
  });
});

// ---- the emergency stop ----------------------------------------------------------------------------------------------------------------

describe('the emergency stop clears every sealed payee offer', () => {
  it('a bank with a sealed payee offer and no credential (already needing a re-link) loses the offer too', async () => {
    const store = createStore();
    const vault = createVault({ BANK_TOKEN_KEY: BANK_KEY });
    const userId = 'u_offer';
    const s = person(userId, '+447700900831');
    const offer = { kind: 'gb_bank' as const, label: 'Monzo', last4: '4821', sealed: vault.seal(JSON.stringify({ sortCode: '040004', accountNumber: '12344821' }), userId) };
    const b: BankSync = { provider: 'plaid', accounts: [], ownNames: [], status: 'needs_relink', payeeOffer: offer };
    s.bank = b;
    store.put(s);
    const providers = { plaid: { id: 'plaid', revoke: async () => {} } } as unknown as Providers;
    const c = await runLockdown({ store, providers, vault, now: () => NOW });
    expect(store.require(userId).bank?.payeeOffer).toBeUndefined();
    expect(JSON.stringify(store.require(userId))).not.toContain(offer.sealed);
    expect(c.banks).toBe(0); // no provider was asked: there was no credential to end
  });
});

// ---- the rekey -------------------------------------------------------------------------------------------------------------------------

describe('the rekey says so when old-key pages are still in the file', () => {
  it('another reader holding the file during the rebuild: the result is not reported as cleared', () => {
    const db = join(dir, 'stash.sqlite');
    const store = createSqliteStore({ file: db, env: { STORE_KEY: KEY_A }, autoPrune: false });
    store.put(person('u_rk', '+447700900841')); // small enough to sit in one page, so its sealed text can be found in the file

    store.close();
    const { DatabaseSync } = loadSqlite();
    const peek = new DatabaseSync(db, { readOnly: true });
    const oldBody = (peek.prepare('SELECT body FROM users').get() as { body: string }).body;
    peek.close();
    expect(readFileSync(db).includes(oldBody)).toBe(true);

    // e.g. `npm run backup` (its VACUUM INTO connection) reading the file at that moment: it does not take the store's lock.
    const reader = new DatabaseSync(db);
    reader.exec('BEGIN');
    reader.prepare('SELECT count(*) AS n FROM users').get();
    try {
      const r = rekeyDatabase({ file: db, env: { STORE_KEY: KEY_A, STORE_KEY_NEXT: KEY_B }, backupTo: join(dir, 'backup.sqlite') });
      const oldStillThere = readFileSync(db).includes(oldBody);
      expect(oldStillThere).toBe(true); // the reader stops the checkpoint: the old sealed row is still in the main file
      expect(r.vacuumed).toBe(false); // ...and the result must say so, so the CLI prints its "old pages may remain" line
    } finally {
      reader.exec('ROLLBACK');
      reader.close();
    }
  }, 30_000);
});
