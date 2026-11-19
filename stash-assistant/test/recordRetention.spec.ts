// Security run S3.1-S3.3 (RECORD_RETENTION=1 only): old message text, old bank rows and lapsed people (src/store/recordRetention.ts).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt, toLocalIsoDay } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { onboardUser } from '../src/brain/onboard';
import { recomputePlan } from '../src/brain/context';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { generateDay } from '../src/fixtures/generate';
import { createSqliteStore, readRecordsFromFile } from '../src/store/sqlite';
import { createVault } from '../src/bank/vault';
import { setFounderList, founderListFrom } from '../src/billing/founders';
import { waitlistEntry, waitlistOptedOut } from '../src/waitlist/holding';
import { tickAll } from '../src/scheduler/scheduler';
import { runWeek } from '../scripts/demo';
import { FakeLlm } from '../src/brain/llm';
import {
  BANK_ROW_KEEP_DAYS, LAPSED_DELETE_DAYS, MESSAGE_TEXT_KEEP_DAYS, keepDays, lapsedVerdict, pruneBankRows, pruneMessageText,
  recordRetentionTick, runRecordRetention,
} from '../src/store/recordRetention';
import type { BankProviderId, Deps, OutboundMessage, Snapshot, Txn, UserState, VisionImage } from '../src/types';

const ON = { RECORD_RETENTION: '1' };
const DAY = 24 * 60 * 60 * 1000;
const texts = (ms: OutboundMessage[]) => ms.map((m) => m.text);

afterEach(() => { vi.unstubAllEnvs(); setFounderList(null); });

/** Two identical worlds holding one copy each of `state`, on clocks set to `at`. */
function twins(state: UserState, at: Date) {
  const make = () => {
    const store = createStore();
    const clock = createClock(at.toISOString());
    store.put(structuredClone(state));
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const say = (text: string) => handleInbound(deps, { userId: state.profile.userId, text, channel: 'simulator' });
    return { store, clock, deps, say, s: () => store.require(state.profile.userId) };
  };
  return { pruned: make(), plain: make() };
}

describe('the switch', () => {
  it('unset (or anything but exactly 1): nothing runs and the record is untouched', async () => {
    const run = await runWeek('sam');
    const before = JSON.stringify(run.store.require(run.userId));
    const later = new Date(Date.parse(run.deps.clock.now().toISOString()) + 400 * DAY);
    for (const v of [undefined, '0', 'true', ' 1', '1 ']) {
      const env = v === undefined ? {} : { RECORD_RETENTION: v };
      expect(await runRecordRetention(run.deps, later, env)).toBeNull();
      expect(await recordRetentionTick(run.deps, later, env, later.getTime())).toBeNull();
    }
    expect(JSON.stringify(run.store.require(run.userId))).toBe(before);
  });

  it('the keeping times: the defaults, a valid override, and FAIL-SAFE a too-small or unreadable one falls back', () => {
    expect(keepDays({})).toEqual({ message: 30, bank: 400, lapsed: 90 });
    expect([MESSAGE_TEXT_KEEP_DAYS, BANK_ROW_KEEP_DAYS, LAPSED_DELETE_DAYS]).toEqual([30, 400, 90]);
    expect(keepDays({ MESSAGE_TEXT_KEEP_DAYS: '14', BANK_ROW_KEEP_DAYS: '500', LAPSED_DELETE_DAYS: '120' })).toEqual({ message: 14, bank: 500, lapsed: 120 });
    expect(keepDays({ MESSAGE_TEXT_KEEP_DAYS: '1', BANK_ROW_KEEP_DAYS: '365', LAPSED_DELETE_DAYS: 'x' })).toEqual({ message: 30, bank: 400, lapsed: 90 });
  });
});

// ---- S3.1 ------------------------------------------------------------------------------------------------------------------------------

describe('S3.1 old message text', () => {
  it.each(PERSONA_LIST.map((p) => p.id))('%s: after pruning, the next replies are identical to an unpruned copy (and undo still works)', async (id) => {
    const run = await runWeek(id);
    const at = new Date(run.deps.clock.now().getTime() + 35 * DAY);
    const w = twins(run.store.require(run.userId), at);
    const blanked = pruneMessageText(w.pruned.s(), at, MESSAGE_TEXT_KEEP_DAYS);
    expect(blanked).toBeGreaterThan(20);
    w.pruned.store.put(w.pruned.s());
    // Every word older than the limit is gone; every entry (and so every length an undo compares) is still there.
    expect(w.pruned.s().inbox.length).toBe(w.plain.s().inbox.length);
    expect(w.pruned.s().outbox.length).toBe(w.plain.s().outbox.length);
    expect(w.pruned.s().inbox.every((m) => m.text === '')).toBe(true);
    for (const text of ['how am I doing?', 'spent £4 on coffee', 'undo', 'what bills are coming up?', 'help', 'spent £9 on lunch']) {
      const [a, b] = [await w.pruned.say(text), await w.plain.say(text)];
      expect(texts(a), text).toEqual(texts(b));
      // A message from today is never blanked by a prune now.
      expect(pruneMessageText(w.pruned.s(), w.pruned.clock.now(), MESSAGE_TEXT_KEEP_DAYS)).toBe(0);
    }
    const lunch = (s: UserState) => s.txns.filter((t) => t.type === 'cash_manual' && t.amount === -900).length;
    expect(lunch(w.pruned.s())).toBe(1);
    // undo on the pruned record acts directly, as on the unpruned one.
    expect(texts(await w.pruned.say('undo'))).toEqual(texts(await w.plain.say('undo')));
    expect(lunch(w.pruned.s())).toBe(0);
    expect(lunch(w.plain.s())).toBe(0);
  });

  it('an open question is still answered on a pruned record', async () => {
    const run = await runWeek('jay');
    const at = new Date(run.deps.clock.now().getTime() + 35 * DAY);
    const asked = new Date(at.getTime() - 5 * 60 * 1000).toISOString();
    // A question Stash asked five minutes ago (the week's questions were all answered: one is opened again, its rule taken back).
    const state = run.store.require(run.userId);
    const q = state.questions.find((x) => x.kind === 'maybe_refund')!;
    Object.assign(q, { status: 'asked', askedAt: asked });
    delete q.answer;
    delete q.answeredAt;
    state.rules = state.rules.filter((r) => !q.subjectId.includes(r.key) && !r.key.includes(q.subjectId));
    state.outbox.push({ id: 'out_q', userId: run.userId, kind: 'question', text: q.prompt, at: asked, delivery: { channel: 'simulator', ok: true } });
    const w = twins(state, at);
    expect(pruneMessageText(w.pruned.s(), at, MESSAGE_TEXT_KEEP_DAYS)).toBeGreaterThan(20);
    expect(w.pruned.s().outbox.at(-1)!.text).toBe(q.prompt); // five minutes old: kept
    const a = await w.pruned.say('yes');
    const b = await w.plain.say('yes');
    expect(texts(a)).toEqual(texts(b));
    const status = (s: UserState) => s.questions.find((x) => x.id === q.id)?.status;
    expect(status(w.pruned.s())).toBe('answered');
    expect(status(w.plain.s())).toBe('answered');
  });

  it('receipt de-duplication still holds on a pruned record ("I already have your Tesco receipt.")', async () => {
    vi.stubEnv('MEDIA_ENABLED', '1');
    const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
    const images: VisionImage[] = [{ bytes: JPEG, contentType: 'image/jpeg' }];
    const tesco = {
      kind: 'receipt', screenshot: null,
      receipt: { merchant: 'Tesco', total: 15.2, currency: 'GBP', date: '2026-11-09', tax: 0, service: 0, discount: 0, loyalty_scheme: null,
        line_items: [{ name: 'Milk', qty: 1, unit_price: 5.2, line_total: 5.2, loyalty_discount: 0 }, { name: 'Bread', qty: 1, unit_price: 10, line_total: 10, loyalty_discount: 0 }] },
    };
    const store = createStore();
    const clock = createClock(londonAt('2026-11-09', '12:00').toISOString());
    const llm = new FakeLlm({ vision: () => tesco });
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    await handleInbound(deps, { userId, text: '', channel: 'simulator', images });
    await handleInbound(deps, { userId, text: 'yes', channel: 'simulator' });
    const at = new Date(clock.now().getTime() + 40 * DAY);
    const run = async (prune: boolean) => {
      const s2 = createStore();
      const c2 = createClock(at.toISOString());
      s2.put(structuredClone(store.require(userId)));
      if (prune) expect(pruneMessageText(s2.require(userId), at, MESSAGE_TEXT_KEEP_DAYS)).toBeGreaterThan(0);
      const d2: Deps = { store: s2, clock: c2, llm: new FakeLlm({ vision: () => tesco }), send: createRecordingSender(s2, c2) };
      return texts(await handleInbound(d2, { userId, text: '', channel: 'simulator', images }));
    };
    const plain = await run(false);
    expect(plain).toEqual(['I already have your Tesco receipt (£15.20).']);
    expect(await run(true)).toEqual(plain);
  });

  it('the text is gone from the sealed row: a run on the SQLite store, read back with the key', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-s31-'));
    try {
      const env = { STORE_KEY: 'a'.repeat(64) };
      const file = join(dir, 'stash.sqlite');
      const store = createSqliteStore({ file, env, autoPrune: false });
      const clock = createClock('2026-09-01T10:00:00Z');
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
      const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
      const MARK = 'OLD-WORDS-7f3a-NEVER-KEPT';
      await handleInbound(deps, { userId, text: `spent £3 on ${MARK}`, channel: 'simulator' });
      clock.set('2026-11-01T10:00:00Z');
      await handleInbound(deps, { userId, text: 'spent £2 on tea', channel: 'simulator' });
      const r = await runRecordRetention(deps, clock.now(), ON);
      expect(r!.textPruned).toBeGreaterThan(0);
      store.close();
      const { users } = readRecordsFromFile(file, env);
      const kept = JSON.stringify(users);
      expect(kept).not.toContain(MARK);
      expect(kept).toContain('spent £2 on tea'); // newer than the limit: kept
      expect(users[0].inbox.length).toBe(2); // the old entry is still there, blank
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('FAIL-SAFE: an entry with an unreadable time, and a message still waiting to go, keep their words', () => {
    const s = { inbox: [{ id: 'in_1', userId: 'u', text: 'keep me', at: 'not a time', channel: 'simulator' }],
      outbox: [{ id: 'out_1', userId: 'u', kind: 'welcome', text: 'held for the first text', at: '2026-01-01T00:00:00Z', delivery: { channel: 'imessage', ok: false, status: 'held' } },
        { id: 'out_2', userId: 'u', kind: 'reply', text: 'old reply', at: '2026-01-01T00:00:00Z' }],
      guardLog: [{ at: '2026-01-01T00:00:00Z', reply: 'old rejected words', reason: 'x' }, { at: '2026-11-15T00:00:00Z', reply: 'new', reason: 'x' }],
    } as unknown as UserState;
    expect(pruneMessageText(s, new Date('2026-11-16T00:00:00Z'), 30)).toBe(2);
    expect(s.inbox[0].text).toBe('keep me');
    expect(s.outbox.map((m) => m.text)).toEqual(['held for the first text', '']);
    expect(s.guardLog.map((g) => g.reply)).toEqual(['new']);
  });
});

// ---- S3.2 ------------------------------------------------------------------------------------------------------------------------------

/** Every figure a reply is made from (the plan, today, each income and bill without its row list and explanation, spending, questions). */
function figures(state: UserState, now: Date): string {
  const snap: Snapshot = recomputePlan(structuredClone(state), now).snapshot;
  const strip = (x: object) => { const { txnIds: _a, reasons: _b, ...rest } = x as Record<string, unknown>; return rest; };
  return JSON.stringify({ plan: snap.plan, day: snap.day, usual: snap.usualWeek, incomes: snap.analysis.incomes.map(strip),
    obligations: snap.analysis.obligations.map(strip), spending: snap.analysis.spending, questions: snap.analysis.questions });
}

/** A persona signed up on `day`, with `extraDays` more days of its own generated history before the usual 365. */
async function personaWith(id: string, day: string, extraDays: number) {
  const store = createStore();
  const clock = createClock(londonAt(day, '12:00').toISOString());
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await onboardUser(deps, { name: 'Pat', phone: '+447700900555', personaId: id, consent: true });
  const s = store.require(userId);
  const persona = PERSONA_LIST.find((p) => p.id === id)!;
  const older: Txn[] = [];
  for (let i = 365 + extraDays; i > 365; i--) older.push(...generateDay(persona, addDays(day, -i), day));
  s.txns = [...older.map((t) => ({ ...t, id: `old-${t.id}` })), ...s.txns];
  return { store, clock, s, now: clock.now() };
}

describe('S3.2 old bank rows', () => {
  it.each(PERSONA_LIST.map((p) => p.id))('%s: every figure is identical before and after a prune at the default, and old rows go', async (id) => {
    const w = await personaWith(id, '2026-11-16', 300);
    const before = figures(w.s, w.now);
    const cutoff = addDays(toLocalIsoDay(w.now, w.s.profile.tz), -BANK_ROW_KEEP_DAYS);
    const old = w.s.txns.filter((t) => t.date < cutoff).length;
    expect(old).toBeGreaterThan(0);
    const r = pruneBankRows(w.s, w.now, BANK_ROW_KEEP_DAYS);
    expect(figures(w.s, w.now)).toBe(before);
    expect(r.removed + r.keptForFigures).toBe(old);
    expect(r.removed).toBeGreaterThan(0);
    expect(w.s.txns.filter((t) => t.date < cutoff).length).toBe(r.keptForFigures);
    // Nothing newer than the limit is touched.
    expect(w.s.txns.filter((t) => t.date >= cutoff).length).toBe(w.s.txns.length - r.keptForFigures);
  });

  it('a row past the limit is gone; a row inside it stays', async () => {
    const w = await personaWith('sam', '2026-11-16', 0);
    const row = (id: string, date: string): Txn => ({ id, date, amount: -480, description: 'CORNER CAFE 1182', type: 'card' });
    w.s.txns.push(row('cafe-old', addDays('2026-11-16', -500)), row('cafe-new', addDays('2026-11-16', -380)));
    const r = pruneBankRows(w.s, w.now, BANK_ROW_KEEP_DAYS);
    expect(r.removed).toBe(1);
    expect(w.s.txns.some((t) => t.id === 'cafe-old')).toBe(false);
    expect(w.s.txns.some((t) => t.id === 'cafe-new')).toBe(true);
  });

  it('a yearly bill seen once inside the window is still handled as today (its earlier payment, past the limit, is kept)', async () => {
    const w = await personaWith('sam', '2026-11-16', 0);
    const renewal = (id: string, date: string): Txn => ({ id, date, amount: -1299, description: 'NAMECHEAP DOMAIN RENEWAL', type: 'card' });
    w.s.txns.push(renewal('dom-1', addDays('2026-11-16', -425)), renewal('dom-2', addDays('2026-11-16', -60)));
    const yearly = (s: UserState) => recomputePlan(structuredClone(s), w.now).snapshot.analysis.obligations.find((o) => o.cadence === 'yearly' && /NAMECHEAP/.test(o.key));
    const before = yearly(w.s);
    expect(before?.nextDue).toBeDefined();
    const figuresBefore = figures(w.s, w.now);
    pruneBankRows(w.s, w.now, BANK_ROW_KEEP_DAYS);
    expect(w.s.txns.some((t) => t.id === 'dom-1')).toBe(true);
    expect(yearly(w.s)).toEqual(before);
    expect(figures(w.s, w.now)).toBe(figuresBefore);
  });

  it('FAIL-SAFE: a row whose day cannot be read, and a pending row, are never removed', async () => {
    const w = await personaWith('sam', '2026-11-16', 0);
    w.s.txns.push({ id: 'bad', date: 'someday' as never, amount: -100, description: 'X', type: 'card' },
      { id: 'pend', date: '2024-01-01', amount: -100, description: 'Y', type: 'card', pending: true });
    pruneBankRows(w.s, w.now, BANK_ROW_KEEP_DAYS);
    expect(w.s.txns.map((t) => t.id)).toEqual(expect.arrayContaining(['bad', 'pend']));
  });
});

// ---- S3.3 ------------------------------------------------------------------------------------------------------------------------------

const NOW = new Date('2026-11-16T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();

/** A record whose last text was `silentDays` ago, shaped by `kind`. */
async function person(store: ReturnType<typeof createStore>, kind: 'free_week_ended' | 'subscription_ended' | 'stopped' | 'paying' | 'free_week' | 'founder', silentDays: number, phone = '+447700900777') {
  const clock = createClock(ago(400));
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await onboardUser(deps, { name: 'Lee', phone, personaId: 'sam', consent: true });
  const s = store.require(userId);
  s.inbox = [{ id: 'in_x', userId, text: 'hi', at: ago(silentDays), channel: 'whatsapp' }];
  delete s.flags.lastInboundAt;
  delete s.flags.lastIMessageAt;
  const p = s.profile;
  p.joinedAt = ago(400);
  delete p.trialEndsAt;
  if (kind === 'free_week_ended') p.trialEndsAt = ago(Math.max(silentDays, 100));
  if (kind === 'subscription_ended') p.subscription = { subscriptionId: 'sub_1', status: 'canceled', currentPeriodEnd: ago(Math.max(silentDays, 100)), cancelAtPeriodEnd: false, eventAt: 1 };
  if (kind === 'stopped') { p.stopped = true; p.paused = true; p.stoppedAt = ago(silentDays); }
  if (kind === 'paying') p.subscription = { subscriptionId: 'sub_2', status: 'active', currentPeriodEnd: ago(-20), cancelAtPeriodEnd: false, eventAt: 1 };
  if (kind === 'free_week') p.trialEndsAt = ago(-3);
  if (kind === 'founder') { p.trialEndsAt = ago(200); setFounderList(founderListFrom([{ phone }])); }
  store.put(s);
  return userId;
}

describe('S3.3 lapsed people', () => {
  it.each(['free_week_ended', 'subscription_ended', 'stopped'] as const)('%s: removed at day 91 of silence, kept at day 89', async (kind) => {
    const store = createStore();
    const gone = await person(store, kind, 91, '+447700900701');
    const kept = await person(store, kind, 89, '+447700900702');
    const lines: string[] = [];
    const send = vi.fn();
    const r = await runRecordRetention({ store, log: (l) => lines.push(l) }, NOW, ON);
    expect(store.get(gone)).toBeUndefined();
    expect(store.get(kept)).toBeDefined();
    expect(r!.removed[kind]).toBe(1);
    expect(send).not.toHaveBeenCalled();
    expect(lines).toHaveLength(1); // one operator line per run, counts only
    expect(lines[0]).toMatch(/1 lapsed record\(s\) removed/);
    expect(lines[0]).not.toMatch(/\+44|Lee|u_/);
  });

  it('someone who sent STOP keeps their opt-out after the record goes (the hashed number and optedOutAt only)', async () => {
    const store = createStore();
    await person(store, 'stopped', 120, '+447700900703');
    await runRecordRetention({ store }, NOW, ON);
    expect(store.findByPhone('+447700900703')).toBeUndefined();
    expect(waitlistOptedOut(store, '+447700900703')).toBe(true);
    expect(Object.keys(waitlistEntry(store, '+447700900703')!)).toEqual(['optedOutAt']);
  });

  it('a paying person silent for a year is kept; a free-week person is kept; a founder is kept', async () => {
    const store = createStore();
    const paying = await person(store, 'paying', 365, '+447700900711');
    const week = await person(store, 'free_week', 100, '+447700900712');
    const founder = await person(store, 'founder', 300, '+447700900713');
    await runRecordRetention({ store }, NOW, ON);
    for (const id of [paying, week, founder]) expect(store.get(id)).toBeDefined();
    expect(lapsedVerdict(store.require(paying), NOW, 90)).toEqual({ lapsed: false, why: 'paying' });
    expect(lapsedVerdict(store.require(week), NOW, 90)).toEqual({ lapsed: false, why: 'free_week' });
    expect(lapsedVerdict(store.require(founder), NOW, 90)).toEqual({ lapsed: false, why: 'founder' });
  });

  it('FAIL-SAFE: an unreadable date, an unknown billing state, a payment in progress or a live pay link keep the record ("kept, unsure")', async () => {
    const store = createStore();
    const ids = [
      await person(store, 'free_week_ended', 120, '+447700900721'),
      await person(store, 'subscription_ended', 120, '+447700900722'),
      await person(store, 'subscription_ended', 120, '+447700900723'),
      await person(store, 'free_week_ended', 120, '+447700900724'),
      await person(store, 'subscription_ended', 120, '+447700900725'),
    ];
    store.require(ids[0]).inbox[0].at = 'garbled';
    (store.require(ids[1]).profile.subscription as { status: string }).status = 'paused_by_magic';
    store.require(ids[2]).profile.subscription!.status = 'incomplete';
    Object.assign(store.require(ids[3]).profile, { payToken: 'tok', payTokenAt: ago(2) });
    store.require(ids[4]).profile.subscription!.status = 'unpaid';
    const r = await runRecordRetention({ store }, NOW, ON);
    for (const id of ids) expect(store.get(id)).toBeDefined();
    expect(r!.keptUnsure).toBe(5);
  });

  it('the bank is revoked at the provider before the record goes', async () => {
    const store = createStore();
    const env = { BANK_TOKEN_KEY: 'b'.repeat(64) };
    const vault = createVault(env);
    const userId = await person(store, 'free_week_ended', 120, '+447700900731');
    const s = store.require(userId);
    s.bank = { provider: 'plaid' as BankProviderId, credential: vault.seal('access-sandbox-secret', userId), accounts: [], ownNames: [], status: 'ok' };
    store.put(s);
    const order: string[] = [];
    const revoke = vi.fn(async (token: string) => { order.push(store.get(userId) ? 'revoked while the record is there' : 'too late'); expect(token).toBe('access-sandbox-secret'); });
    const deps = { store, bank: { providers: { plaid: { revoke } } as never, vault } };
    await runRecordRetention(deps, NOW, ON);
    expect(order).toEqual(['revoked while the record is there']);
    expect(store.get(userId)).toBeUndefined();
  });

  it('a revoke failure still removes the record and writes one operator line about it', async () => {
    const store = createStore();
    const env = { BANK_TOKEN_KEY: 'c'.repeat(64) };
    const vault = createVault(env);
    const userId = await person(store, 'subscription_ended', 120, '+447700900741');
    const s = store.require(userId);
    s.bank = { provider: 'plaid' as BankProviderId, credential: vault.seal('access-sandbox-secret-2', userId), accounts: [], ownNames: [], status: 'ok' };
    store.put(s);
    const lines: string[] = [];
    const revoke = vi.fn(async () => { throw new Error('provider says no: access-sandbox-secret-2'); });
    const r = await runRecordRetention({ store, log: (l) => lines.push(l), bank: { providers: { plaid: { revoke } } as never, vault } }, NOW, ON);
    expect(store.get(userId)).toBeUndefined();
    expect(r!.revokeFailed).toBe(1);
    expect(lines.filter((l) => /did not work/.test(l))).toHaveLength(1);
    expect(lines.join('\n')).toMatch(/1 bank revoke\(s\) failed: remove Stash at the provider by hand/);
    expect(lines.join('\n')).not.toContain('access-sandbox-secret');
  });

  it('a person who texts while their bank is being revoked is kept', async () => {
    const store = createStore();
    const vault = createVault({ BANK_TOKEN_KEY: 'd'.repeat(64) });
    const userId = await person(store, 'free_week_ended', 120, '+447700900751');
    const s = store.require(userId);
    s.bank = { provider: 'plaid' as BankProviderId, credential: vault.seal('tok', userId), accounts: [], ownNames: [], status: 'ok' };
    store.put(s);
    const revoke = vi.fn(async () => { s.inbox.push({ id: 'in_new', userId, text: 'hello again', at: NOW.toISOString(), channel: 'whatsapp' }); });
    await runRecordRetention({ store, bank: { providers: { plaid: { revoke } } as never, vault } }, NOW, ON);
    expect(store.get(userId)).toBe(s);
  });

  it('the ticker hook runs at most once a day, at the earlier of its clock and the wall clock', async () => {
    const store = createStore();
    const gone = await person(store, 'stopped', 120, '+447700900761');
    const ahead = new Date(NOW.getTime() + 1000 * DAY); // a simulator clock far ahead never counts
    const early = await person(store, 'stopped', 50, '+447700900762');
    const first = await recordRetentionTick({ store }, ahead, ON, NOW.getTime());
    expect(first!.removed.stopped).toBe(1);
    expect(store.get(gone)).toBeUndefined();
    expect(store.get(early)).toBeDefined();
    expect(await recordRetentionTick({ store }, ahead, ON, NOW.getTime() + 60_000)).toBeNull();
    expect(await recordRetentionTick({ store }, ahead, ON, NOW.getTime() + DAY + 1)).not.toBeNull();
  });

  it('tickAll calls it (switch on) and leaves everything alone with it unset', async () => {
    const store = createStore();
    const userId = await person(store, 'stopped', 120, '+447700900771');
    const clock = createClock(NOW.toISOString());
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    await tickAll(deps, NOW);
    expect(store.get(userId)).toBeDefined();
    vi.stubEnv('RECORD_RETENTION', '1');
    await tickAll(deps, NOW);
    expect(store.get(userId)).toBeUndefined();
  });
});
