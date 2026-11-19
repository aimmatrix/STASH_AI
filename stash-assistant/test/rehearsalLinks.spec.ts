// Rehearsal fix 3 (19 Nov live run): iMessage cuts any link it finds into a bubble of its own (and fetches a preview first), so the
// example "monzo.me/yourname" in our pay-back question tore it in half, and the message to forward landed in the middle of it.
//  - our own copy holds no example a phone reads as a link (the apps are named instead);
//  - after a split is saved: what was saved, then the message to forward and its link, then the pay-back question LAST, whole;
//  - the request and QR asks keep their question whole;
//  - on iMessage, the message after one holding a link waits a little longer, so the link's bubble lands first.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createSender } from '../src/transport';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import * as payee from '../src/copy/payee';
import { signUp } from './support/signUp';
import { providerFetch, TRANSPORT_ENV, transportWorld } from './support/transportWorld';
import type { Deps, OutboundMessage } from '../src/types';

afterEach(() => vi.unstubAllEnvs());

/** A bare web address a phone turns into a link bubble ("monzo.me/yourname", "paypal.me"), outside a real https link or an email. */
const LINKISH = /(?<![@\w./-])(?:[a-z0-9-]+\.)+(?:me|com|co\.uk|uk|io|app|ly|org|net)(?:\/\S*)?(?![\w@])/i;
const bareLinks = (t: string) => t.replace(/https?:\/\/\S+/g, '').replace(/\S+@\S+/g, '').match(LINKISH);
/** A real link may only END a line: nothing of the same sentence after it on that line. */
const linkMidLine = (t: string) => /https?:\/\/\S+[ \t]+\S/.test(t);

async function world() {
  vi.stubEnv('SPLIT_ENABLED', '1');
  vi.stubEnv('REQUESTS_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example', log: () => {} };
  const { userId } = await signUp(deps, { name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  refresh(st, clock.now());
  store.put(st);
  clock.set(londonAt('2026-11-09', '12:00').toISOString());
  const say = async (text: string): Promise<OutboundMessage[]> => { clock.set(new Date(clock.now().getTime() + 60_000).toISOString()); return handleInbound(deps, { userId, text, channel: 'simulator' }); };
  return { say, s: () => store.require(userId) };
}

describe('rehearsal 3: an example is never a link, and a sentence is never torn', () => {
  it('the pay-back question names the apps, with nothing a phone reads as a link', () => {
    for (const t of [payee.askHow('GB'), payee.askHow('NG'), payee.linkRetired('Paystack', 'GB', 'GBP'), payee.LATER]) {
      expect(bareLinks(t), t).toBeNull();
      expect(t).not.toMatch(/https?:/);
    }
    expect(payee.askHow('GB')).toBe('How should people pay you back? Send your Monzo, PayPal, Revolut or Wise pay link, or your sort code, account number and the name on the account.');
  });

  it('split saved: what was saved, then the message to forward with its link, then the question last, whole', async () => {
    const w = await world();
    await w.say('split 48 dinner with jay');
    const out = await w.say('yes');
    console.log(`REPLY split yes: ${out.map((m) => m.text).join(' || ')}`);
    expect(out).toHaveLength(3);
    expect(out[0].text).toMatch(/Split saved: Jay owes you £24\.\n\nForward the next message and its link to Jay\.$/);
    expect(out[0].text).not.toMatch(/\?|https?:/);
    expect(out[1].text).toMatch(/^Dinner, £24\. Pay me here: https:\/\/stash\.example\/s\/\S+$/);
    expect(out[2]).toMatchObject({ kind: 'question', text: payee.askHow('GB') });
    for (const m of out) { expect(bareLinks(m.text), m.text).toBeNull(); expect(linkMidLine(m.text), m.text).toBe(false); }
  });

  it('the request and pay-QR asks keep their question whole, with no example link', async () => {
    const w = await world();
    const req = await w.say('can you create me a request for £20');
    const qr = await w.say('pull up my payment profile');
    console.log(`REPLY request: ${req.map((m) => m.text).join(' || ')}`);
    console.log(`REPLY qr: ${qr.map((m) => m.text).join(' || ')}`);
    for (const out of [req, qr]) {
      expect(out).toHaveLength(1);
      expect(out[0].text.endsWith(payee.askHow('GB'))).toBe(true);
      expect(bareLinks(out[0].text)).toBeNull();
    }
  });
});

describe('rehearsal 3: on iMessage the message after a link waits for the link bubble', () => {
  it('a link message, then a question: the question starts at least the link gap later; plain messages keep the short gap', async () => {
    const w = await transportWorld();
    const { calls, fetchImpl } = providerFetch();
    const send = createSender({ store: w.store, clock: w.clock, env: TRANSPORT_ENV, fetchImpl, retryDelaysMs: [0, 0], orderGapMs: 20, linkGapMs: 250 });
    await send(w.userId, 'reply', 'Split saved: Jay owes you £24.');
    await send(w.userId, 'reply', 'Dinner, £24. Pay me here: https://stash.example/s/abc');
    await send(w.userId, 'question', 'How should people pay you back?');
    const sent = calls.filter((c) => c.url.endsWith('/message/send/'));
    expect(sent.map((c) => c.body.text)).toEqual(['Split saved: Jay owes you £24.', 'Dinner, £24. Pay me here: https://stash.example/s/abc', 'How should people pay you back?']);
    expect(sent[1].at - sent[0].at).toBeLessThan(200);
    expect(sent[2].at - sent[1].at).toBeGreaterThanOrEqual(240);
  });
});
