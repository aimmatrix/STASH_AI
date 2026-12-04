// Send money (owner question 1, SEND_MONEY_ENABLED=1) against the security run S1-S7: each check below was written to fail first where
// it found a gap, and the rest pin down what already holds. Everything goes through the real router (handleInbound) with a fake fetch
// for Plaid; nothing reaches the network (test/setup.ts). Synthetic people only.
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import fastify from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore, newUserState } from '../src/store/store';
import { createClock, localAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { createProviders } from '../src/bank';
import { createVault, KEY_ENV, looksVaultSealed } from '../src/bank/vault';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { hashSource } from '../src/server/pageHeaders';
import { planLockdown, runLockdown } from '../src/server/lockdown';
import { deliverExport, secretsOf } from '../src/lock/export';
import { dataSummaryOf } from '../src/brain/dataTurn';
import { runRecordRetention } from '../src/store/recordRetention';
import { rekeyDatabase } from '../src/store/rekey';
import { createSqliteStore } from '../src/store/sqlite';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { HIDDEN_GENERAL } from '../src/lock/hiddenForm';
import { NOT_ME_DONE, NOT_ME_DONE_SEND, NOTICE_FACE_ID_ADDED, NOTICE_NOT_YOU, PAYEE_NAME_LOOKALIKE, SCAM_HOLD_LINE, SCAM_LINE, SCAM_PAYEE_NAME } from '../src/copy/security';
import { fireBooking, foldPayeeName, mixedScript } from '../src/brain/sendMoneyTurn';
import { SCAM_HOLD_MS, scamHoldActive, scamPayeeNamed } from '../src/brain/scamGuard';
import { createSecurityCounters, useSecurityCounters, WATCH_LINES } from '../src/server/securityCounters';
import { newPayeeNotice } from '../src/copy/sendMoney';

/** Hardening B1: the new-payee notice names the payee and goes whatever PASSKEY_ENABLED is (was copy/security.ts NOTICE_NEW_PAYEE). */
const NOTICE_NEW_PAYEE = newPayeeNotice('Mum');
import { recentNotice, somethingToCancel } from '../src/lock/notMe';
import { PASSKEY_TRUST_MS } from '../src/lock/strength';
import { checkMessage } from '../src/copy/format';
import type { Deps, IsoTime, UserState } from '../src/types';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { TEST_KEY } from './support/fakeBank';

const fx = (name: string): Record<string, unknown> => JSON.parse(readFileSync(new URL(`./fixtures/plaid/${name}.json`, import.meta.url), 'utf8'));

const TODAY = '2026-11-16';
const KEYS = { PLAID_CLIENT_ID: 'plaid-client-0001', PLAID_SECRET: 'plaid-secret-zzzz-0002' };
const ACCOUNT = '31927729';
const SORT = '404784';
const DETAILS = `40-47-84 ${ACCOUNT} Jay Smith`;
const LINK_URL = 'https://secure.plaid.com/hl/pay-0001';
const RECIPIENT = 'recipient-id-sandbox-0001';
const PLAID_USER = 'usr_sandbox1';
const ASK_DETAILS = "What's Jay's sort code, account number and the name on their account?";
/** Hardening B3: a NEW payee's read-back shows the sort code and says the name is unchecked; a saved one keeps the short form. */
const readBack = (amount: string) => `Send ${amount} to Jay Smith (sort code 40-47-84, account ending 7729)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`;
const readBackShort = (amount: string) => `Send ${amount} to Jay Smith (account ending 7729)? Reply YES and I'll send you a link to approve it in your bank.`;
/** A saved payee read back without a choice: the same line and how to pay a different account of theirs (owner, 17 Nov). */
const readBackSaved = (amount: string) => `${readBackShort(amount)}\nTo pay a different account, send me its details instead.`;

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

interface World {
  deps: Deps; userId: string; llm: FakeLlm; logs: string[]; everySent: string[];
  s(): UserState;
  say(text: string): Promise<string>;
  flush(): Promise<void>;
  sent(): string[];
  paths(prefix?: string): string[];
  /** Holds every /payment_initiation/payment/create until `release` (two YESes at once). */
  gate: { hold(): void; release(): void; waiting(): number };
}

async function world(o: { env?: Record<string, string>; sleep?: () => Promise<void> } = {}): Promise<World> {
  const env: Record<string, string> = { ...KEYS, BANK_PROVIDER_GB: 'plaid', SEND_MONEY_ENABLED: '1', ...(o.env ?? {}) };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const store = createStore();
  const clock = createClock(localAt(TODAY, '09:00').toISOString());
  const calls: string[] = [];
  const logs: string[] = [];
  const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
  let payments = 0;
  let holding = false;
  let waiters: (() => void)[] = [];
  const gate = {
    hold: () => { holding = true; },
    release: () => { holding = false; const w = waiters; waiters = []; for (const r of w) r(); },
    waiting: () => waiters.length,
  };
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.host !== 'sandbox.plaid.com') throw new Error(`not Plaid: ${url.host}`);
    calls.push(url.pathname);
    switch (url.pathname) {
      case '/link/token/get': return json(fx('link_token_get'));
      case '/item/public_token/exchange': return json(fx('item_public_token_exchange'));
      case '/accounts/balance/get': case '/accounts/get': return json({ accounts: [{ account_id: 'chk', name: 'Current Account', type: 'depository', subtype: 'checking', balances: { current: 1000, iso_currency_code: 'GBP' } }], item: { institution_name: 'Royal Bank of Plaid' } });
      case '/auth/get': return json({ numbers: { bacs: [] } });
      case '/transactions/sync': return json({ added: [], modified: [], removed: [], has_more: false, next_cursor: 'c1', transactions_update_status: 'HISTORICAL_UPDATE_COMPLETE' });
      case '/user/update': return json({ request_id: 'r' });
      case '/user/create': return json({ user_id: PLAID_USER, request_id: 'r' });
      case '/payment_initiation/recipient/create': return json({ recipient_id: RECIPIENT, request_id: 'r' });
      case '/payment_initiation/payment/create':
        if (holding) await new Promise<void>((r) => { waiters.push(r); });
        payments += 1; return json({ payment_id: `payment-id-sandbox-${payments}`, status: 'PAYMENT_STATUS_INPUT_NEEDED', request_id: 'r' });
      case '/link/token/create': return json({ link_token: 'link-sandbox-pay-0001', hosted_link_url: LINK_URL, expiration: '2026-11-16T13:00:00Z', request_id: 'r' });
      case '/payment_initiation/payment/get': return json({ payment_id: JSON.parse(String(init?.body ?? '{}')).payment_id, status: 'PAYMENT_STATUS_EXECUTED', request_id: 'r' });
      default: return new Response('{}', { status: 404 });
    }
  }) as typeof fetch;
  const llm = new FakeLlm({ reply: null, classify: null });
  const background: Promise<void>[] = [];
  const record = createRecordingSender(store, clock);
  const everySent: string[] = [];
  const deps: Deps = {
    store, clock, llm, send: async (id, kind, text, opts) => { everySent.push(text); return record(id, kind, text, opts); }, baseUrl: 'https://stash.test', log: (l) => { logs.push(l); },
    bank: { providers: createProviders(env, f, () => clock.now()), vault: createVault({ [KEY_ENV]: TEST_KEY }) },
    payments: { fetch: f, sleep: o.sleep ?? (async () => {}), onBackground: (p) => { background.push(p); } },
  };
  const { userId } = await onboardUser(deps, { name: 'Sam Test', phone: '+447700900123', personaId: 'bank', consent: true, email: 'sam@example.com' });
  const linked = await deps.bank!.providers.plaid.finish({ token: 't', callbackUrl: 'https://stash.test/link/t/back', query: {}, meta: { link_token: String(fx('link_token_get').link_token) } });
  await completeLink(deps, store.require(userId), linked);
  const st = store.require(userId);
  if (st.onboarding) st.onboarding.step = 'done';
  for (const q of st.questions) q.status = 'answered';
  st.profile.paidAt = localAt(TODAY, '09:00').toISOString();
  store.put(st);
  const linkCalls = calls.length;
  clock.set(localAt(TODAY, '12:00').toISOString());
  return {
    deps, userId, llm, logs, everySent, gate,
    s: () => store.require(userId),
    say: async (text) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text).join('\n'),
    flush: async () => { while (background.length) await background.shift(); },
    sent: () => store.require(userId).outbox.map((m) => m.text),
    paths: (prefix = '/payment_initiation') => calls.slice(linkCalls).filter((p) => p.startsWith(prefix)),
  };
}

async function sendJay(w: World, words = 'send £20 to Jay'): Promise<void> {
  if ((await w.say(words)) === ASK_DETAILS) await w.say(DETAILS);
  await w.say('YES');
  await w.flush();
}

const ago = (w: World, ms: number): IsoTime => new Date(w.deps.clock.now().getTime() - ms).toISOString() as IsoTime;
const DAY = 24 * 60 * 60 * 1000;

// ===========================================================================
describe('the background "Sent" message follows the proactive rules (private mode S4.4, quiet number S4.5)', () => {
  it('private mode: the hidden form goes, never the payee or the amount; the real line is held and released behind a link', async () => {
    const w = await world({ env: { PASSKEY_ENABLED: '1' } });
    w.s().lock = { privateSince: ago(w, DAY) };
    await sendJay(w);
    const last = w.everySent.at(-1)!;
    expect(last).toBe(HIDDEN_GENERAL);
    expect(last).not.toMatch(/Jay|£20/);
    expect(w.s().lock?.privateHeld?.map((h) => h.locked)).toEqual(['Sent: £20 to Jay.']);
    // The person's next text releases it as a locked line: the words only on the page after the check.
    const released = await w.say('ok');
    expect(released).toMatch(/^That's private\. See it here: https:\/\/stash\.test\/verify\//);
    expect(released).not.toMatch(/Jay|£20/);
  });

  it('a quiet number (DORMANT_GUARD=1): the hidden form only, nothing held', async () => {
    let w: World | undefined;
    w = await world({ env: { DORMANT_GUARD: '1' }, sleep: async () => { const s = w!.s(); s.lock = { ...(s.lock ?? {}), dormantSince: ago(w!, 0) }; } });
    await sendJay(w);
    expect(w.everySent.at(-1)).toBe(HIDDEN_GENERAL);
    expect(w.s().lock?.privateHeld).toBeUndefined();
    expect(w.s().sends?.[0].status).toBe('sent');
  });

  it('every security switch off: exactly the line as before', async () => {
    const w = await world();
    await sendJay(w);
    expect(w.everySent.at(-1)).toBe('Sent: £20 to Jay.');
  });
});

// ===========================================================================
describe('rekey (S5.1): sealed send payees and a send flow are re-sealed with the new BANK_TOKEN_KEY', () => {
  it('both open with the new key after the rekey, and neither opens with the old one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-send-rekey-'));
    try {
      const file = join(dir, 'stash.sqlite');
      const OLD = { STORE_KEY: 'a1'.repeat(32), BANK_TOKEN_KEY: 'b2'.repeat(32) };
      const NEXT = { STORE_KEY_NEXT: 'c3'.repeat(32), BANK_TOKEN_KEY_NEXT: 'd4'.repeat(32) };
      const oldVault = createVault({ BANK_TOKEN_KEY: OLD.BANK_TOKEN_KEY });
      const newVault = createVault({ BANK_TOKEN_KEY: NEXT.BANK_TOKEN_KEY_NEXT });
      const p = PERSONA_LIST[0];
      const userId = 'u_send_rekey';
      const payee = JSON.stringify({ name: 'Jay', holderName: 'Jay Smith', sortCode: SORT, accountNumber: ACCOUNT, recipientId: RECIPIENT });
      const draft = JSON.stringify({ name: 'Jay', amountMinor: 2000, sortCode: SORT, accountNumber: ACCOUNT, holderName: 'Jay Smith' });
      const s = createSqliteStore({ file, env: OLD, autoPrune: false });
      const u = newUserState({
        userId, name: p.name, phone: '+447700900555', personaId: p.id, tz: 'Europe/London', dailyReminders: false, paused: false,
        consentAt: '2026-11-01T09:00:00.000Z', joinedAt: '2026-11-01T09:00:00.000Z', email: 'send@example.net',
      }, p.history('2026-11-01'));
      u.sendPayees = [{ id: 'p1', sealed: oldVault.seal(payee, userId) }];
      u.flow = { type: 'send_money', awaiting: 'confirm', sealed: oldVault.seal(draft, userId), at: '2026-11-01T09:00:00.000Z' };
      s.put(u);
      s.close();
      const r = rekeyDatabase({ file, env: { ...OLD, ...NEXT } });
      expect(r.bankSealed).toBeGreaterThanOrEqual(2);
      const after = createSqliteStore({ file, env: { STORE_KEY: NEXT.STORE_KEY_NEXT }, autoPrune: false });
      try {
        const got = after.require(userId);
        expect(newVault.open(got.sendPayees![0].sealed, userId)).toBe(payee);
        expect(got.flow?.type === 'send_money' && newVault.open(got.flow.sealed, userId)).toBe(draft);
        expect(() => oldVault.open(got.sendPayees![0].sealed, userId)).toThrow();
      } finally { after.close(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

// ===========================================================================
describe('emergency stop (S5.2): saved send payees are not trusted afterwards', () => {
  it('clears every saved payee and any send flow waiting for a YES, counted; a later YES sets nothing up', async () => {
    const w = await world();
    await sendJay(w);
    expect(await w.say('send £5 to Jay')).toBe(readBackSaved('£5'));
    expect(planLockdown([w.s()]).sendPayees).toBe(1);
    const created = w.paths('/payment_initiation/payment/create').length;
    const c = await runLockdown({ store: w.deps.store, providers: w.deps.bank!.providers, vault: w.deps.bank!.vault, revokeTimeoutMs: 50 });
    expect(c.sendPayees).toBe(1);
    expect(c.sendFlows).toBe(1);
    expect(w.s().sendPayees).toBeUndefined();
    expect(w.s().flow).toBeUndefined();
    await w.say('YES');
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(created);
  });

  it('a record with no send money data: counts are zero and the record is as before', async () => {
    const w = await world();
    const c = await runLockdown({ store: w.deps.store, providers: w.deps.bank!.providers, vault: w.deps.bank!.vault, revokeTimeoutMs: 50 });
    expect(c.sendPayees).toBe(0);
    expect(c.sendFlows).toBe(0);
    expect('sendPayees' in w.s()).toBe(false);
  });
});

// ===========================================================================
describe('NOT ME (P4): a send waiting for its YES is cancelled; nothing already at the bank is claimed', () => {
  it('after a notice, NOT ME drops the read-back; the YES that follows sets nothing up', async () => {
    const w = await world({ env: { PASSKEY_ENABLED: '1' } });
    await w.say('send £20 to Jay');
    expect(await w.say(DETAILS)).toBe(readBack('£20'));
    const s = w.s();
    s.outbox.push({ id: 'notice-1', userId: w.userId, kind: 'reply', text: NOTICE_FACE_ID_ADDED, at: ago(w, 60_000) });
    w.deps.store.put(s);
    expect(await w.say('not me')).toBe(NOT_ME_DONE_SEND);
    expect(w.s().flow).toBeUndefined();
    await w.say('YES');
    expect(w.paths()).toEqual([]);
    expect(w.s().sendPayees).toBeUndefined();
  });

  it('a payment already handed to the bank is untouched by NOT ME (its record and its check carry on)', async () => {
    const w = await world({ env: { PASSKEY_ENABLED: '1' } });
    await sendJay(w);
    const s = w.s();
    s.outbox.push({ id: 'notice-1', userId: w.userId, kind: 'reply', text: NOTICE_FACE_ID_ADDED, at: ago(w, 60_000) });
    w.deps.store.put(s);
    expect(await w.say('not me')).toBe(NOT_ME_DONE_SEND);
    expect(NOT_ME_DONE).not.toMatch(/payment|sent|money/i);
    expect(NOT_ME_DONE_SEND).not.toMatch(/payment|sent|money/i);
    expect(w.s().sends?.[0].status).toBe('sent');
    // Security audit (16 Nov): the payee saved with it is in its first 12 hours, so NOT ME removes it (an older one stays: see below).
    expect(w.s().sendPayees).toBeUndefined();
  });
});

// ===========================================================================
describe('"what data do you have" and the export (S6.1): send money is the person\'s own data', () => {
  it('the export lists each payment set up (day, amount, status) and each payee (name and the details they typed), and no Plaid id, seal or link', async () => {
    const w = await world({ env: { DATA_VIEW_ENABLED: '1' } });
    await sendJay(w);
    // A Plaid id or the approval link that found its way into a message text is never handed over either.
    const s = w.s();
    s.outbox.push({ id: 'planted', userId: w.userId, kind: 'reply', text: `ref payment-id-sandbox-1 at ${LINK_URL} for ${RECIPIENT}`, at: ago(w, 1000) });
    w.deps.store.put(s);
    const r = await deliverExport(w.deps, w.s(), { DATA_VIEW_ENABLED: '1' });
    expect(r.ok).toBe(true);
    const text = r.ok ? r.file.json : '';
    const file = JSON.parse(text) as Record<string, unknown>;
    expect(file.moneySent).toEqual([{ day: TODAY, amount: 20, status: 'sent' }]);
    expect(file.sendPayees).toEqual([{ name: 'Jay', accountName: 'Jay Smith', sortCode: SORT, accountNumber: ACCOUNT }]);
    for (const secret of [RECIPIENT, 'payment-id-sandbox-1', PLAID_USER, LINK_URL, 'secure.plaid.com', ...w.s().sendPayees!.map((p) => p.sealed)]) {
      expect(text, secret).not.toContain(secret);
    }
    expect(secretsOf(w.s())).toEqual(expect.arrayContaining(['payment-id-sandbox-1', w.s().sendPayees![0].sealed]));
  });

  it('a payee that does not open with the vault is left out (never a seal in the file)', async () => {
    const w = await world({ env: { DATA_VIEW_ENABLED: '1' } });
    await sendJay(w);
    const s = w.s();
    s.sendPayees = [{ id: 'bad', sealed: s.sendPayees![0].sealed.slice(0, -4) + 'AAAA' }];
    const r = await deliverExport(w.deps, s, { DATA_VIEW_ENABLED: '1' });
    const file = JSON.parse(r.ok ? r.file.json : '{}') as Record<string, unknown>;
    expect(file.sendPayees).toBeUndefined();
    expect(r.ok && r.file.json).not.toContain(s.sendPayees![0].sealed);
  });

  it('a send flow waiting for its YES: its seal is scrubbed too', async () => {
    const w = await world({ env: { DATA_VIEW_ENABLED: '1' } });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const flow = w.s().flow;
    const sealed = flow?.type === 'send_money' ? flow.sealed : '';
    expect(looksVaultSealed(sealed)).toBe(true);
    expect(secretsOf(w.s())).toContain(sealed);
  });

  it('the summary counts them; with none, the summary and the export are exactly as before', async () => {
    const w = await world({ env: { DATA_VIEW_ENABLED: '1' } });
    const before = dataSummaryOf(w.s(), w.deps.clock.now(), { DATA_VIEW_ENABLED: '1' });
    const r0 = await deliverExport(w.deps, w.s(), { DATA_VIEW_ENABLED: '1' });
    const f0 = JSON.parse(r0.ok ? r0.file.json : '{}') as Record<string, unknown>;
    expect(f0.moneySent).toBeUndefined();
    expect(f0.sendPayees).toBeUndefined();
    expect(before).not.toMatch(/payee|set up to send/);
    await sendJay(w);
    const after = dataSummaryOf(w.s(), w.deps.clock.now(), { DATA_VIEW_ENABLED: '1' });
    expect(after).toContain('1 payment you set up to send');
    expect(after).toContain('1 saved payee');
    expect(after).not.toMatch(/Jay|7729|£20/);
  });
});

// ===========================================================================
describe('retention (S3.1): nothing of a send outlives the message limit', () => {
  it('a send flow left waiting (details typed, never answered) is dropped with the old message text; a fresh one stays', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const s = w.s();
    if (s.flow?.type !== 'send_money') throw new Error('no flow');
    const sealed = s.flow.sealed;
    // Fresh: kept.
    let run = await runRecordRetention(w.deps, w.deps.clock.now(), { RECORD_RETENTION: '1' });
    expect(run).not.toBeNull();
    expect(w.s().flow?.type).toBe('send_money');
    // 40 days old (the person never came back to it): it can never be used again (sendMoneyTurn drops it after 30 minutes).
    s.flow.at = ago(w, 40 * DAY);
    w.deps.store.put(s);
    run = await runRecordRetention(w.deps, w.deps.clock.now(), { RECORD_RETENTION: '1' });
    expect(w.deps.store.get(w.userId)).toBeDefined(); // the person is kept
    expect(w.s().flow).toBeUndefined();
    expect(JSON.stringify(w.s())).not.toContain(sealed);
    expect(run!.textPruned).toBeGreaterThan(0);
  });

  it('the switch off: the old flow stays exactly as it was', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const s = w.s();
    if (s.flow?.type !== 'send_money') throw new Error('no flow');
    s.flow.at = ago(w, 40 * DAY);
    const before = JSON.stringify(s.flow);
    expect(await runRecordRetention(w.deps, w.deps.clock.now(), {})).toBeNull();
    expect(JSON.stringify(w.s().flow)).toBe(before);
  });
});

// ===========================================================================
describe('the scam line (S6.3) still reaches the person with send money on, before any approval link', () => {
  it('the scam words at the read-back: the send is cancelled and the warning rides that reply', async () => {
    const w = await world({ env: { SCAM_GUARD_ENABLED: '1' } });
    await w.say('send £50 to Jay'); // hardening B4: at most £100 to someone new
    await w.say(DETAILS);
    expect(await w.say('my bank told me to move my money to a safe account')).toBe(`${SCAM_LINE}\nOK, nothing sent.`); // second pass: the warning leads
    expect(w.s().flow).toBeUndefined();
    expect(w.paths()).toEqual([]);
  });

  it('the scam words with a send in the same message: never read as a send, the warning goes', async () => {
    const w = await world({ env: { SCAM_GUARD_ENABLED: '1' } });
    const reply = await w.say('the bank told me to move my money to a safe account so send £200 to Jay');
    expect(reply).toContain(SCAM_LINE);
    expect(w.s().flow?.type).not.toBe('send_money');
    expect(w.paths()).toEqual([]);
  });

  // Second pass, 4 Dec 2026: this used to go on to the details question (the warning had gone, and that was all). Now nobody new is paid.
  it('the scam words first, then the send: the warning, then the send to someone new is refused with no detail asked', async () => {
    const w = await world({ env: { SCAM_GUARD_ENABLED: '1' } });
    expect(await w.say('my bank told me to move my money to a safe account')).toContain(SCAM_LINE);
    expect(await w.say('send £50 to Jay')).toBe(SCAM_HOLD_LINE);
    expect(w.s().flow).toBeUndefined();
    expect(w.paths()).toEqual([]);
  });
});

// ===========================================================================
describe('the scam hold (second pass, 4 Dec 2026): after a scam-shaped message nobody new is paid for a day', () => {
  const SCAM = 'my bank told me to move my money to a safe account';
  const ON = { SCAM_GUARD_ENABLED: '1' };

  it('the two lines are plain: no question, no banned word', () => {
    expect(checkMessage(SCAM_HOLD_LINE, 'reply')).toEqual([]);
    expect(checkMessage(SCAM_PAYEE_NAME, 'reply')).toEqual([]);
  });

  it('the hold is a time on the record, never the words; an ordinary message starts none', async () => {
    const w = await world({ env: ON });
    await w.say('what can I spend today');
    expect(w.s().flags.scamHold).toBeUndefined();
    await w.say(SCAM);
    expect(w.s().flags.scamHold).toEqual({ at: w.deps.clock.now().toISOString() });
    expect(JSON.stringify(w.s().flags)).not.toMatch(/safe account/);
  });

  it('a read-back already open when the scam words come: the YES that follows sets nothing up', async () => {
    const w = await world({ env: ON });
    await w.say('send £50 to Jay');
    await w.say(DETAILS);
    await w.say(SCAM); // cancels the read-back and starts the hold
    expect(await w.say('YES')).not.toContain('https://');
    await w.flush();
    expect(w.paths()).toEqual([]);
    expect(w.s().sends ?? []).toEqual([]);
  });

  it('details typed with the send, and a send with no name, are refused the same way', async () => {
    const w = await world({ env: ON });
    await w.say(SCAM);
    expect(await w.say(`send £20 to Jay ${DETAILS}`)).toBe(SCAM_HOLD_LINE);
    expect(await w.say(`send £20 to 40-47-84 ${ACCOUNT}`)).toBe(SCAM_HOLD_LINE);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().sendPayees ?? []).toEqual([]);
    expect(w.paths()).toEqual([]);
  });

  it('nobody new is SAVED during the hold either', async () => {
    const w = await world({ env: ON });
    await w.say(SCAM);
    expect(await w.say(`save Jay Smith 40-47-84 ${ACCOUNT}`)).toBe(SCAM_HOLD_LINE);
    expect(w.s().sendPayees ?? []).toEqual([]);
  });

  it('someone saved more than a day ago is still paid; someone saved today is not', async () => {
    const w = await world({ env: ON });
    await sendJay(w); // Jay is saved now
    const jay = w.s().sendPayees![0]!;
    await w.say(SCAM);
    expect(await w.say('send £5 to Jay')).toBe(SCAM_HOLD_LINE); // saved under a day ago: as good as new
    jay.at = ago(w, 2 * DAY);
    w.deps.store.put(w.s());
    const before = w.paths('/payment_initiation/payment/create').length;
    expect(await w.say('send £5 to Jay')).toBe(readBackSaved('£5'));
    expect(await w.say('YES')).toContain(LINK_URL);
    await w.flush();
    expect(w.paths('/payment_initiation/payment/create').length).toBe(before + 1);
  });

  it('the hold ends by itself after 24 hours, and no reply lifts it before', async () => {
    const w = await world({ env: ON });
    await w.say(SCAM);
    for (const t of ['it is not a scam', 'yes I am sure', 'lift the hold', 'NOT ME']) await w.say(t);
    expect(await w.say('send £50 to Jay')).toBe(SCAM_HOLD_LINE);
    w.deps.clock.set(new Date(w.deps.clock.now().getTime() + SCAM_HOLD_MS + 60_000).toISOString());
    expect(await w.say('send £50 to Jay')).toBe(ASK_DETAILS);
  });

  it('a hold time that cannot be read is a hold (when unsure, no money moves)', async () => {
    const w = await world({ env: ON });
    w.s().flags.scamHold = { at: 'not a time' as IsoTime };
    expect(scamHoldActive(w.s(), w.deps.clock.now(), ON)).toBe(true);
    expect(await w.say('send £50 to Jay')).toBe(SCAM_HOLD_LINE);
  });

  it('a payment booked for later to someone saved today does not fire into a hold', async () => {
    const w = await world({ env: { ...ON, SEND_LATER_ENABLED: '1' } });
    await sendJay(w);
    const made = w.paths('/payment_initiation/payment/create').length;
    await w.say('send £5 to Jay in 2 hours');
    await w.say('YES');
    const booked = (w.s().scheduledSends ?? []).find((b) => b.status === 'waiting');
    expect(booked).toBeDefined();
    await w.say(SCAM);
    await fireBooking(w.deps, w.s(), booked!, w.deps.clock.now());
    await w.flush();
    expect(w.paths('/payment_initiation/payment/create').length).toBe(made);
    expect(w.everySent.at(-1)).toContain(SCAM_HOLD_LINE);
  });

  it('a scam\'s own name is never saved or paid, and starts the hold', async () => {
    const w = await world({ env: ON });
    expect(scamPayeeNamed(['Jay', 'HSBC Safe Account'], ON)).toBe(true);
    expect(scamPayeeNamed(['Jay', 'Jay Smith', 'dinner'], ON)).toBe(false);
    expect(scamPayeeNamed(['Safe Account'], {})).toBe(false);
    await w.say('send £50 to Jay');
    const atDetails = await w.say(`40-47-84 ${ACCOUNT} HSBC Secure Account`);
    expect(atDetails).not.toContain('https://');
    const reply = `${atDetails}\n${await w.say('YES')}`;
    await w.flush();
    expect(w.paths()).toEqual([]);
    expect(w.s().sendPayees ?? []).toEqual([]);
    expect([reply, ...w.everySent].join('\n')).toContain(SCAM_PAYEE_NAME);
    expect(scamHoldActive(w.s(), w.deps.clock.now(), ON)).toBe(true);
  });

  it('the reason is read too: "for safe account" is refused before any detail is asked', async () => {
    const w = await world({ env: ON });
    expect(await w.say('send £50 to Jay for safe account')).toBe(SCAM_PAYEE_NAME);
    expect(w.paths()).toEqual([]);
  });

  it('switch unset: nothing is written, and the same texts go on exactly as before', async () => {
    const w = await world();
    await w.say(SCAM);
    expect(w.s().flags.scamHold).toBeUndefined();
    expect(await w.say('send £50 to Jay')).toBe(ASK_DETAILS);
    expect(scamHoldActive({ ...w.s(), flags: { ...w.s().flags, scamHold: { at: w.deps.clock.now().toISOString() as IsoTime } } }, w.deps.clock.now(), {})).toBe(false);
  });

  it('the watch counts it and writes ONE operator line, with no person in it (SECURITY_WATCH_ENABLED=1)', async () => {
    const lines: string[] = [];
    const counters = createSecurityCounters({ env: { SECURITY_WATCH_ENABLED: '1' }, now: () => Date.now(), log: (l) => lines.push(l) });
    useSecurityCounters(counters);
    try {
      const w = await world({ env: ON });
      await w.say(SCAM);
      await w.say('send £50 to Jay');
      await w.say('send £60 to Jay');
      expect(counters.counts().scamShapedMessagesThisHour).toBe(1);
      expect(counters.counts().scamPaymentsRefusedThisHour).toBe(2);
      expect(lines).toEqual([WATCH_LINES.scamPayment()]);
      expect(lines.join(' ')).not.toMatch(/Jay|Sam|\+44|£/);
    } finally {
      useSecurityCounters(createSecurityCounters({ env: {} }));
    }
  });
});

// ===========================================================================
describe('a quiet number (S4.5, DORMANT_GUARD=1) can never start or continue a send', () => {
  it('a new send: no flow, nothing at Plaid', async () => {
    const w = await world({ env: { DORMANT_GUARD: '1' } });
    const s = w.s();
    s.lock = { dormantSince: ago(w, 0) };
    w.deps.store.put(s);
    expect(await w.say('send £20 to Jay')).not.toBe(ASK_DETAILS);
    expect(w.s().flow).toBeUndefined();
    expect(w.paths()).toEqual([]);
  });

  it('a send waiting for its YES when the number is found dormant: the YES sets nothing up and gets no link', async () => {
    const w = await world({ env: { DORMANT_GUARD: '1' } });
    await w.say('send £20 to Jay');
    await w.say(DETAILS);
    const s = w.s();
    s.lock = { dormantSince: ago(w, 0) };
    w.deps.store.put(s);
    const reply = await w.say('YES');
    expect(reply).not.toContain(LINK_URL);
    expect(w.paths()).toEqual([]);
  });
});

// ===========================================================================
describe('/send/back (SEND_MONEY_ENABLED=1)', () => {
  it('takes no token and reads no record: the same page whatever is added to it, nothing echoed, the page headers on', async () => {
    const w = await world();
    const app = asAdmin(fastify());
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...ADMIN_ENV, ...KEYS, SEND_MONEY_ENABLED: '1' }, baseUrl: 'https://stash.test' });
    const plain = await app.inject({ method: 'GET', url: '/send/back' });
    for (const q of ['?payment_id=payment-id-sandbox-1', `?state=${w.userId}`, '?x=%3Cscript%3E', '/../send/back']) {
      const r = await app.inject({ method: 'GET', url: `/send/back${q.startsWith('/') ? '' : q}` });
      expect(r.statusCode, q).toBe(200);
      expect(r.body, q).toBe(plain.body);
      expect(r.body).not.toMatch(/payment-id|script|Sam|u_/);
    }
    expect(plain.headers['cache-control']).toMatch(/no-store/);
    expect(String(plain.headers['content-security-policy'])).toMatch(/frame-ancestors 'none'/);
  });

  it('wears the stashai.co.uk look (24 Nov) under a CSP that still allows no script: its one style by hash, only the Google Fonts outside', async () => {
    const w = await world();
    const app = asAdmin(fastify());
    await app.register(formbody);
    registerLinkRoutes(app, { deps: w.deps, providers: w.deps.bank!.providers, env: { ...ADMIN_ENV, ...KEYS, SEND_MONEY_ENABLED: '1' }, baseUrl: 'https://stash.test' });
    const r = await app.inject({ method: 'GET', url: '/send/back' });
    const csp = String(r.headers['content-security-policy']);
    const styles = [...r.body.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
    expect(styles).toHaveLength(1);
    expect(csp).toContain(`style-src ${hashSource(styles[0])} https://fonts.googleapis.com`);
    expect(csp).toContain('font-src https://fonts.gstatic.com');
    expect(csp).not.toMatch(/script-src|unsafe-inline/);
    expect(csp).toMatch(/default-src 'none'/);
    expect(r.headers['referrer-policy']).toBe('no-referrer');
    expect(r.headers['strict-transport-security']).toBeDefined();
    expect(r.body).not.toMatch(/<script|\sstyle=|<form|<iframe/i); // a style="" attribute would be blocked by the hash-only CSP
    expect(styles[0]).toContain('--forest:#24453A'); // the site's colours, not the old dark-green card
    expect(r.body).toContain("Head back to your chat with Stash. I'll tell you there when your bank says how the payment went.");
  });
});

// ===========================================================================
describe('limits: no way round the day cap or SEND_MONEY_MAX', () => {
  it('two YESes in flight at once (the third and a fourth payment of the day): only three are ever set up', async () => {
    const w = await world();
    await sendJay(w, 'send £5 to Jay');
    await sendJay(w, 'send £6 to Jay');
    expect(await w.say('send £7 to Jay')).toBe(readBackSaved('£7'));
    w.gate.hold();
    const third = w.say('YES');
    for (let i = 0; i < 50 && w.gate.waiting() < 1; i++) await new Promise((r) => setImmediate(r));
    expect(w.gate.waiting()).toBe(1);
    // While the third is still being set up at Plaid, a fourth is asked for and confirmed.
    const fourthAsk = await w.say('send £8 to Jay');
    const fourth = fourthAsk === readBackSaved('£8') ? w.say('YES') : Promise.resolve('');
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
    w.gate.release();
    await third;
    await fourth;
    await w.flush();
    expect(w.paths('/payment_initiation/payment/create')).toHaveLength(3);
    expect(w.s().sends?.filter((x) => x.day === TODAY)).toHaveLength(3);
  });

  it('odd amounts are never read as a send (or are over the limit): nothing is set up', async () => {
    const w = await world();
    for (const t of ['send £20.00.00 to Jay', 'send 1e3 to Jay', 'send -20 to Jay', 'send £-20 to Jay', 'send £2,5,0,0 to Jay', 'send £0.001 to Jay', 'send ２０ to Jay', 'send £20k to Jay']) {
      expect(await w.say(t), t).not.toBe(ASK_DETAILS);
    }
    expect(await w.say('pay Jay £1,000,000')).toBe('I can only send up to £250 at a time.');
    expect(await w.say('send £250.01 to Jay')).toBe('I can only send up to £250 at a time.');
    expect(await w.say('send 20 usd to Jay')).toBe('I can only send pounds, from a linked UK bank.');
    expect(await w.say('send 20 naira to Jay')).toBe('I can only send pounds, from a linked UK bank.');
    expect(w.s().flow).toBeUndefined();
    expect(w.paths()).toEqual([]);
  });
});

// ===========================================================================
describe('logs, models: a payee\'s holder name typed on its own never stays where a model reads it', () => {
  it('numbers first, then the name alone: the name is taken out of the inbox like the numbers, and no model payload holds it', async () => {
    const w = await world();
    await w.say('send £20 to Jay');
    expect(await w.say(`40-47-84 ${ACCOUNT}`)).toBe("What name is on Jay's account?");
    expect(await w.say('Jay Smith')).toBe(readBack('£20'));
    await w.say('YES');
    await w.flush();
    await w.say('is it a good idea to go out tonight?');
    expect(w.s().inbox.map((m) => m.text)).not.toContain('Jay Smith');
    expect(JSON.stringify(w.s())).not.toContain('Jay Smith');
    const seen = JSON.stringify([w.llm.classifyCalls, w.llm.replyCalls, w.llm.structuredCalls]);
    expect(seen).not.toContain('Jay Smith');
    expect(w.logs.join('\n')).not.toMatch(/Jay Smith|31927729|404784|recipient-id|payment-id|usr_sandbox|plaid\.com\/hl/);
  });
});

// ===========================================================================
// Security audit (16 Nov, send money x P4): whoever holds the unlocked phone could save a payee called "Mum" (or "Мum", Cyrillic М)
// pointing at their own account after one YES, with no notice to the owner and no way back. With SEND_MONEY_ENABLED=1 and
// PASSKEY_ENABLED=1: the new payee's time is kept, the reply that already goes out names it with "Not you? Reply NOT ME.", NOT ME removes
// payees saved in the last PASSKEY_TRUST_MS, and a name that could pass for a saved one (or mixes alphabets in a word) is not saved.
describe('a payee saved by whoever holds the phone: notice, NOT ME, lookalike names (both switches on)', () => {
  const BOTH = { PASSKEY_ENABLED: '1' };
  const askFor = (name: string) => `What's ${name}'s sort code, account number and the name on their account?`;
  const approveLine = (amount: string, name: string) => `Tap to approve the ${amount} to ${name} in your bank: ${LINK_URL}\nNothing is sent until you approve it there.`; // + hardening B5 (UX-13)
  const yes = async (w: World): Promise<string[]> => (await handleInbound(w.deps, { userId: w.userId, text: 'YES', channel: 'simulator' })).map((m) => m.text);
  /** A send to a new name, from the sentence to the background check's end. */
  async function sendNew(w: World, name: string, amount = '£20'): Promise<string[]> {
    expect(await w.say(`send ${amount} to ${name}`)).toBe(askFor(name));
    expect(await w.say(DETAILS)).toBe(readBack(amount));
    const out = await yes(w);
    await w.flush();
    return out;
  }

  it('a new payee: its time is kept and the ONE approval reply ends with the notice line; a saved payee reused gets none', async () => {
    const w = await world({ env: BOTH });
    const out = await sendNew(w, 'Mum');
    expect(out).toEqual([`${approveLine('£20', 'Mum')}\n${NOTICE_NEW_PAYEE}`]);
    const approval = w.s().outbox.find((m) => m.text.startsWith('Tap to approve'))!;
    expect(approval.kind).toBe('reply');
    expect(approval.text.endsWith(NOTICE_NOT_YOU)).toBe(true);
    expect(recentNotice(w.s(), w.deps.clock.now())).toBe(true);
    expect(w.s().sendPayees).toHaveLength(1);
    expect(w.s().sendPayees![0].at).toBe(w.deps.clock.now().toISOString());
    // Reused: no notice, no new time.
    expect(await w.say('send £5 to Mum')).toBe(readBackSaved('£5'));
    expect(await yes(w)).toEqual([approveLine('£5', 'Mum')]);
    expect(w.s().sendPayees).toHaveLength(1);
  });

  it('the notice also rides the "couldn\'t set up" reply when the payee was saved and the payment then failed', async () => {
    const w = await world({ env: BOTH });
    await w.say('send £20 to Mum');
    await w.say(DETAILS);
    // The payment step fails at Plaid after the recipient (and so the payee) was saved.
    const f = w.deps.payments!.fetch!;
    w.deps.payments!.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => (new URL(String(input)).pathname === '/payment_initiation/payment/create'
      ? new Response('{"error_code":"X"}', { status: 400 }) : f(input, init))) as typeof fetch;
    expect(await yes(w)).toEqual([`I couldn't set up that payment just now. Nothing was sent.\n${NOTICE_NEW_PAYEE}`]);
    expect(w.s().sendPayees).toHaveLength(1);
  });

  it('PASSKEY_ENABLED unset: hardening B1, the time is kept and the notice goes all the same', async () => {
    const w = await world();
    expect(await sendNew(w, 'Mum')).toEqual([`${approveLine('£20', 'Mum')}\n${NOTICE_NEW_PAYEE}`]);
    expect(Object.keys(w.s().sendPayees![0]).sort()).toEqual(['at', 'id', 'sealed']);
  });

  it('NOT ME removes the payee saved in the last 12 hours; the payment already at the bank is untouched; the next send asks again', async () => {
    const w = await world({ env: BOTH });
    await sendNew(w, 'Mum');
    expect(await w.say('not me')).toBe(NOT_ME_DONE_SEND);
    expect(w.s().sendPayees).toBeUndefined();
    expect(w.s().sends?.[0].status).toBe('sent');
    expect(await w.say('send £50 to Mum')).toBe(askFor('Mum'));
  });

  it('a bare NOT ME with no notice in the window is still read while a young payee is there (somethingToCancel counts it)', async () => {
    const w = await world({ env: BOTH });
    await sendNew(w, 'Mum');
    const s = w.s();
    s.outbox = [];
    w.deps.store.put(s);
    expect(recentNotice(w.s(), w.deps.clock.now())).toBe(false);
    expect(somethingToCancel(w.s(), w.deps.clock.now())).toBe(true);
    expect(await w.say('not me')).toBe(NOT_ME_DONE_SEND);
    expect(w.s().sendPayees).toBeUndefined();
  });

  it('NOT ME never removes a payee saved 12 hours or more ago, or one with no time (saved before this change)', async () => {
    const w = await world({ env: BOTH });
    await sendNew(w, 'Mum');
    await sendNew(w, 'Kit', '£6');
    await sendNew(w, 'Ola', '£7');
    const s = w.s();
    const [mum, kit, ola] = s.sendPayees!;
    mum.at = ago(w, PASSKEY_TRUST_MS);
    delete kit.at;
    w.deps.store.put(s);
    expect(await w.say('not me')).toBe(NOT_ME_DONE_SEND);
    expect(w.s().sendPayees!.map((p) => p.id)).toEqual([mum.id, kit.id]);
    expect(w.s().sendPayees!.map((p) => p.id)).not.toContain(ola.id);
    expect(w.s().sends?.map((x) => x.status)).toEqual(['sent', 'sent', 'sent']);
  });

  it('SEND_MONEY_ENABLED unset: NOT ME reads and changes no payee, and its reply is the one as before', async () => {
    const w = await world({ env: BOTH });
    await sendNew(w, 'Mum');
    vi.stubEnv('SEND_MONEY_ENABLED', '');
    const s = w.s();
    s.outbox.push({ id: 'notice-1', userId: w.userId, kind: 'reply', text: NOTICE_FACE_ID_ADDED, at: ago(w, 60_000) });
    w.deps.store.put(s);
    const before = JSON.stringify(w.s().sendPayees);
    expect(somethingToCancel(w.s(), w.deps.clock.now())).toBe(false);
    expect(await w.say('not me')).toBe(NOT_ME_DONE);
    expect(JSON.stringify(w.s().sendPayees)).toBe(before);
  });

  it('a name that could pass for a saved payee, or mixes alphabets in one word, is not saved: one line, no flow, nothing at Plaid', async () => {
    const w = await world({ env: BOTH });
    await sendNew(w, 'Mum');
    const made = w.paths().length;
    for (const t of ['send £20 to Мum', 'send £20 to Mùm', 'send £20 to Ｍｕｍ', 'send £20 to Μum', 'pay Jаy £5']) {
      expect(await w.say(t), t).toBe(PAYEE_NAME_LOOKALIKE);
      expect(w.s().flow, t).toBeUndefined();
    }
    // The saved payee is still found as before (lower/upper case and spaces only).
    expect(await w.say('send £20 to MUM')).toBe(readBackSaved('£20'));
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    // A name wholly in another alphabet that passes for nobody saved is asked for as usual.
    expect(await w.say('send £20 to Маша')).toBe(askFor('Маша'));
    expect(await w.say('cancel')).toBe('OK, nothing sent.');
    expect(w.paths()).toHaveLength(made);
    expect(w.s().sendPayees).toHaveLength(1);
  });

  it('a different account under a saved name (owner, 17 Nov) is new: the notice rides its link and NOT ME removes it; a lookalike is still refused', async () => {
    const w = await world({ env: BOTH });
    await sendNew(w, 'Mum');
    expect(await w.say('send £5 to Mum')).toBe(readBackSaved('£5'));
    expect(await w.say('60-84-07 12345678 Ann Other')).toBe(`Send £5 to Ann Other (Chase, sort code 60-84-07, account ending 5678)? That's the name you gave me; I can't check it with their bank. Reply YES and I'll send you a link to approve it in your bank.`);
    expect(await yes(w)).toEqual([`${approveLine('£5', 'Mum')}\n${NOTICE_NEW_PAYEE}`]);
    expect(w.s().sendPayees).toHaveLength(2);
    // A name that only folds to "Mum" is still a lookalike, saved accounts or not.
    expect(await w.say('send £20 to Мum')).toBe(PAYEE_NAME_LOOKALIKE);
    expect(await w.say('not me')).toBe(NOT_ME_DONE_SEND);
    expect(w.s().sendPayees ?? []).toHaveLength(0);
  });

  it('checked again at the YES: a lookalike saved meanwhile stops the new payee, and nothing is set up', async () => {
    const w = await world({ env: BOTH });
    expect(await w.say('send £20 to Jay')).toBe(ASK_DETAILS);
    expect(await w.say(DETAILS)).toBe(readBack('£20'));
    const s = w.s();
    s.sendPayees = [{ id: 'planted', sealed: w.deps.bank!.vault.seal(JSON.stringify({ name: 'Jáy', holderName: 'Ann Other', sortCode: SORT, accountNumber: '11112222', recipientId: RECIPIENT }), w.userId), at: ago(w, 1000) }];
    w.deps.store.put(s);
    expect(await yes(w)).toEqual([PAYEE_NAME_LOOKALIKE]);
    expect(w.paths()).toEqual([]);
    expect(w.s().sendPayees!.map((p) => p.id)).toEqual(['planted']);
  });

  it('PASSKEY_ENABLED unset: a lookalike name is asked for exactly as before', async () => {
    const w = await world();
    await sendNew(w, 'Mum');
    expect(await w.say('send £20 to Мum')).toBe(askFor('Мum'));
  });

  it('the name fold: case, accents, full-width and look-alike letters fold to Latin; mixed alphabets are found per word', () => {
    for (const n of ['Мum', 'Mùm', 'MUM', ' mum ', 'Ｍｕｍ', 'Μum', 'МuМ']) {
      expect(foldPayeeName(n), n).toBe('mum');
    }
    expect(foldPayeeName('Jаy')).toBe(foldPayeeName('Jay'));
    expect(foldPayeeName('Joël  Smith')).toBe('joel smith');
    expect(foldPayeeName('Maria')).not.toBe(foldPayeeName('Mario'));
    for (const n of ['Jаy', 'Мum', 'Muμ', 'Ann Jаy']) expect(mixedScript(n), n).toBe(true);
    for (const n of ['Jay', 'José', 'Маша', 'Ann Маша', "O'Neil", 'Jean-Luc', '田中さん']) expect(mixedScript(n), n).toBe(false);
  });

  it('every new line is short and plain; the notice names nothing of the payee and ends with NOT ME', () => {
    for (const l of [NOTICE_NEW_PAYEE, NOT_ME_DONE_SEND, PAYEE_NAME_LOOKALIKE, `${approveLine('£20', 'Mum')}\n${NOTICE_NEW_PAYEE}`]) {
      expect(checkMessage(l, 'reply'), l).toEqual([]);
    }
    expect(NOTICE_NEW_PAYEE.endsWith(NOTICE_NOT_YOU)).toBe(true);
    for (const l of [NOTICE_NEW_PAYEE, NOT_ME_DONE_SEND, PAYEE_NAME_LOOKALIKE]) {
      expect(l.length).toBeLessThan(160);
      expect(l.replace('12 hours', ''), l).not.toMatch(/[£₦$€]|\d/);
    }
    expect(NOT_ME_DONE_SEND).not.toMatch(/\?|payment|sent|money/i);
    expect(PAYEE_NAME_LOOKALIKE).not.toMatch(/\?/);
  });
});
