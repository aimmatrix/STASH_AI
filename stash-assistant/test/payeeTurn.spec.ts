// Task 11.2: "how to pay me" (bank details and pay links) through the real router (brain/router.ts -> brain/payeeTurn.ts), the
// masked read-back, the bank's own account offered first, the save-without-query rule for pay links, and every sink the details must
// never reach (a prompt, a log line, an analytics event, the guard log). SPLIT_ENABLED=1 unless a test says otherwise.
// Demo persona Sam (no linked bank unless a test gives one), Monday 9 Nov 2026 at noon London.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { createOpenAiClient } from '../src/brain/openai';
import { afterSplitSaved, splitSavedMessages } from '../src/brain/splitTurn';
import {
  askWaiting, detailsLike, parsePayee, payeeAsk, payeeOn, payeeTurn, PAYEE_ASK_KEY, PAYEE_FLOW_MS, PAYEE_TRIES, spendish, strictDetails,
} from '../src/brain/payeeTurn';
import * as copy from '../src/copy/payee';
import { payLinkFor, payLinkToSave } from '../src/split/rails';
import { buildSplitView } from '../src/split/page';
import { bankStateFrom, payeeOfferFrom } from '../src/bank/state';
import { tlOwnDetails } from '../src/bank/truelayer';
import { monoOwnDetails } from '../src/bank/mono';
import { createVault } from '../src/bank/vault';
import type { LinkedBank } from '../src/bank/types';
import { signUp } from './support/signUp';
import type { Deps, LlmClient, OutboundMessage, SplitBill, UserState } from '../src/types';

const MON = '2026-11-09';
const BASE = 'https://stash.example';
/** Not a secret: a throwaway key for tests (the same one test/support/fakeBank.ts uses). */
const TEST_KEY = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';

// Markers: if any of these turns up in a sink, a detail leaked.
const SORT = '40-11-62';
const SORT_DIGITS = '401162';
const ACC = '87654321';
const NAME = 'Zebedee Quartermain';
const NUBAN = '0198765432';
const HANDLE = 'zqhandle';
const MARKERS = [SORT, SORT_DIGITS, '40 11 62', ACC, NAME, 'Zebedee', 'Quartermain', NUBAN, HANDLE];
const GB_DETAILS = `${NAME} ${SORT} ${ACC}`;
/** Run 8 (task 17.2, owner question 149): the read-back shows the account name as typed beside the last four digits (it was the last four only). */
const READ_BACK_4321 = `Got it: ${NAME}, account ending 4321. Put it on your split pages?`;

afterEach(() => vi.unstubAllEnvs());

async function world(o: { flag?: string | null; llm?: LlmClient | null; deps?: Partial<Deps> } = {}) {
  vi.unstubAllEnvs();
  if (o.flag !== null) vi.stubEnv('SPLIT_ENABLED', o.flag ?? '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const logLines: string[] = [];
  const guardEntries: unknown[] = [];
  const deps: Deps = {
    store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock), baseUrl: BASE,
    log: (l) => { logLines.push(l); }, guardLog: (e) => { guardEntries.push(e); }, ...o.deps,
  };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const all: OutboundMessage[] = [];
  const say = async (text: string) => { const out = await handleInbound(deps, { userId, text, channel: 'simulator' }); all.push(...out); return out; };
  const spent = () => refresh(s(), clock.now()).day.spentToday;
  const later = (minutes: number) => clock.set(new Date(clock.now().getTime() + minutes * 60_000).toISOString());
  const split = async () => { await say('split £60 dinner with Jay and Priya'); return say('yes'); };
  return { store, clock, deps, userId, s, say, spent, all, later, split, logLines, guardEntries };
}

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}
const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
const noMarker = (where: string, blob: string) => { for (const m of MARKERS) expect(blob, `${where} holds ${m}`).not.toContain(m); };

// ---------------------------------------------------------------------------
// Reading details: rules only
// ---------------------------------------------------------------------------

describe('reading details (rules only)', () => {
  it('UK: a sort code with any spacing, an 8-digit account number and the account name, in any order and with labels', () => {
    for (const t of [
      `${NAME} 40-11-62 ${ACC}`, `${NAME}, sort code 40 11 62, account number ${ACC}`, `sort code: 40.11.62 acc no ${ACC} name: ${NAME}`,
      `401162 ${ACC} ${NAME}`, `Monzo ${NAME} 40-11-62 ${ACC}`, `account name ${NAME}\nsort code 40-11-62\naccount number ${ACC}`,
      `It's ${NAME}, 40 - 11 - 62? no: 40-11-62 and ${ACC}`.replace('40 - 11 - 62? no: ', ''),
    ]) {
      expect(parsePayee(t, 'GB'), t).toEqual({ kind: 'gb_bank', accountName: NAME, sortCode: SORT_DIGITS, accountNumber: ACC });
    }
  });

  it('UK: a mistyped sort code or account number is refused, never half saved', () => {
    expect(parsePayee(`${NAME} 40-11-6 ${ACC}`, 'GB')).toEqual({ refused: 'sort_code' });
    expect(parsePayee(`${NAME} 40-11-623 ${ACC}`, 'GB')).toEqual({ refused: 'sort_code' });
    expect(parsePayee(`${NAME} ${ACC}`, 'GB')).toEqual({ refused: 'sort_code' });
    expect(parsePayee(`${NAME} 40-11-62 8765432`, 'GB')).toEqual({ refused: 'account_number' });
    expect(parsePayee(`${NAME} 40-11-62 876543210`, 'GB')).toEqual({ refused: 'account_number' });
    expect(parsePayee(`${NAME} 40-11-62`, 'GB')).toEqual({ refused: 'account_number' });
    // (rework 1: no clear name is not a refusal; the numbers are kept for the read-back and the name is asked for)
    expect(parsePayee(`40-11-62 ${ACC}`, 'GB')).toEqual({ kind: 'gb_bank', accountName: '', sortCode: '401162', accountNumber: ACC });
    expect(parsePayee(`${NAME} 40116287654321`, 'GB')).toEqual({ refused: 'unclear' });
    expect(parsePayee(`${NAME} 40-11-62 ${ACC} 12345678`, 'GB')).toEqual({ refused: 'unclear' });
  });

  it('Nigeria: the bank, a 10-digit NUBAN and the account name', () => {
    expect(parsePayee(`GTBank ${NUBAN} Ada Obi`, 'NG')).toEqual({ kind: 'ng_bank', accountName: 'Ada Obi', bankName: 'GTBank', nuban: NUBAN });
    expect(parsePayee(`Ada Obi, access bank, 0198 765 432`, 'NG')).toEqual({ kind: 'ng_bank', accountName: 'Ada Obi', bankName: 'Access Bank', nuban: NUBAN });
    expect(parsePayee(`Chidi Okeke ${NUBAN} Lagoon Bank`, 'NG')).toEqual({ kind: 'ng_bank', accountName: 'Chidi Okeke', bankName: 'Lagoon Bank', nuban: NUBAN });
  });

  it('Nigeria: a mistyped NUBAN, or no bank, is refused', () => {
    expect(parsePayee('GTBank 019876543 Ada Obi', 'NG')).toEqual({ refused: 'nuban' }); // 9 digits
    expect(parsePayee('GTBank 01987654321 Ada Obi', 'NG')).toEqual({ refused: 'nuban' }); // 11 digits
    expect(parsePayee(`${NUBAN} Ada Obi`, 'NG')).toEqual({ refused: 'bank_name' });
    expect(parsePayee(`GTBank ${NUBAN}`, 'NG')).toEqual({ kind: 'ng_bank', accountName: '', bankName: 'GTBank', nuban: NUBAN });
  });

  it('an amount written as money inside the details is not part of any number', () => {
    expect(parsePayee(`${GB_DETAILS} £20 each`, 'GB')).toEqual({ kind: 'gb_bank', accountName: NAME, sortCode: SORT_DIGITS, accountNumber: ACC });
    expect(parsePayee(`GTBank ${NUBAN} Ada Obi ₦5,000`, 'NG')).toMatchObject({ kind: 'ng_bank', nuban: NUBAN });
  });

  it('what counts as maybe-details (taken by an open payee question) and what does not', () => {
    for (const t of [GB_DETAILS, '40-11-62', ACC, NUBAN, 'monzo.me/sam', 'https://example.com/x', 'my sort code is', '07700 900123']) expect(detailsLike(t), t).toBe(true);
    for (const t of ['spent £12 on lunch', 'Jay paid 10', 'who owes me', 'spent 1250.00 on rent', '£1,250 rent', 'yes', 'split 45 between me and Sam']) expect(detailsLike(t), t).toBe(false);
  });

  it('strictDetails (read even with no question open) only for complete bank details', () => {
    expect(strictDetails(GB_DETAILS, 'GB')).toMatchObject({ kind: 'gb_bank' });
    expect(strictDetails(`${SORT} ${ACC}`, 'GB')).toBeNull(); // no name
    expect(strictDetails(ACC, 'GB')).toBeNull();
    expect(strictDetails('monzo.me/sam', 'GB')).toBeNull();
    expect(strictDetails(`GTBank ${NUBAN} Ada Obi`, 'NG')).toMatchObject({ kind: 'ng_bank' });
  });
});

describe('pay links: https, on the allow-list, saved without a query or an amount', () => {
  it('saved as host and handle only, so a stale amount in the person\'s own link never prefills a payer\'s app', () => {
    expect(payLinkToSave('https://monzo.me/zq/25.00?d=dinner')).toBe('https://monzo.me/zq');
    expect(payLinkToSave('https://paypal.me/zq/20GBP?x=1')).toBe('https://www.paypal.me/zq');
    expect(payLinkToSave('https://www.paypal.me/zq')).toBe('https://www.paypal.me/zq');
    expect(payLinkToSave('https://cash.app/$zq/20')).toBe('https://cash.app/$zq');
    expect(payLinkToSave('https://revolut.me/zq?amount=500')).toBe('https://revolut.me/zq');
    expect(payLinkToSave('https://wise.com/pay/me/zq?amount=20')).toBe('https://wise.com/pay/me/zq');
    // Run 8 (task 17.2): Paystack and Flutterwave are off the allow-list, so they are never saved.
    expect(payLinkToSave('https://paystack.com/pay/ada-obi?amount=5000')).toBeNull();
    expect(payLinkToSave('https://flutterwave.com/pay/ada/5000')).toBeNull();
    // The page then fills each share's OWN amount where the rail allows.
    expect(payLinkFor(payLinkToSave('https://monzo.me/zq/99?d=old')!, 2000, 'GBP', 'STASH-ABCD')!.url).toBe('https://monzo.me/zq?amount=20&description=STASH-ABCD');
  });

  it('refused: another host, a look-alike, http, a path that cannot be cut to a handle', () => {
    for (const u of ['https://monzo.me.evil.com/zq', 'https://evil.com/monzo.me/zq', 'https://bit.ly/abc', 'http://monzo.me/zq', 'https://wise.com/pay/r/abc123', 'https://monzo.me/', 'javascript:alert(1)']) {
      expect(payLinkToSave(u), u).toBeNull();
    }
    expect(parsePayee('monzo.me/zq', 'GB')).toEqual({ kind: 'link', url: 'https://monzo.me/zq' });
    expect(parsePayee('https://bit.ly/abc', 'GB')).toEqual({ refused: 'link_host' });
    expect(parsePayee('https://monzo.me.evil.com/zq', 'GB')).toEqual({ refused: 'link_host' });
    expect(parsePayee('http://monzo.me/zq', 'GB')).toEqual({ refused: 'link_https' });
  });
});

// ---------------------------------------------------------------------------
// The chat
// ---------------------------------------------------------------------------

describe('asked once when a split is saved, then read back masked and saved on a yes', () => {
  it('the first split asks how to be paid (one question); typed details are read back masked to the last four; yes saves them', async () => {
    const w = await world();
    const saved = await w.split();
    clean(saved);
    // (Rehearsal fix 3: the question is the last message, whole, after the message to forward.)
    expect(saved.at(-1)!.kind).toBe('question');
    expect(saved.at(-1)!.text).toBe(copy.askHow('GB'));
    expect(askWaiting(w.s(), w.clock.now())).toBe(true);
    expect(w.s().flow).toBeUndefined(); // no flow kept for it (the ledger holds the question)

    const spent = w.spent();
    const txns = w.s().txns.length;
    const back = await w.say(GB_DETAILS);
    clean(back);
    expect(texts(back)).toEqual([READ_BACK_4321]);
    expect(w.s().payee).toBeUndefined(); // nothing used before the yes
    expect(w.s().inbox.at(-1)!.text).toBe(copy.INBOX_PLACEHOLDER); // never kept as typed

    const yes = await w.say('yes');
    expect(texts(yes)).toEqual(['Saved. Your split pages now show your account ending 4321. Send your Monzo or PayPal pay link too and I\'ll add a pay button.']);
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountName: NAME, sortCode: SORT_DIGITS, accountNumber: ACC, source: 'typed' });
    expect(w.s().payee!.confirmedAt).toBe(w.clock.now().toISOString());
    expect(w.s().flow).toBeUndefined();
    expect(w.s().asked!.find((e) => e.key === PAYEE_ASK_KEY)?.outcome).toBe('answered');
    // The page now shows them.
    const view = buildSplitView(w.s(), w.s().splits![0]);
    expect(view.payee).toEqual({ kind: 'gb_bank', accountName: NAME, sortCode: SORT_DIGITS, accountNumber: ACC });
    // Nothing was logged or counted.
    expect(w.spent()).toBe(spent);
    expect(w.s().txns.length).toBe(txns);
    // "what do you remember" shows them masked.
    expect(texts(await w.say('what do you remember')).join(' ')).toContain('Your pay-back details ending 4321');
  });

  it('asked once only: the next split says one plain line, no question', async () => {
    const w = await world();
    await w.split();
    w.later(5);
    await w.say('split £30 taxi with Sam');
    const second = await w.say('yes');
    clean(second);
    expect(second[0].kind).toBe('reply');
    expect(second[0].text).toMatch(/Split saved: [^]*\.\n\nThe page doesn't show how to pay you yet\. Say "add my pay-back details" to put them on\.$/);
    expect(second[0].text).not.toMatch(/\?/);
    // Even once it has run out (ignored), it is not asked again.
    w.later(25 * 60);
    await w.say('split £24 lunch with Ola');
    const third = await w.say('yes');
    expect(third[0].text).toMatch(/Split saved/);
    expect(third[0].text).not.toMatch(/\?/);
  });

  it('never a second question in a message that already asks one (asking: true), and the ask then waits for a later split', async () => {
    const w = await world();
    const state = w.s();
    const split = { id: 'sp_x', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 2000, people: [{ name: 'Jay', owedMinor: 4000, status: 'open', ref: 'STASH-ABCD' }], token: 't'.repeat(32), tokenAt: '', createdDay: MON, createdAt: '' } as SplitBill;
    const hook = afterSplitSaved(state, split, { now: w.clock.now(), asking: true });
    expect(hook).toEqual({ text: copy.LATER, asks: false });
    expect(hook!.text).not.toMatch(/\?/);
    expect(state.asked ?? []).toEqual([]); // not counted as asked
    expect(state.flow).toBeUndefined();
    const lines = splitSavedMessages(state, split, { deps: w.deps, now: w.clock.now(), asking: true });
    expect(lines.saved).not.toMatch(/\?/);
    expect(lines.asks).toBe(false);
    // The next split with room for a question asks it.
    expect(payeeAsk(state, { now: w.clock.now(), asking: false })).toEqual({ text: copy.askHow('GB'), asks: true });
    // Confirmed details: nothing to add at all.
    state.payee = { kind: 'link', url: 'https://monzo.me/zq', savedAt: '', confirmedAt: 'x' };
    expect(afterSplitSaved(state, split, { now: w.clock.now(), asking: false })).toBeNull();
  });

  it('a mistyped sort code is refused in one line, nothing saved; the right one is then read back', async () => {
    const w = await world();
    await w.split();
    const bad = await w.say(`${NAME} 40-11-6 ${ACC}`);
    clean(bad);
    expect(texts(bad)).toEqual([copy.refused('sort_code', 'GB')]);
    expect(w.s().payee).toBeUndefined();
    expect(w.s().inbox.at(-1)!.text).toBe(copy.INBOX_PLACEHOLDER);
    expect(texts(await w.say(GB_DETAILS))).toEqual([READ_BACK_4321]);
  });

  it(`after ${PAYEE_TRIES} refused tries Stash leaves it (one line, nothing saved)`, async () => {
    const w = await world();
    await w.split();
    for (let i = 1; i < PAYEE_TRIES; i++) expect(texts(await w.say(`${NAME} 40-11-6 ${ACC}`))).toEqual([copy.refused('sort_code', 'GB')]);
    expect(texts(await w.say(`${NAME} 40-11-6 ${ACC}`))).toEqual([copy.GAVE_UP]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().payee).toBeUndefined();
  });

  it('a typed amount inside the details is never read as a spend', async () => {
    const w = await world();
    await w.split();
    const spent = w.spent();
    const txns = structuredClone(w.s().txns);
    const out = await w.say(`${GB_DETAILS} it's £20 each`);
    expect(texts(out)).toEqual([READ_BACK_4321]);
    await w.say('yes');
    expect(w.spent()).toBe(spent);
    expect(w.s().txns).toEqual(txns);
    // Even with no question open (asked long ago), complete bank details are read back, not logged.
    const v = await world();
    const vtx = structuredClone(v.s().txns);
    const back = await v.say(`sort code 40-11-62 account number ${ACC} ${NAME} 20`);
    expect(texts(back)).toEqual([READ_BACK_4321]);
    expect(v.s().txns).toEqual(vtx);
  });

  it('while the question waits, a spend with a short number is still logged and counted (the question keeps waiting)', async () => {
    const w = await world();
    await w.split();
    const spent = w.spent();
    const out = await w.say('spent £5 on coffee');
    expect(texts(out).join(' ')).toMatch(/Got it, £5 on coffee/);
    expect(w.spent() - spent).toBe(500);
    expect(askWaiting(w.s(), w.clock.now())).toBe(true);
    expect(texts(await w.say(GB_DETAILS))).toEqual([READ_BACK_4321]);
  });

  it('pay links: allowed one read back by its app and saved without its amount; another host, a look-alike or http refused', async () => {
    const w = await world();
    await w.split();
    for (const [u, why] of [['https://bit.ly/zq', 'link_host'], ['https://monzo.me.evil.com/zq', 'link_host'], ['http://monzo.me/zq', 'link_https']] as const) {
      await w.say('add my pay link'); // (a fresh try each time: PAYEE_TRIES refusals in one go end it)
      const out = await w.say(u);
      clean(out);
      expect(texts(out)).toEqual([copy.refused(why, 'GB')]);
      expect(w.s().payee).toBeUndefined();
    }
    expect(texts(await w.say(`monzo.me/${HANDLE}/30?d=old`))).toEqual(['Got it: your Monzo link. Put it on your split pages?']);
    expect(texts(await w.say('yes'))).toEqual(['Saved. Your split pages now show your Monzo link.']);
    expect(w.s().payee).toMatchObject({ kind: 'link', url: `https://monzo.me/${HANDLE}` });
  });

  it('"no" to the read-back saves nothing and lets them send them again; "not now" ends it', async () => {
    const w = await world();
    await w.split();
    await w.say(GB_DETAILS);
    expect(texts(await w.say('no'))).toEqual([copy.NOT_SAVED_AGAIN]);
    expect(w.s().payee).toBeUndefined();
    expect(w.s().flow).toMatchObject({ type: 'payee', awaiting: 'choice' });
    expect(texts(await w.say('not now'))).toEqual([copy.LEFT_FOR_NOW]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().payee).toBeUndefined();
    expect(w.s().asked!.find((e) => e.key === PAYEE_ASK_KEY)?.outcome).toBe('declined');
  });

  it('only a name: one line asking for everything together (the name is not kept as typed)', async () => {
    const w = await world();
    await w.split();
    expect(texts(await w.say(NAME))).toEqual([copy.allTogether('GB')]);
    expect(w.s().inbox.at(-1)!.text).toBe(copy.INBOX_PLACEHOLDER);
    expect(w.s().payee).toBeUndefined();
  });

  it('"add / change my bank details" asks again at any time; the new ones replace the old only after a yes', async () => {
    const w = await world();
    w.s().payee = { kind: 'link', url: 'https://monzo.me/old', savedAt: 'x', confirmedAt: 'x' };
    expect(texts(await w.say('change my bank details'))).toEqual([copy.askHow('GB')]);
    await w.say(GB_DETAILS);
    expect(w.s().payee).toMatchObject({ kind: 'link', url: 'https://monzo.me/old' });
    await w.say('yes');
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountNumber: ACC });
    expect(texts(await w.say('add my pay link'))).toEqual([copy.askHow('GB')]);
  });

  it('"forget my bank details" removes them (and the bank\'s offer); "delete my data" removes everything', async () => {
    const w = await world();
    await w.split();
    await w.say(GB_DETAILS);
    await w.say('yes');
    w.s().bank = { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok', payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4321', sealed: 'x' } };
    await w.say('forget my bank details');
    expect(w.s().payee).toBeUndefined();
    expect(w.s().bank!.payeeOffer).toBeUndefined();
    await w.say(GB_DETAILS);
    await w.say('yes');
    expect(w.s().payee).toBeDefined();
    await w.say('delete my data');
    await w.say('DELETE');
    expect(w.store.get(w.userId)).toBeUndefined();
  });

  it('Nigeria: bank, NUBAN and name; a mistyped NUBAN refused', async () => {
    const w = await world();
    w.s().profile.country = 'NG';
    await w.split();
    expect(texts(await w.say('GTBank 019876543 Ada Obi'))).toEqual([copy.refused('nuban', 'NG')]);
    expect(texts(await w.say(`GTBank ${NUBAN} Ada Obi`))).toEqual(['Got it: Ada Obi, account ending 5432. Put it on your split pages?']);
    await w.say('yes');
    expect(w.s().payee).toMatchObject({ kind: 'ng_bank', bankName: 'GTBank', nuban: NUBAN, accountName: 'Ada Obi' });
  });

  it('paused: nothing asked or saved, the flow dropped, but the details are not kept as typed and never logged as a spend', async () => {
    const w = await world();
    await w.say('add my bank details');
    w.s().profile.paused = true;
    const txns = structuredClone(w.s().txns);
    const out = await w.say(GB_DETAILS);
    for (const m of out) expect(m.text).not.toMatch(/split pages|account ending/);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().payee).toBeUndefined();
    expect(w.s().inbox.at(-1)!.text).toBe(copy.INBOX_PLACEHOLDER);
    expect(w.s().txns).toEqual(txns);
  });

  it('the question stops taking messages after PAYEE_FLOW_MS, or once Stash asks something newer', async () => {
    const w = await world();
    await w.split();
    w.later(PAYEE_FLOW_MS / 60_000 + 1);
    expect(askWaiting(w.s(), w.clock.now())).toBe(false);
    // (complete bank details are still never logged: they are read back on their own)
    expect(texts(await w.say(GB_DETAILS))).toEqual([READ_BACK_4321]);
  });
});

// ---------------------------------------------------------------------------
// The bank's own account, offered first
// ---------------------------------------------------------------------------

describe('the linked bank\'s own account is offered first (provider fields NOT VERIFIED)', () => {
  it('TrueLayer account_number and Mono account_number are read only when plainly whole', () => {
    expect(tlOwnDetails({ number: ACC, sort_code: SORT })).toEqual({ sortCode: SORT_DIGITS, accountNumber: ACC });
    expect(tlOwnDetails({ number: '1234567', sort_code: SORT })).toBeUndefined();
    expect(tlOwnDetails({ iban: 'GB29NWBK60161331926819' })).toBeUndefined();
    expect(tlOwnDetails(undefined)).toBeUndefined();
    expect(monoOwnDetails({ account_number: NUBAN, institution: { name: 'GTBank' } })).toEqual({ nuban: NUBAN, bankName: 'GTBank' });
    expect(monoOwnDetails({ accountNumber: NUBAN, institution: { name: 'GTBank' } })).toEqual({ nuban: NUBAN, bankName: 'GTBank' });
    expect(monoOwnDetails({ account_number: '12345', institution: { name: 'GTBank' } })).toBeUndefined();
    expect(monoOwnDetails({ account_number: NUBAN })).toBeUndefined();
  });

  const linked = (): LinkedBank => ({
    provider: 'truelayer', institution: 'Monzo', currency: 'GBP', txns: [], credential: 'rt',
    accounts: [{ id: 'cur', name: 'Current', type: 'TRANSACTION', currency: 'GBP', balance: 0, used: true, own: { sortCode: SORT_DIGITS, accountNumber: ACC } }],
  });

  it('kept sealed by the vault (label and last four in clear), only with SPLIT_ENABLED=1', () => {
    const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
    vi.stubEnv('SPLIT_ENABLED', '1');
    const on = bankStateFrom(linked(), { vault, userId: 'u1', today: MON, now: new Date() })!;
    expect(on.payeeOffer).toMatchObject({ kind: 'gb_bank', label: 'Monzo', last4: '4321' });
    noMarker('the stored bank record', JSON.stringify({ ...on, payeeOffer: { ...on.payeeOffer, label: '', last4: '' } }));
    expect(JSON.parse(vault.open(on.payeeOffer!.sealed, 'u1'))).toEqual({ sortCode: SORT_DIGITS, accountNumber: ACC });
    expect(() => vault.open(on.payeeOffer!.sealed, 'u2')).toThrow(); // bound to this person
    vi.stubEnv('SPLIT_ENABLED', '');
    const off = bankStateFrom(linked(), { vault, userId: 'u1', today: MON, now: new Date() })!;
    expect('payeeOffer' in off).toBe(false); // flag unset: exactly the record as before
    expect(payeeOfferFrom({ ...linked(), accounts: [{ ...linked().accounts[0], own: undefined }] }, vault, 'u1')).toBeNull();
  });

  it('"Use your Monzo account ending 4321…?" yes, then the name as typed: saved from the bank; the offer is gone', async () => {
    const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
    const w = await world({ deps: { bank: { providers: {} as never, vault } } });
    vi.stubEnv('SPLIT_ENABLED', '1');
    w.s().bank = bankStateFrom(linked(), { vault, userId: w.userId, today: MON, now: w.clock.now() })!;
    const saved = await w.split();
    clean(saved);
    expect(saved.at(-1)!.text).toBe('Use your Monzo account ending 4321 for people to pay you back?');
    expect(texts(await w.say('yes'))).toEqual([copy.ASK_NAME]);
    expect(w.s().payee).toBeUndefined();
    expect(texts(await w.say(NAME))).toEqual(['Saved. Your split pages now show your account ending 4321. Send your Monzo or PayPal pay link too and I\'ll add a pay button.']);
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountName: NAME, sortCode: SORT_DIGITS, accountNumber: ACC, source: 'bank' });
    expect(w.s().payee!.confirmedAt).toBeDefined();
    expect(w.s().bank!.payeeOffer).toBeUndefined();
    expect(w.s().inbox.at(-1)!.text).toBe(copy.INBOX_PLACEHOLDER); // the name is not kept as typed in the thread
  });

  it('"no" to the offer: the offer is dropped and the usual question asked; an offer that does not open is never used', async () => {
    const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
    const w = await world({ deps: { bank: { providers: {} as never, vault } } });
    vi.stubEnv('SPLIT_ENABLED', '1');
    w.s().bank = bankStateFrom(linked(), { vault, userId: w.userId, today: MON, now: w.clock.now() })!;
    await w.split();
    expect(texts(await w.say('no'))).toEqual([copy.askHow('GB')]);
    expect(w.s().bank!.payeeOffer).toBeUndefined();
    // Sealed for someone else: not opened, not used.
    const v = await world({ deps: { bank: { providers: {} as never, vault } } });
    vi.stubEnv('SPLIT_ENABLED', '1');
    v.s().bank = bankStateFrom(linked(), { vault, userId: 'someone_else', today: MON, now: v.clock.now() })!;
    await v.split();
    expect(texts(await v.say('yes'))).toEqual([copy.offerUnreadable('GB')]);
    expect(v.s().payee).toBeUndefined();
  });

  // Merge M3 (MR1a finding 9): the "use my bank account?" offer reads "yes?", the cancel words and a spend said with the yes.
  async function offered() {
    const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
    const w = await world({ deps: { bank: { providers: {} as never, vault } } });
    vi.stubEnv('SPLIT_ENABLED', '1');
    w.s().bank = bankStateFrom(linked(), { vault, userId: w.userId, today: MON, now: w.clock.now() })!;
    await w.split();
    return w;
  }
  it('M3: "yes?" to the offer asks it again once with the yes-or-no line; nothing saved; a second "yes?" lets it go', async () => {
    const w = await offered();
    const again = texts(await w.say('yes?'));
    expect(again).toHaveLength(1);
    expect(again[0]).toMatch(/yes or no[\s\S]*Use your Monzo account ending 4321 for people to pay you back\?$/);
    expect(w.s().payee).toBeUndefined();
    expect(w.s().flow?.type).toBe('payee');
    expect(texts(await w.say('yes?'))).toEqual([copy.LEFT_FOR_NOW]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().payee).toBeUndefined();
  });
  it.each(['cancel', 'ok cancel', 'yes cancel', 'nah leave it'])('M3: "%s" to the offer lets it go in its one line; nothing saved', async (text) => {
    const w = await offered();
    expect(texts(await w.say(text))).toEqual([copy.LEFT_FOR_NOW]);
    expect(w.s().flow).toBeUndefined();
    expect(w.s().payee).toBeUndefined();
  });
  // (Merge M6, MR3a finding 5, the decided rule, expectation changed: a rest introduced by "but" is a correction of the item, never a
  // message of its own: nothing is saved AND nothing is logged; the offer is asked again once. Said on its own, the spend is logged.)
  it('M6: "yes but £40 on games" to the offer: nothing saved, nothing logged, the offer asked again', async () => {
    const w = await offered();
    const before = w.s().txns.length;
    const out = texts(await w.say('yes but £40 on games')).join('\n');
    expect(w.s().payee).toBeUndefined();
    expect(w.s().txns.length).toBe(before);
    expect(out).toMatch(/Use your/);
  });
});

// ---------------------------------------------------------------------------
// The sinks: a prompt, a log line, an analytics event, the guard log
// ---------------------------------------------------------------------------

describe('details never reach a prompt, a log line, an analytics event or the guard log', () => {
  it('through the whole flow and the model calls after it (a mocked provider; every body that would leave is read)', async () => {
    const bodies: string[] = [];
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      // A reply with a made-up figure, so the number guard rejects it and the guard log is written.
      return new Response(JSON.stringify({ choices: [{ message: { content: 'You have £987.65 left for fun this week.' }, finish_reason: 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const llm = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl });
    const w = await world({ llm });
    await w.split();
    const calls = bodies.length;
    await w.say(`${GB_DETAILS} £20 each`);
    await w.say('yes');
    await w.say('change my pay link');
    await w.say(`https://monzo.me/${HANDLE}/20`);
    await w.say('no');
    await w.say(`GTBank ${NUBAN} ${NAME}`); // (a GB account: refused, but never read anywhere else)
    expect(bodies.length).toBe(calls); // no model call while the details were read
    // Now messages that do go to a model, with the details saved and in the thread.
    await w.say('should I be worried about money this month');
    await w.say('hmm what about the thing with the stuff');
    expect(bodies.length).toBeGreaterThan(calls);
    for (const b of bodies) noMarker('a model request', b);
    // The guard log (state and sink) was written, and holds none of it.
    expect(w.s().guardLog.length + w.guardEntries.length).toBeGreaterThan(0);
    noMarker('the guard log', JSON.stringify([w.s().guardLog, w.guardEntries]));
    // Log lines and analytics events.
    noMarker('a log line', w.logLines.join('\n'));
    noMarker('an analytics event', JSON.stringify(w.store.listEvents()));
    // What Stash sent, and the inbox the thread is built from.
    noMarker('a message Stash sent', JSON.stringify(w.s().outbox));
    noMarker('the inbox', JSON.stringify(w.s().inbox));
    // The details are where they belong: the sealed record's payee, for the page.
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountNumber: ACC, accountName: NAME });
  });

  it('a model is never asked while the payee question is open, whatever the message holds', async () => {
    const asked: string[] = [];
    const llm: LlmClient = {
      classify: async (t) => { asked.push(t); return null; },
      reply: async (t) => { asked.push(t); return null; },
    };
    const w = await world({ llm });
    await w.split();
    for (const t of [GB_DETAILS, `${NAME} 40-11-6 ${ACC}`, ACC, NUBAN, `monzo.me/${HANDLE}`, 'https://bit.ly/x', '07700 900123', `${SORT} ${ACC} ${NAME} £20 each`]) {
      await w.say('add my bank details'); // the question open for each one
      await w.say(t);
      expect(w.s().flow?.type, t).toBe('payee'); // the flow took it (read back, or refused in one line)
      await w.say('not now');
    }
    expect(asked).toEqual([]);
    expect(w.s().txns.some((t) => t.type === 'cash_manual' && t.amount !== -6000)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Rework 1: a spend, an order, a date or a note is never read as someone's bank details
// ---------------------------------------------------------------------------

/** What a sentence logs, as the new payments' own fields (ids and times aside). */
const logged = (before: number, s: UserState) => s.txns.slice(before).map((t) => ({ amount: t.amount, description: t.description, category: t.category, date: t.date, type: t.type }));

/** The same sentence in a world with SPLIT_ENABLED unset (the router as at 11cabd5d for a sentence that is not a split). */
async function asWithFlagOff(t: string, o: { country?: 'NG' } = {}) {
  const w = await world({ flag: null });
  if (o.country) w.s().profile.country = o.country;
  const n = w.s().txns.length;
  let out = await w.say(t);
  // (Terra fix, 20 Nov 2026: a spend over ten full weeks' amount is asked about first; the yes logs it as typed.)
  if (/^That's a big one: /.test(texts(out)[0] ?? '')) out = await w.say('yes');
  return { texts: texts(out), logged: logged(n, w.s()) };
}

const NOT_DETAILS = [
  'paid £12 for lunch to Sam Lee 12-34-56 12345678',
  'spent £5 on coffee, sort code 73-19-46 account 58302917',
  'spent £30 at Argos order 12345678 on 12-11-26',
  'Ref 12345678 date 09-11-26 Tesco Extra',
  'remember my account number is 58302917 and sort code 73-19-46',
];

describe('rework 1: a spend, an order, a date or a note is never read as bank details', () => {
  it('reading: none of them gives a clear account name, and none passes the no-question check', () => {
    for (const t of NOT_DETAILS) {
      const p = parsePayee(t, 'GB');
      expect('refused' in p || (p.kind !== 'link' && p.accountName === ''), t).toBe(true);
      expect(strictDetails(t, 'GB'), t).toBeNull();
      expect(spendish(t), t).toBe(true);
    }
    // A leftover that is not ONLY a person-shaped name is never the account name.
    expect(parsePayee('40-11-62 12345678 lunch Sam Lee', 'GB')).toMatchObject({ accountName: '' });
    expect(parsePayee('40-11-62 12345678 Sam', 'GB')).toMatchObject({ accountName: '' });
    // An explicit cue, or only a name, is.
    expect(parsePayee(`name: ${NAME}, sort code 40-11-62, account 12345678`, 'GB')).toMatchObject({ accountName: NAME });
    expect(parsePayee(`40-11-62 12345678 in the name of ${NAME}`, 'GB')).toMatchObject({ accountName: NAME });
  });

  it('with no question open: never a draft or a saved payee, and the router does exactly what it does with the flag unset', async () => {
    for (const t of NOT_DETAILS) {
      const off = await asWithFlagOff(t);
      const w = await world();
      const n = w.s().txns.length;
      const out = await w.say(t);
      expect(w.s().flow?.type, t).not.toBe('payee');
      expect(w.s().payee, t).toBeUndefined();
      expect(logged(n, w.s()), t).toEqual(off.logged);
      expect(texts(out), t).toEqual(off.texts);
      expect(w.s().inbox.at(-1)!.text, t).toBe(t); // not taken as details
      await w.say('yes');
      expect(w.s().payee, t).toBeUndefined();
    }
  });

  it('with the question open (just after a split): never a draft or a saved payee, and a spend in it is logged as with the flag unset', async () => {
    for (const t of NOT_DETAILS) {
      const off = await asWithFlagOff(t);
      const w = await world();
      await w.split();
      expect(askWaiting(w.s(), w.clock.now())).toBe(true);
      const n = w.s().txns.length;
      await w.say(t);
      expect(w.s().flow?.type === 'payee' && w.s().flow, t).toBeFalsy();
      expect(w.s().payee, t).toBeUndefined();
      expect(logged(n, w.s()), t).toEqual(off.logged);
      await w.say('yes');
      expect(w.s().payee, t).toBeUndefined();
      // And inside an open payee flow ("add my bank details") the same.
      const v = await world();
      await v.say('add my bank details');
      const m = v.s().txns.length;
      await v.say(t);
      expect(v.s().flow?.type, t).not.toBe('payee');
      expect(logged(m, v.s()), t).toEqual(off.logged);
    }
  });

  it('finding 2: a spend with a long bare amount, or a spend beside "account number ends", is logged as with the flag unset', async () => {
    const ng = 'spent 150000 on rent';
    const offNg = await asWithFlagOff(ng, { country: 'NG' });
    expect(offNg.logged.length).toBeGreaterThan(0); // (it is a spend there)
    const w = await world();
    w.s().profile.country = 'NG';
    await w.split();
    const n = w.s().txns.length;
    let out = await w.say(ng);
    if (/^That's a big one: /.test(out[0]?.text ?? '')) out = await w.say('yes'); // (Terra fix: asked first, as with the flag unset)
    for (const m of out) expect(m.text).not.toMatch(/doesn't look right/);
    expect(logged(n, w.s())).toEqual(offNg.logged);

    const gb = 'my account number ends 4821, spent £5';
    const offGb = await asWithFlagOff(gb);
    expect(offGb.logged.length).toBeGreaterThan(0);
    const v = await world();
    await v.split();
    const m = v.s().txns.length;
    await v.say(gb);
    expect(logged(m, v.s())).toEqual(offGb.logged);
    expect(v.s().payee).toBeUndefined();
  });

  it('complete details with a clear name and an amount beside them are still taken while the question is open (the amount is not a spend)', async () => {
    const w = await world();
    await w.split();
    const n = w.s().txns.length;
    expect(texts(await w.say(`${GB_DETAILS} £20 each`))).toEqual([READ_BACK_4321]);
    expect(w.s().txns.length).toBe(n);
  });

  it('numbers with no clear name: the name is asked for, must be person-shaped, then read back for a yes', async () => {
    const w = await world();
    await w.split();
    expect(texts(await w.say(`40-11-62 ${ACC}`))).toEqual([copy.ASK_NAME]);
    expect(texts(await w.say('Great'))).toEqual([copy.FULL_NAME]);
    expect(w.s().payee).toBeUndefined();
    expect(texts(await w.say('zebedee quartermain'))).toEqual(['Got it: zebedee quartermain, account ending 4321. Put it on your split pages?']);
    expect(w.s().payee).toBeUndefined(); // typed numbers: only after the yes
    await w.say('yes');
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountName: 'zebedee quartermain', accountNumber: ACC, sortCode: '401162' });
  });

  it('named but nameless details with no question open: the name is asked for (never a stray word)', async () => {
    const w = await world();
    expect(texts(await w.say(`sort code 40-11-62 account number ${ACC}`))).toEqual([copy.ASK_NAME]);
    expect(w.s().inbox.at(-1)!.text).toBe(copy.INBOX_PLACEHOLDER);
    expect(texts(await w.say(NAME))).toEqual([READ_BACK_4321]);
  });

  it('the bank offer: one word for the name ("Great") is refused with one line asking for the full name; nothing saved', async () => {
    const vault = createVault({ BANK_TOKEN_KEY: TEST_KEY });
    const w = await world({ deps: { bank: { providers: {} as never, vault } } });
    vi.stubEnv('SPLIT_ENABLED', '1');
    w.s().bank = bankStateFrom({
      provider: 'truelayer', institution: 'Monzo', currency: 'GBP', txns: [], credential: 'rt',
      accounts: [{ id: 'cur', name: 'Current', type: 'TRANSACTION', currency: 'GBP', balance: 0, used: true, own: { sortCode: SORT_DIGITS, accountNumber: ACC } }],
    }, { vault, userId: w.userId, today: MON, now: w.clock.now() })!;
    await w.split();
    await w.say('yes');
    expect(texts(await w.say('Great'))).toEqual([copy.FULL_NAME]);
    expect(w.s().payee).toBeUndefined();
    expect(texts(await w.say(NAME))).toEqual(['Saved. Your split pages now show your account ending 4321. Send your Monzo or PayPal pay link too and I\'ll add a pay button.']);
  });

  it('follow-up 1: money sent, transferred, given or owed beside numbers is not details: it goes the usual way, as with the flag unset', async () => {
    const SENT = ['sent 50 to John Smith 20-30-40 11223344', 'transferred £40 to John Smith 20-30-40 11223344', 'gave John Smith 30 20-30-40 11223344',
      'I owe John Smith 20-30-40 11223344', 'send John Smith 20-30-40 11223344', 'transfer to John Smith 20-30-40 11223344'];
    for (const t of SENT) {
      expect(spendish(t), t).toBe(true);
      expect(strictDetails(t, 'GB'), t).toBeNull();
      const off = await asWithFlagOff(t);
      const w = await world();
      await w.split();
      const n = w.s().txns.length;
      await w.say(t);
      expect(w.s().flow?.type === 'payee' && w.s().flow, t).toBeFalsy();
      expect(logged(n, w.s()), t).toEqual(off.logged);
      await w.say('yes');
      expect(w.s().payee, t).toBeUndefined();
    }
  });

  it('follow-up 2: a possessive or relationship word in the leftover is never the account name; the name is asked for', async () => {
    for (const t of [`Mum's Jane Doe 40-11-62 ${ACC}`, `my brother's Jack Doe 40-11-62 ${ACC}`, `Her Jane Doe 40-11-62 ${ACC}`,
      `Dad Jack Doe 40-11-62 ${ACC}`, `Their Jane Doe 40-11-62 ${ACC}`, `name: Mum's Account 40-11-62 ${ACC}`, `40-11-62 ${ACC} James's Account`]) {
      expect(parsePayee(t, 'GB'), t).toMatchObject({ kind: 'gb_bank', accountName: '' });
      expect(strictDetails(t, 'GB'), t).toBeNull(); // no question open: not even read (no named fields, no clear name)
    }
    const w = await world();
    await w.split();
    expect(texts(await w.say(`Mum's Jane Doe 40-11-62 ${ACC}`))).toEqual([copy.ASK_NAME]);
    expect(w.s().payee).toBeUndefined();
    // The name reply itself may not be a possessive either: it is not taken as the name (read as usual, nothing saved).
    await w.say("Mum's account");
    expect(w.s().payee).toBeUndefined();
    expect(w.s().flow?.type).not.toBe('payee');
  });

  it('follow-up 3: filler after "What name is on that account?" is not a name: one line asking for the full name', async () => {
    const w = await world();
    await w.split();
    expect(texts(await w.say(`40-11-62 ${ACC}`))).toEqual([copy.ASK_NAME]);
    for (const f of ['sure thing', 'ok then', 'yes please']) {
      expect(texts(await w.say(f)), f).toEqual([copy.FULL_NAME]);
      expect(w.s().flow, f).toMatchObject({ type: 'payee', awaiting: 'details' });
      w.s().flow = { ...(w.s().flow as Extract<UserState['flow'], { type: 'payee' }>), attempts: 0 }; // (each one its own try)
    }
    expect(texts(await w.say('no problem'))).toEqual([copy.FULL_NAME]);
    expect(w.s().payee).toBeUndefined();
    w.s().flow = { ...(w.s().flow as Extract<UserState['flow'], { type: 'payee' }>), attempts: 0 };
    expect(texts(await w.say(NAME))).toEqual([READ_BACK_4321]);
  });

  it('"forget my bank details" with only the bank\'s offer kept removes it and says so', async () => {
    const w = await world();
    w.s().bank = { provider: 'truelayer', accounts: [], ownNames: [], status: 'ok', payeeOffer: { kind: 'gb_bank', label: 'Monzo', last4: '4321', sealed: 'x' } };
    expect(texts(await w.say('forget my bank details'))).toEqual([copy.OFFER_FORGOTTEN]);
    expect(w.s().bank!.payeeOffer).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// The flag
// ---------------------------------------------------------------------------

describe('with SPLIT_ENABLED unset nothing changes', () => {
  it('off unless exactly "1"', () => {
    for (const v of [undefined, '', '0', 'true', ' 1']) expect(payeeOn({ SPLIT_ENABLED: v })).toBe(false);
    expect(payeeOn({ SPLIT_ENABLED: '1' })).toBe(true);
  });

  it('payeeTurn reads nothing and changes nothing', async () => {
    const w = await world({ flag: null });
    for (const t of [GB_DETAILS, 'change my bank details', 'monzo.me/zq', 'forget my bank details']) {
      const before = structuredClone(w.s());
      const said: string[] = [];
      const used = await payeeTurn(w.s(), t, { deps: w.deps, userId: w.userId, now: w.clock.now(), linking: false, say: async (_k, x) => { said.push(x); } });
      expect(used).toBe(false);
      expect(said).toEqual([]);
      expect(w.s()).toEqual(before);
    }
  });

  it('through the router: details are not read back, nothing payee is saved, the inbox keeps the text as before', async () => {
    const w = await world({ flag: null });
    for (const t of [GB_DETAILS, 'add my bank details', 'monzo.me/zq']) {
      const out = await w.say(t);
      for (const m of out) expect(m.text).not.toMatch(/split pages|pay you back|account ending/);
      expect(w.s().inbox.at(-1)!.text).toBe(t);
    }
    expect(w.s().payee).toBeUndefined();
    expect(w.s().flow?.type).not.toBe('payee');
    expect(w.s().asked).toBeUndefined();
  });
});

// =====================================================================================================================
describe('hardening C17 (rig T2 PAYEE-5): pay-back details typed in chat are checked by rule; bad ones are refused with the reason', () => {
  const texts = (out: { text: string }[]) => out.map((m) => m.text);

  it('"12-34 1234567" with no question open: refused with a reason (the parse names the account number first), nothing saved, no model', async () => {
    const llm = new FakeLlm({ classify: null });
    const w = await world({ llm });
    expect(texts(await w.say('12-34 1234567'))).toEqual(["That account number doesn't look right. UK account numbers are 8 digits. Can you check it?"]);
    expect(w.s().payee).toBeUndefined();
    expect(llm.classifyCalls).toHaveLength(0);
    expect(w.s().inbox.at(-1)?.text).not.toContain('1234567');
  });

  it('a six-digit sort code with a 7-digit account: refused (account number)', async () => {
    const w = await world();
    expect(texts(await w.say('12-34-56 1234567'))).toEqual(["That account number doesn't look right. UK account numbers are 8 digits. Can you check it?"]);
    expect(texts(await w.say('12-34 12345678'))).toEqual(["That sort code doesn't look right. UK sort codes are 6 digits, like 12-34-56. Can you check it?"]);
    expect(w.s().payee).toBeUndefined();
  });

  it('one digit repeated six times is not a sort code: refused, with no question open and inside the flow', async () => {
    const w = await world();
    expect(texts(await w.say('sort code 11-11-11 account 12345678 Sam Lee'))).toEqual([
      "That sort code isn't a real one: no bank uses one digit six times. Check it and send it again.",
    ]);
    expect(w.s().payee).toBeUndefined();
    await w.say('add my bank details');
    expect(texts(await w.say('00-00-00 12345678 Sam Lee'))).toEqual([
      "That sort code isn't a real one: no bank uses one digit six times. Check it and send it again.",
    ]);
    expect(w.s().payee).toBeUndefined();
  });

  it('good details still read back as before, and a question about the sort code is not refused', async () => {
    const w = await world();
    expect(texts(await w.say('40-47-84 12345678 Sam Lee')).join(' ')).toMatch(/ending 5678/);
    const q = await world();
    expect(texts(await q.say('what is a sort code?')).join(' ')).not.toMatch(/doesn't look right|isn't a real one/);
  });
});

describe('hardening C11 (UX-19, UX-11): one name for each thing, and the photo line gives a way forward', () => {
  it('"add my pay-back details" opens the question, as "add my bank details" does; the hints use the same name', async () => {
    const w = await world();
    const out = await w.say('add my pay-back details');
    expect(out.map((m) => m.text).join(' ')).toMatch(/How should people pay you back\?/);
    expect((await w.say('not now')).map((m) => m.text)).toEqual(['OK, nothing saved. Say "add my pay-back details" any time.']);
  });

  it('a file Stash cannot open: what to do instead', async () => {
    const { MEDIA_TYPES_LINE } = await import('../src/media/lines');
    expect(MEDIA_TYPES_LINE).toBe("I can't open that kind of file. Try a screenshot of it, or type what it says.");
  });
});
