// Run 8 task 17.2: request pages, pay links, names (owner answers 139, 141, 143, 149; decision 162). SPLIT_ENABLED=1 unless a test
// says otherwise. Fastify inject only, no network.
//  - 139: STOP ends every request page of that person (the same dead page as any wrong link); START does not bring them back.
//  - 141/162: pay links by the person's currency. Pounds: Monzo, PayPal, Revolut, Wise. Naira: none ("For naira, send me your account
//    details instead."). Cash App for dollars only. Paystack and Flutterwave gone; a saved one is kept, not shown, and the next split
//    asks for bank details once.
//  - 143: family words are names on a split ("mum" -> "Mum"); the first repayment asks, a remembered payer name makes later ones sure.
//  - 149: the read-back shows the account name and the last four digits; the name reaches no model, log, event or template, and the
//    thread keeps only the masked read-back.
import fastify, { type FastifyInstance } from 'fastify';
import formbody from '@fastify/formbody';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { handleInbound } from '../src/brain/router';
import { buildChatContext, refresh } from '../src/brain/context';
import { createOpenAiClient } from '../src/brain/openai';
import { createProviders } from '../src/bank';
import { registerLinkRoutes } from '../src/server/linkRoutes';
import { endSplitPages } from '../src/brain/stop';
import { FAMILY_NAMES, familyName, parseSplitFamily } from '../src/brain/splitTurn';
import { parseSplit } from '../src/brain/rules';
import { PAYEE_ASK_KEY, PAYEE_BANK_ASK_KEY, payeeUsable } from '../src/brain/payeeTurn';
import * as copy from '../src/copy/payee';
import { buildSplitView } from '../src/split/page';
import { splitLinkLive } from '../src/split/token';
import {
  PAY_LINK_HOSTS, PAY_LINK_RAILS, knownPayHost, payLinkAllowed, payLinkNames, payLinkRailsFor, payLinkToSave,
} from '../src/split/rails';
import { matchCredit, type CreditIn, type OpenShare } from '../src/engine/splitMatch';
import { KIND_RULES, TEMPLATES } from '../src/transport/templates';
import { createHolding } from '../src/waitlist/holding';
import { parsePayee } from '../src/brain/payeeTurn';
import { signUp } from './support/signUp';
import type { Deps, LlmClient, OutboundMessage, PayeeDetails, UserState } from '../src/types';

const MON = '2026-11-09';
const BASE = 'https://stash.example';
const ON = { SPLIT_ENABLED: '1' };

afterEach(() => vi.unstubAllEnvs());

async function world(o: { flag?: string | null; llm?: LlmClient | null; currency?: 'GBP' | 'NGN' } = {}) {
  vi.unstubAllEnvs();
  if (o.flag !== null) vi.stubEnv('SPLIT_ENABLED', o.flag ?? '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const logLines: string[] = [];
  const guardEntries: unknown[] = [];
  const deps: Deps = {
    store, clock, llm: o.llm ?? null, send: createRecordingSender(store, clock), baseUrl: BASE,
    log: (l) => { logLines.push(l); }, guardLog: (e) => { guardEntries.push(e); },
  };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  if (o.currency === 'NGN') { st.profile.currency = 'NGN'; st.profile.country = 'NG'; }
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt(MON, '12:00').toISOString());
  const s = () => store.require(userId);
  const say = async (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  const split = async (text = 'split £60 dinner with Jay and Priya') => { await say(text); return say('yes'); };
  return { store, clock, deps, userId, s, say, split, logLines, guardEntries };
}

async function server(deps: Deps) {
  const app: FastifyInstance = fastify();
  await app.register(formbody);
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: 'That page does not exist.' }));
  registerLinkRoutes(app, { deps, providers: createProviders(ON, globalThis.fetch as typeof fetch, () => deps.clock.now()), env: ON, baseUrl: BASE });
  return app;
}

const texts = (out: OutboundMessage[]) => out.map((m) => m.text);
function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

// ---------------------------------------------------------------------------
// 139: STOP ends every open request page
// ---------------------------------------------------------------------------

describe('139: after STOP every request page of that person is the dead page, and START does not bring it back', () => {
  async function pages(app: FastifyInstance, token: string, ref: string) {
    const list = await app.inject({ method: 'GET', url: `/s/${token}` });
    const one = await app.inject({ method: 'GET', url: `/s/${token}/${ref}` });
    const tap = await app.inject({
      method: 'POST', url: `/s/${token}/${ref}/paid`, headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({ t: token }).toString(),
    });
    return { list, one, tap };
  }

  it('two open splits: live before STOP; after STOP the same status and bytes as a never-made link; still dead after START', async () => {
    const w = await world();
    await w.split();
    await w.split('split £30 taxi with Max');
    const splits = w.s().splits!;
    expect(splits).toHaveLength(2);
    const app = await server(w.deps);
    const dead = await app.inject({ method: 'GET', url: `/s/${'A'.repeat(22)}` });
    expect(dead.statusCode).toBe(404);
    for (const sp of splits) {
      const before = await pages(app, sp.token, sp.people[0].ref);
      expect(before.list.statusCode).toBe(200);
      expect(before.one.statusCode).toBe(200);
    }
    const shares = structuredClone(splits.map((s) => s.people));

    expect(texts(await w.say('STOP')).length).toBe(1);
    for (const sp of w.s().splits!) {
      const after = await pages(app, sp.token, sp.people[1]?.ref ?? sp.people[0].ref);
      for (const r of [after.list, after.one, after.tap]) {
        expect(r.statusCode).toBe(404);
        expect(r.body).toBe(dead.body);
      }
      expect(splitLinkLive(sp, w.clock.now())).toBe(false); // so no nudge carries its link either
    }
    // The splits themselves stay (a repayment the bank shows can still be matched); not one share changed (the taps above did nothing).
    expect(w.s().splits!.map((s) => s.people)).toEqual(shares);
    expect(w.s().splits!.every((s) => !s.cancelledAt)).toBe(true);

    await w.say('START');
    expect(w.s().profile.stopped).toBe(false);
    for (const sp of w.s().splits!) {
      const again = await pages(app, sp.token, sp.people[0].ref);
      expect(again.list.statusCode).toBe(404);
      expect(again.list.body).toBe(dead.body);
      expect(again.one.body).toBe(dead.body);
    }
    // A split saved after START has a working page.
    await w.split('split £20 lunch with Ola');
    const fresh = w.s().splits!.at(-1)!;
    expect((await app.inject({ method: 'GET', url: `/s/${fresh.token}` })).statusCode).toBe(200);
    await app.close();
  });

  it('an undo of a cancel after STOP puts the split back but not its page', async () => {
    const w = await world();
    await w.split();
    await w.say('cancel the dinner split');
    expect(w.s().splits![0].cancelledAt).toBeTruthy();
    await w.say('STOP');
    await w.say('START');
    await w.say('undo cancelling the dinner split');
    const sp = w.s().splits![0];
    expect(sp.cancelledAt).toBeUndefined(); // the undo did its job
    const app = await server(w.deps);
    expect((await app.inject({ method: 'GET', url: `/s/${sp.token}` })).statusCode).toBe(404);
    await app.close();
  });

  it('a stopped person with an untouched token (a record from before this change) gets the dead page too', async () => {
    const w = await world();
    await w.split();
    const st = w.s();
    st.profile.stopped = true;
    w.store.put(st);
    const app = await server(w.deps);
    expect((await app.inject({ method: 'GET', url: `/s/${st.splits![0].token}` })).statusCode).toBe(404);
    await app.close();
  });

  it('hardening C10 (UX-8): STOP with a working split link says the links ended and START will not bring them back; still one text, opted out at once', async () => {
    const w = await world();
    await w.split();
    const out = texts(await w.say('STOP'));
    expect(out).toEqual(["You're opted out. I won't message you again. Text START to turn me back on. Your split links have stopped working too, and START won't bring them back."]);
    expect(w.s().profile.stopped).toBe(true);
    // a second STOP: no second confirmation
    expect(texts(await w.say('STOP'))).toEqual([]);
  });

  it('hardening C10 (UX-8): STOP with no working split link is the plain confirmation', async () => {
    const w = await world();
    await w.split();
    await w.say('cancel the dinner split');
    expect(texts(await w.say('STOP'))).toEqual(["You're opted out. I won't message you again. Text START to turn me back on."]);
  });

  it('STOP with no splits writes nothing about splits (every switch off, the record is as before)', async () => {
    const w = await world({ flag: null });
    await w.say('STOP');
    expect(w.s().splits).toBeUndefined();
    const st = w.s();
    const before = JSON.stringify(st);
    endSplitPages(st);
    expect(JSON.stringify(st)).toBe(before);
  });
});

// ---------------------------------------------------------------------------
// 141 / 162: pay links by currency
// ---------------------------------------------------------------------------

describe('141/162: the rails table, per currency', () => {
  const LINKS = {
    monzo: 'https://monzo.me/zq', paypal: 'https://www.paypal.me/zq', revolut: 'https://revolut.me/zq', wise: 'https://wise.com/pay/me/zq',
    cashapp: 'https://cash.app/$zq', paystack: 'https://paystack.com/pay/zq', flutterwave: 'https://flutterwave.com/pay/zq',
  } as const;
  const TABLE: [string, Record<keyof typeof LINKS, boolean>][] = [
    ['GBP', { monzo: true, paypal: true, revolut: true, wise: true, cashapp: false, paystack: false, flutterwave: false }],
    ['NGN', { monzo: false, paypal: false, revolut: false, wise: false, cashapp: false, paystack: false, flutterwave: false }],
    ['USD', { monzo: false, paypal: true, revolut: false, wise: false, cashapp: true, paystack: false, flutterwave: false }],
    ['EUR', { monzo: false, paypal: false, revolut: false, wise: false, cashapp: false, paystack: false, flutterwave: false }],
  ];

  it.each(TABLE)('%s', (currency, want) => {
    for (const [rail, url] of Object.entries(LINKS)) expect(payLinkAllowed(url, currency) !== null, `${currency} ${rail}`).toBe(want[rail as keyof typeof LINKS]);
  });

  it('the lists, the names, Paystack and Flutterwave gone from the hosts', () => {
    expect(payLinkRailsFor('GBP')).toEqual(['monzo', 'paypal', 'revolut', 'wise']);
    expect(payLinkRailsFor('NGN')).toEqual([]);
    expect(payLinkRailsFor('USD')).toContain('cashapp');
    expect(Object.entries(PAY_LINK_RAILS).filter(([, r]) => r.includes('cashapp')).map(([c]) => c)).toEqual(['USD']);
    expect(payLinkNames('GBP')).toBe('Monzo, PayPal, Revolut or Wise');
    expect(payLinkNames('NGN')).toBe('');
    expect(copy.PAY_LINK_NAMES).toBe('Monzo, PayPal, Revolut or Wise');
    expect(PAY_LINK_HOSTS.map((h) => h.host)).not.toContain('paystack.com');
    expect(PAY_LINK_HOSTS.map((h) => h.host)).not.toContain('flutterwave.com');
    expect(payLinkToSave(LINKS.paystack)).toBeNull();
    expect(knownPayHost(LINKS.paystack)).toBe('paystack.com'); // known only to answer it
    expect(knownPayHost('https://example.com/pay/zq')).toBeNull();
    expect(copy.askHow('NG')).not.toMatch(/pay link|paystack|monzo/i);
    // (Rehearsal fix 3: the apps by name, never an example address a phone reads as a link.)
    expect(copy.askHow('GB')).toMatch(/Monzo, PayPal, Revolut or Wise pay link/);
    expect(copy.askHow('GB')).not.toMatch(/\.me\b|\/|https?:/i);
  });
});

describe('141/162: in the chat', () => {
  it('a naira person who sends a pay link is told to send account details; the details that follow are read back', async () => {
    const w = await world({ currency: 'NGN' });
    for (const link of ['monzo.me/zq', 'https://paystack.com/pay/zq', 'https://flutterwave.com/pay/zq', 'https://cash.app/$zq']) {
      if (w.s().flow) await w.say('not now'); // each from a fresh start (three refused tries in one flow close it, as before)
      const out = await w.say(link);
      clean(out);
      expect(texts(out), link).toEqual(['For naira, send me your account details instead.']);
      expect(w.s().payee, link).toBeUndefined();
    }
    const out = await w.say('GTBank 0198765432 Ada Obi');
    expect(texts(out)).toEqual(['Got it: Ada Obi, account ending 5432. Put it on your split pages?']);
    expect(texts(await w.say('yes'))).toEqual(['Saved. Your split pages now show your account ending 5432.']);
    expect(w.s().payee).toMatchObject({ kind: 'ng_bank', nuban: '0198765432', accountName: 'Ada Obi' });
  });

  it('a naira person asked "how should people pay you back" is asked for bank details only, and a link in the answer gets the naira line', async () => {
    const w = await world({ currency: 'NGN' });
    expect(texts(await w.say('add my bank details'))).toEqual([copy.askHow('NG')]);
    expect(texts(await w.say('monzo.me/zq'))).toEqual(['For naira, send me your account details instead.']);
    expect(w.s().flow?.type).toBe('payee');
    expect(w.s().payee).toBeUndefined();
  });

  it('a pound person: Cash App and the removed kinds are refused in one line naming the four; Monzo is read back', async () => {
    const w = await world();
    const refusal = `I can only use a pay link from Monzo, PayPal, Revolut or Wise, so I haven't saved that.`;
    for (const link of ['https://cash.app/$zq', 'https://paystack.com/pay/zq', 'flutterwave.com/pay/zq']) {
      expect(texts(await w.say(link)), link).toEqual([refusal]);
      expect(w.s().payee).toBeUndefined();
    }
    // Any other link is left alone, as before (not a pay link Stash knows).
    expect(texts(await w.say('https://example.com/zq')).join(' ')).not.toContain(refusal);
    expect(texts(await w.say('monzo.me/zq'))).toEqual(['Got it: your Monzo link. Put it on your split pages?']);
  });

  it('a saved Paystack link is kept but not shown; the next split asks once for bank details, which then replace it', async () => {
    const w = await world();
    const now = w.clock.now().toISOString();
    const old: PayeeDetails = { kind: 'link', url: 'https://paystack.com/pay/ada-obi', savedAt: now, confirmedAt: now };
    const st = w.s();
    st.payee = structuredClone(old);
    st.asked = [{ key: PAYEE_ASK_KEY, at: now, outcome: 'answered' }]; // they answered the first question with that link
    w.store.put(st);
    expect(payeeUsable(w.s())).toBe(false);

    const saved = await w.split();
    clean(saved);
    expect(saved.at(-1)!.kind).toBe('question');
    expect(saved.at(-1)!.text).toBe(copy.linkRetired('Paystack', 'GB', 'GBP'));
    expect(saved.map((m) => m.text).join(' ')).not.toContain('paystack.com');
    expect(w.s().payee).toEqual(old); // kept
    const view = buildSplitView(w.s(), w.s().splits![0]);
    expect(view.payee).toBeNull(); // not shown

    expect(texts(await w.say('A KHAN 40-11-62 12344821'))).toEqual(['Got it: A KHAN, account ending 4821. Put it on your split pages?']);
    expect(texts(await w.say('yes'))).toEqual(['Saved. Your split pages now show your account ending 4821. Send your Monzo or PayPal pay link too and I\'ll add a pay button.']);
    expect(w.s().payee).toMatchObject({ kind: 'gb_bank', accountName: 'A KHAN', accountNumber: '12344821' });
    expect(w.s().asked!.find((e) => e.key === PAYEE_BANK_ASK_KEY)?.outcome).toBe('answered');
    // Now usable: the next split asks nothing.
    const next = await w.split('split £30 taxi with Max');
    expect(next[0].text).not.toMatch(/pay you back|split pages/);
  });

  it('the bank-details question is asked once: a later split only says the plain line', async () => {
    const w = await world();
    const now = w.clock.now().toISOString();
    const st = w.s();
    st.payee = { kind: 'link', url: 'https://cash.app/$zq', savedAt: now, confirmedAt: now }; // Cash App on a pound account
    w.store.put(st);
    const first = await w.split();
    expect(first.at(-1)!.text).toBe(copy.linkRetired('Cash App', 'GB', 'GBP'));
    await w.say('not now');
    const second = await w.split('split £30 taxi with Max');
    expect(second[0].text).toContain(copy.LATER);
    expect(second[0].text).not.toContain('?');
    expect(w.s().payee).toMatchObject({ kind: 'link', url: 'https://cash.app/$zq' });
  });
});

// ---------------------------------------------------------------------------
// 143: family words as names
// ---------------------------------------------------------------------------

describe('143: family words are names on a split', () => {
  const TABLE: [string, ReturnType<typeof parseSplitFamily>][] = [
    ['split £60 dinner with mum', { kind: 'new', names: ['Mum'], totalMinor: 6000, label: 'dinner' }],
    ['split £60 dinner with my mum', { kind: 'new', names: ['Mum'], totalMinor: 6000, label: 'dinner' }],
    ['split £60 dinner with mom', { kind: 'new', names: ['Mum'], totalMinor: 6000, label: 'dinner' }],
    ['split £60 with my mum and dad', { kind: 'new', names: ['Mum', 'Dad'], totalMinor: 6000 }],
    ['split £30 taxi with my brother', { kind: 'new', names: ['Brother'], totalMinor: 3000, label: 'taxi' }],
    ['split £30 taxi with my sister and Jay', { kind: 'new', names: ['Sister', 'Jay'], totalMinor: 3000, label: 'taxi' }],
    ['split £40 with nan', { kind: 'new', names: ['Nan'], totalMinor: 4000 }],
    ['split £40 with grandad', { kind: 'new', names: ['Grandad'], totalMinor: 4000 }],
    ['split £40 between me and Dad', { kind: 'new', names: ['Dad'], totalMinor: 4000 }],
    ['my mum owes me £20 for the tickets', { kind: 'owed', name: 'Mum', amountMinor: 2000, label: 'tickets' }],
    ['mum paid me back', { kind: 'paid', name: 'Mum' }],
    ['cancel the split with dad', { kind: 'cancel', name: 'Dad' }],
    // Unchanged: a family word that is not a name.
    ['split up with my brother', null],
    ['split my time between mum and dad', null],
    // (Terra round 3, S5: one person they live or work with is a name now, "my boyfriend" as "Boyfriend". Was null: that was the bug.)
    ['split £60 with my boyfriend', { kind: 'new', totalMinor: 6000, names: ['Boyfriend'] }],
    ['split £60 with my mum yesterday', null],
  ];

  it.each(TABLE)('%s', (text, want) => {
    expect(parseSplitFamily(text)).toEqual(want);
  });

  it('every family word maps to a capitalised name; rules.ts parseSplit itself is unchanged', () => {
    for (const [word, name] of Object.entries(FAMILY_NAMES)) {
      expect(familyName(word)).toBe(name);
      expect(familyName(word.toUpperCase())).toBe(name);
      expect(name).toMatch(/^[A-Z][a-z]+$/);
    }
    expect(parseSplit('split £60 dinner with mum')).toBeNull();
    // A family word in a label: read exactly as before.
    expect(parseSplitFamily('split the mum present £40 with Jay')).toEqual(parseSplit('split the mum present £40 with Jay'));
  });

  it('through the router: read back with "Mum", saved, no contact kept for a family word', async () => {
    const w = await world();
    const back = await w.say('split £60 dinner with mum');
    clean(back);
    expect(texts(back)).toEqual(['Split £60 for dinner: £30 each for you and Mum. Shall I save it?']);
    await w.say('yes');
    const sp = w.s().splits!.at(-1)!;
    expect(sp.people.map((p) => p.name)).toEqual(['Mum']);
    expect((w.s().knowledge ?? []).some((k) => k.kind === 'contact' && k.key === 'mum')).toBe(false);
    expect(texts(await w.say('who owes me')).join(' ')).toContain('Mum');
    expect(texts(await w.say('mum paid me back')).join(' ')).toMatch(/Mum/);
    expect(w.s().splits!.at(-1)!.people[0].status).toBe('paid');
  });

  it('with SPLIT_ENABLED unset the sentence is read exactly as before', async () => {
    const off = await world({ flag: null });
    const a = await off.say('split £60 dinner with mum');
    expect(off.s().splits).toBeUndefined();
    expect(texts(a).join(' ')).not.toContain('Mum. Shall I save it');
  });

  it('bank matching (17.1): the first payment from a bank name asks, a remembered payer name is then sure', () => {
    const share: OpenShare = { splitId: 'sp_1', ref: 'STASH-MM11', name: 'Mum', owedMinor: 3000, leftMinor: 3000, createdDay: MON, createdAt: `${MON}T12:00:00.000Z`, spendKnown: true };
    const credit: CreditIn = { amount: 3000, date: MON, text: 'A KHAN', payer: 'A KHAN', transfer: true, person: true };
    expect(matchCredit(credit, [share]).kind).toBe('ask');
    expect(matchCredit(credit, [{ ...share, aliases: ['A KHAN'] }]).kind).toBe('sure');
  });
});

// ---------------------------------------------------------------------------
// 149: the account name in the read-back, and nowhere else
// ---------------------------------------------------------------------------

describe('149: the read-back shows the account name and the last four; the name reaches no other sink', () => {
  const MARK = 'Zanzibarqo Pelletierxu';
  const MARKS = [MARK, 'Zanzibarqo', 'Pelletierxu'];
  const none = (where: string, blob: string) => { for (const m of MARKS) expect(blob, `${where} holds ${m}`).not.toContain(m); };

  it('the read-back table', () => {
    expect(copy.readBack({ last4: '4821', accountName: 'A KHAN' })).toBe('Got it: A KHAN, account ending 4821. Put it on your split pages?');
    expect(copy.readBack({ last4: '4821', accountName: '  Ada   Obi ' })).toBe('Got it: Ada Obi, account ending 4821. Put it on your split pages?');
    expect(copy.readBack({ last4: '4821' })).toBe('Got it: the account ending 4821. Put it on your split pages?');
    expect(copy.readBack({ last4: '4821', accountName: '' })).toBe('Got it: the account ending 4821. Put it on your split pages?');
    expect(copy.readBack({ railName: 'Monzo' })).toBe('Got it: your Monzo link. Put it on your split pages?');
  });

  it('every sink but the one read-back to the person: model context, model requests, logs, events, the guard log, templates, the thread', async () => {
    const bodies: string[] = [];
    const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ''));
      return new Response(JSON.stringify({ choices: [{ message: { content: 'You have £987.65 left for fun this week.' }, finish_reason: 'stop' }] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const llm = createOpenAiClient({ apiKey: 'k', model: 'gpt-4o-mini', fetchImpl });
    const w = await world({ llm });
    await w.split();
    const sent: OutboundMessage[] = [];
    const say = async (t: string) => { const out = await w.say(t); sent.push(...out); return out; };

    // Typed with the name: one read-back holds it, to the person.
    const back = await say(`${MARK} 40-11-62 87654321`);
    expect(texts(back)).toEqual([`Got it: ${MARK}, account ending 4321. Put it on your split pages?`]);
    clean(back);
    // The thread keeps the masked form.
    expect(w.s().outbox.at(-1)!.text).toBe('Got it: the account ending 4321. Put it on your split pages?');
    none('the model context right after the read-back', JSON.stringify(buildChatContext(w.s(), refresh(w.s(), w.clock.now()))));
    await say('no');
    // The name asked for separately: the same.
    await say('40-11-62 87654321');
    const named = await say(MARK);
    expect(texts(named)).toEqual([`Got it: ${MARK}, account ending 4321. Put it on your split pages?`]);
    expect(w.s().outbox.at(-1)!.text).toBe('Got it: the account ending 4321. Put it on your split pages?');
    await say('yes');
    expect(w.s().payee).toMatchObject({ accountName: MARK });

    // Exactly two sent messages hold it (the two read-backs); nothing else Stash sent does.
    expect(sent.filter((m) => m.text.includes(MARK)).map((m) => m.kind)).toEqual(['question', 'question']);
    for (const m of sent.filter((x) => !x.text.startsWith('Got it:'))) none('another message Stash sent', m.text);
    // The read-back is never a template (a question waits for the window), so no template variable can hold it.
    // (Owner, 3 Dec 2026: outside the window only a fixed nudge with no variables may go, so nothing of the read-back can reach it.)
    expect(KIND_RULES.question).toMatchObject({ outside: 'template', templates: ['stash_question_waiting'] });
    expect(TEMPLATES.stash_question_waiting.vars).toEqual([]);

    // Model calls after it, with the name saved and the read-backs in the thread.
    const calls = bodies.length;
    await say('should I be worried about money this month');
    await say('hmm what about the thing with the stuff');
    expect(bodies.length).toBeGreaterThan(calls);
    for (const b of bodies) none('a model request', b);
    none('the model context', JSON.stringify(buildChatContext(w.s(), refresh(w.s(), w.clock.now()))));
    none('the thread (outbox)', JSON.stringify(w.s().outbox));
    none('the inbox', JSON.stringify(w.s().inbox));
    none('a log line', w.logLines.join('\n'));
    none('an analytics event', JSON.stringify(w.store.listEvents()));
    none('the guard log', JSON.stringify([w.s().guardLog, w.guardEntries]));
    none('the flow', JSON.stringify(w.s().flow ?? null));
  });

  it('Nigeria: name and last four in the read-back; the thread keeps the masked form', async () => {
    const w = await world({ currency: 'NGN' });
    const out = await w.say(`GTBank 0198765432 ${MARK}`);
    expect(texts(out)).toEqual([`Got it: ${MARK}, account ending 5432. Put it on your split pages?`]);
    none('the thread', JSON.stringify(w.s().outbox));
  });
});

// ---------------------------------------------------------------------------
// Review of 17.2 (CHANGES): findings 1 to 6
// ---------------------------------------------------------------------------

describe('review finding 1: STOP in waitlist holding mode ends the pages too', () => {
  it('200, then STOP through createHolding().receive: 404, then START: still 404', async () => {
    const w = await world();
    await w.split();
    const sp = w.s().splits![0];
    const app = await server(w.deps);
    expect((await app.inject({ method: 'GET', url: `/s/${sp.token}` })).statusCode).toBe(200);
    const holding = createHolding({ store: w.store, clock: w.clock, env: {} });
    expect(await holding.receive({ app: 'whatsapp', phone: w.s().profile.phone, text: 'STOP' })).toBe('opted_out');
    expect(w.s().profile.stopped).toBe(true);
    const dead = await app.inject({ method: 'GET', url: `/s/${'A'.repeat(22)}` });
    const after = await app.inject({ method: 'GET', url: `/s/${sp.token}` });
    expect(after.statusCode).toBe(404);
    expect(after.body).toBe(dead.body);
    await w.say('START');
    expect(w.s().profile.stopped).toBe(false);
    expect((await app.inject({ method: 'GET', url: `/s/${sp.token}` })).statusCode).toBe(404);
    // A second STOP in holding mode (already stopped) still ends a page that was live.
    expect(splitLinkLive(w.s().splits![0], w.clock.now())).toBe(false);
    await app.close();
  });
});

describe('review finding 2: a family word is a name only when it is the whole name chunk', () => {
  const TABLE: [string, ReturnType<typeof parseSplitFamily>][] = [
    ["split £60 with Jay's son", null],
    ["split £60 with Jay's mum and Priya", null],
    ['split £60 with my uncle Bob', { kind: 'new', names: ['Bob'], totalMinor: 6000 }],
    ['split £60 with my aunt Sue and Jay', { kind: 'new', names: ['Sue', 'Jay'], totalMinor: 6000 }],
    ['split £60 with father', { kind: 'new', names: ['Dad'], totalMinor: 6000 }],
    ['split £60 with mother', { kind: 'new', names: ['Mum'], totalMinor: 6000 }],
    ['split £60 with nanna', { kind: 'new', names: ['Nan'], totalMinor: 6000 }],
    ['split £60 with my mother', { kind: 'new', names: ['Mum'], totalMinor: 6000 }],
    ['split £60 with my father and Jay', { kind: 'new', names: ['Dad', 'Jay'], totalMinor: 6000 }],
    ["mum's paid me", { kind: 'paid', name: 'Mum' }],
    ["split £60 with mum's friend", null],
  ];
  it.each(TABLE)('%s', (text, want) => expect(parseSplitFamily(text)).toEqual(want));

  it('"with father" is saved as Dad and, like "my mother", never as a contact; "my uncle Bob" saves Bob', async () => {
    const w = await world();
    await w.split('split £60 dinner with father');
    await w.split('split £30 taxi with my mother');
    await w.split('split £20 lunch with my uncle Bob');
    expect(w.s().splits!.map((s) => s.people.map((p) => p.name))).toEqual([['Dad'], ['Mum'], ['Bob']]);
    const contacts = (w.s().knowledge ?? []).filter((k) => k.kind === 'contact').map((k) => k.key);
    expect(contacts).toEqual(['bob']);
    // "Jay's son" is not a split: nothing saved for "Jay's".
    await w.say("split £60 with Jay's son");
    expect(w.s().splits).toHaveLength(3);
    expect(w.s().flow?.type).not.toBe('split');
  });
});

describe('review finding 3: a capital "A" is an initial only directly before a name word', () => {
  const TABLE: [string, 'GB' | 'NG', string][] = [
    ['A Monzo account 40-11-62 12345678 Sam Jones', 'GB', 'Sam Jones'],
    ['Sam Jones 40-11-62 12345678 A Monzo account', 'GB', 'Sam Jones'],
    ['A GTBank 0198765432 Ada Obi', 'NG', 'Ada Obi'],
    ['A KHAN 40-11-62 12344821', 'GB', 'A KHAN'],
    ['name: A KHAN 40-11-62 12344821', 'GB', 'A KHAN'],
    ['Sam A 40-11-62 12344821', 'GB', ''],
    ['A Barclays 40-11-62 12344821', 'GB', ''],
    ['a Khan 40-11-62 12344821', 'GB', ''],
  ];
  it.each(TABLE)('%s', (text, country, name) => {
    const p = parsePayee(text, country);
    expect('refused' in p ? null : p.kind === 'link' ? null : p.accountName).toBe(name);
  });

  it('the answer to "What name is on that account?": "A KHAN" is a name, "Sam A" is not', async () => {
    const w = await world();
    await w.say('sort code 40-11-62 account number 12344821');
    expect(texts(await w.say('A KHAN'))).toEqual(['Got it: A KHAN, account ending 4821. Put it on your split pages?']);
  });
});

describe('review finding 4: the thread records the masked read-back from the start', () => {
  it('no write of the record, at any moment, holds the name in the thread; the person and the simulator stream get the full words', async () => {
    const w = await world();
    await w.split();
    const NAME = 'Quillonby Ferrantez';
    const threads: string[] = [];
    const putReal = w.store.put.bind(w.store);
    w.store.put = (st: UserState) => { threads.push(JSON.stringify(st.outbox)); return putReal(st); };
    const streamed: string[] = [];
    const off = w.store.onChange((e) => { if (e.type === 'message') streamed.push(e.message.text); });
    const out = await w.say(`${NAME} 40-11-62 87654321`);
    off();
    w.store.put = putReal;
    const full = `Got it: ${NAME}, account ending 4321. Put it on your split pages?`;
    expect(texts(out)).toEqual([full]);
    expect(streamed).toEqual([full]);
    expect(threads.length).toBeGreaterThan(0);
    for (const t of threads) expect(t).not.toContain('Quillonby');
    expect(w.s().outbox.at(-1)).toMatchObject({ text: 'Got it: the account ending 4321. Put it on your split pages?', delivery: { ok: true } });
  });
});

describe('review finding 5: the bank-details question after a removed link is asked once, ignored or not', () => {
  it('asked, ignored (no answer), next splits only say the plain line', async () => {
    const w = await world();
    const now = w.clock.now().toISOString();
    const st = w.s();
    st.payee = { kind: 'link', url: 'https://paystack.com/pay/ada', savedAt: now, confirmedAt: now };
    w.store.put(st);
    const first = await w.split();
    expect(first.at(-1)!.text).toBe(copy.linkRetired('Paystack', 'GB', 'GBP'));
    for (const [i, t] of ['split £30 taxi with Max', 'split £20 lunch with Ola', 'split £10 coffee with Tom'].entries()) {
      w.clock.set(new Date(w.clock.now().getTime() + (i + 1) * 3 * 24 * 3600_000).toISOString()); // days apart: the first went unanswered
      const next = await w.split(t);
      expect(next[0].text, t).toContain(copy.LATER);
      expect(next[0].text, t).not.toContain("can't go on your split pages");
    }
    expect(w.s().asked!.filter((e) => e.key === PAYEE_BANK_ASK_KEY)).toHaveLength(1);
  });
});

describe('review finding 6: bank details beside a link that cannot be used are read back, with one line about the link', () => {
  it('naira: details used, the link line first, saved on a yes', async () => {
    const w = await world({ currency: 'NGN' });
    await w.say('add my bank details');
    const out = await w.say('GTBank 0198765432 Ada Obi or paystack.com/pay/ada');
    clean(out);
    expect(texts(out)).toEqual(["I can't use that link for naira, so I'll use your account details. Got it: Ada Obi, account ending 5432. Put it on your split pages?"]);
    expect(w.s().outbox.at(-1)!.text).toBe("I can't use that link for naira, so I'll use your account details. Got it: the account ending 5432. Put it on your split pages?");
    await w.say('yes');
    expect(w.s().payee).toEqual(expect.objectContaining({ kind: 'ng_bank', nuban: '0198765432', accountName: 'Ada Obi' }));
    expect(w.s().payee).not.toHaveProperty('linkDropped');
  });

  it('pounds with a Cash App link: the same; a link alone is still refused', async () => {
    const w = await world();
    await w.say('add my bank details');
    expect(texts(await w.say('Sam Jones 40-11-62 12345678 or cash.app/$sam')))
      .toEqual(["I can't use that link, so I'll use your account details. Got it: Sam Jones, account ending 5678. Put it on your split pages?"]);
    expect(parsePayee('cash.app/$sam', 'GB')).toEqual({ refused: 'link_host' });
    expect(parsePayee('paystack.com/pay/ada', 'NG')).toEqual({ refused: 'link_naira' });
    // An allowed link still wins over details, as before.
    expect(parsePayee('monzo.me/sam 40-11-62 12345678 Sam Jones', 'GB')).toEqual({ kind: 'link', url: 'https://monzo.me/sam' });
  });
});

// ---------------------------------------------------------------------------
// Review of 17.2, rework round 2: the word after a family word is a name only when it is a capitalised first name
// ---------------------------------------------------------------------------

describe('rework 2: a sign-off after a family word never becomes the name', () => {
  // Every sign-off the re-review named, in lower case and with a capital: the family name is kept, as at f0f65ba0.
  const SIGN_OFFS = ['x', 'xx', 'lol', 'haha', 'yeah', 'ok', 'tho', 'babe', 'asap', 'pls', 'please', 'mate'];
  const cases: [string, string][] = [];
  for (const w of SIGN_OFFS) {
    const cap = w[0].toUpperCase() + w.slice(1);
    cases.push([`split £60 with my sister ${w}`, 'Sister'], [`split £60 with mum ${w}`, 'Mum'], [`split £60 with my dad ${cap}`, 'Dad']);
  }
  it.each(cases)('%s', (text, name) => {
    expect(parseSplitFamily(text)).toEqual({ kind: 'new', names: [name], totalMinor: 6000 });
  });

  it('the re-review sentences, word for word', () => {
    const want = (n: string) => ({ kind: 'new', names: [n], totalMinor: 6000 });
    expect(parseSplitFamily('split £60 with my sister x')).toEqual(want('Sister'));
    expect(parseSplitFamily('split £60 with mum xx')).toEqual(want('Mum'));
    expect(parseSplitFamily('split £60 with my mum lol')).toEqual(want('Mum'));
    expect(parseSplitFamily('split £60 with mum haha')).toEqual(want('Mum'));
    expect(parseSplitFamily('split £60 with mum yeah')).toEqual(want('Mum'));
    expect(parseSplitFamily('split £60 with my dad ok')).toEqual(want('Dad'));
    expect(parseSplitFamily('split £60 with my sister tho')).toEqual(want('Sister'));
    expect(parseSplitFamily('split £60 with mum babe')).toEqual(want('Mum'));
    expect(parseSplitFamily('split £60 with my mum asap')).toEqual(want('Mum'));
  });

  it('a lower-case word after it is not a name either; a capitalised first name is ("my uncle Bob"); another day still is not a split', () => {
    expect(parseSplitFamily('split £60 with my sister jay')).toEqual({ kind: 'new', names: ['Sister'], totalMinor: 6000 });
    expect(parseSplitFamily('split £60 with my uncle Bob')).toEqual({ kind: 'new', names: ['Bob'], totalMinor: 6000 });
    expect(parseSplitFamily('split £60 with my aunt Sue and Jay')).toEqual({ kind: 'new', names: ['Sue', 'Jay'], totalMinor: 6000 });
    expect(parseSplitFamily('split £60 with my mum tomorrow')).toBeNull();
    expect(parseSplitFamily('split £60 with my mum yesterday')).toBeNull();
  });

  it('through the router: "my sister x" is saved owed by Sister, and no contact "x" is kept', async () => {
    const w = await world();
    const back = await w.say('split £60 dinner with my sister x');
    expect(texts(back)).toEqual(['Split £60 for dinner: £30 each for you and Sister. Shall I save it?']);
    await w.say('yes');
    expect(w.s().splits!.at(-1)!.people.map((p) => p.name)).toEqual(['Sister']);
    expect((w.s().knowledge ?? []).filter((k) => k.kind === 'contact')).toEqual([]);
  });
});

describe('rework 2: "Nana" with a capital is a first name; "nana" and "my nana" are Nan', () => {
  const TABLE: [string, string[]][] = [
    ['split £60 with Nana and Kofi', ['Nana', 'Kofi']],
    ['split £60 with Kofi and Nana', ['Kofi', 'Nana']],
    ['split £60 with Nana', ['Nana']],
    ['split £60 with nana and Kofi', ['Nan', 'Kofi']],
    ['split £60 with my nana', ['Nan']],
    ['split £60 with my Nana', ['Nan']],
  ];
  it.each(TABLE)('%s', (text, names) => expect(parseSplitFamily(text)).toEqual({ kind: 'new', names, totalMinor: 6000 }));

  it('"Nana" is kept as a contact like any first name; "my nana" is not', async () => {
    const w = await world();
    await w.split('split £60 dinner with Nana and Kofi');
    await w.split('split £20 lunch with my nana');
    expect(w.s().splits!.map((s) => s.people.map((p) => p.name))).toEqual([['Nana', 'Kofi'], ['Nan']]);
    expect((w.s().knowledge ?? []).filter((k) => k.kind === 'contact').map((k) => k.key).sort()).toEqual(['kofi', 'nana']);
  });
});
