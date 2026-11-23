// Owner test, 20 Nov 2026 23:32-23:35 UTC (iMessage): "Got it: Muhammad usman, account ending 4321. Put it on your split pages?" was
// asked, a £1 transfer came in between, and the owner's inline "Yes" to the pay-back question got "That question has closed, so I
// haven't used that answer."; "Put it in split pages" then got "I'm not sure what you mean." Owner: replying to an earlier text should
// work, coming back after a while should carry on where you left off, and when a lot comes in at once each question can be answered by
// replying to it (brain/shelf.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DETAILS, world, type World } from './support/sendWorld';
import { transportWorld } from './support/transportWorld';
import { handleInbound } from '../src/brain/router';
import { recordInbound } from '../src/transport/outbox';
import { INLINE_CLOSED_LINE } from '../src/brain/inlineReply';
import { RESUME_SEND, STALE_SEND, STILL_FROM_EARLIER, KEPT_ASIDE } from '../src/copy/interrupt';
import { SHELF_KEEP_MS } from '../src/brain/shelf';
import type { OutboundMessage } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

const PAYBACK = 'Account name is Muhammad usman 121342 and 12463857';
const PAYBACK_Q = 'Got it: the account ending 3857. Put it on your split pages?';

/** One iMessage text, `secs` after the last one; `to`: an exact inline reply to that Stash message. What Stash said back. */
async function im(w: World, text: string, to?: OutboundMessage, secs = 30): Promise<string> {
  w.deps.clock.set(new Date(w.deps.clock.now().getTime() + secs * 1000).toISOString());
  const n = w.s().outbox.length;
  recordInbound(w.deps.store, w.deps.clock, w.userId, text, 'imessage', to ? { replyTo: { from: 'stash', id: to.id, at: to.at } } : {});
  await handleInbound(w.deps, { userId: w.userId, text, channel: 'imessage', alreadyRecorded: true });
  await w.flush();
  return w.s().outbox.slice(n).map((m) => m.text).join('\n');
}
const asked = (w: World, starts: string): OutboundMessage => [...w.s().outbox].reverse().find((m) => m.text.includes(starts))!;
const payments = (w: World) => w.paths('/payment_initiation/payment/create').length;
const savedPayback = (w: World) => JSON.stringify(w.s()).includes('"accountNumber":"12463857"') && !w.s().flow;

async function paybackAsked(): Promise<World> {
  const w = await world({ env: { SPLIT_ENABLED: '1' } });
  await im(w, 'Add my pay back details');
  expect(await im(w, PAYBACK)).toBe(PAYBACK_Q);
  return w;
}

describe('the owner\'s chat: a reply to the pay-back question after a transfer in between', () => {
  it('the inline "Yes" saves the pay-back details', async () => {
    const w = await paybackAsked();
    const q = asked(w, PAYBACK_Q);
    expect(await im(w, 'send £20 to Jay for dinner')).toMatch(/sort code/);
    await im(w, DETAILS);
    expect(await im(w, 'no')).toContain('nothing sent');
    const out = await im(w, 'Yes', q);
    expect(out).not.toContain(INLINE_CLOSED_LINE);
    expect(out).toMatch(/^Saved\. Your split pages now show your account ending 3857/);
    expect(payments(w)).toBe(0);
  });

  it('once the transfer is over, the pay-back question is offered again, and a plain yes then saves it', async () => {
    const w = await paybackAsked();
    await im(w, 'send £20 to Jay for dinner');
    await im(w, DETAILS);
    const out = await im(w, 'no');
    expect(out).toContain('nothing sent');
    expect(out).toContain(`${STILL_FROM_EARLIER} ${PAYBACK_Q}`);
    expect(await im(w, 'yes')).toMatch(/^Saved\./);
    expect(payments(w)).toBe(0);
  });

  it('offered again only once: after another unrelated text it waits quietly for a reply', async () => {
    const w = await paybackAsked();
    await im(w, 'send £20 to Jay for dinner');
    await im(w, DETAILS);
    await im(w, 'no');
    const next = await im(w, 'how much can I spend today?');
    // (Production readiness R4-4: this person's week is £0 with nothing spent, now explained rather than "£0 to spend today".)
    expect(next).toMatch(/to spend today|Your week is £0 for now/);
    expect(next).not.toContain(STILL_FROM_EARLIER);
  });

  it('"Put it in split pages" with nothing open picks the question back up instead of "I\'m not sure"', async () => {
    const w = await paybackAsked();
    await im(w, 'how much can I spend today?');
    const out = await im(w, 'Put it in split pages');
    expect(out).not.toMatch(/not sure what you mean/);
    expect(out).toBe(`${STILL_FROM_EARLIER} ${PAYBACK_Q}`);
    expect(await im(w, 'yes')).toMatch(/^Saved\./);
  });

  it('"where were we" picks it back up too', async () => {
    const w = await paybackAsked();
    await im(w, 'how much can I spend today?');
    expect(await im(w, 'where were we?')).toBe(`${STILL_FROM_EARLIER} ${PAYBACK_Q}`);
  });

  it('the let-go line says the question is kept (iMessage)', async () => {
    const w = await paybackAsked();
    const out = await im(w, 'how much can I spend today?');
    expect(out).toContain(KEPT_ASIDE);
    expect(w.s().shelf?.map((e) => e.key)).toEqual(['flow:payee']);
  });
});

describe('payments picked back up are always asked again first', () => {
  it('an inline yes to a read-back another question replaced: the read-back again, no payment; a yes then sends the link', async () => {
    const w = await world({ env: { SPLIT_ENABLED: '1' } });
    await im(w, 'send £20 to Jay for dinner');
    await im(w, DETAILS);
    const readBack = asked(w, 'Send £20 to Jay');
    await im(w, 'Add my pay back details');
    await im(w, PAYBACK);
    const out = await im(w, 'yes', readBack);
    expect(out.startsWith(`${RESUME_SEND}\n\n${readBack.text}`)).toBe(true);
    expect(payments(w)).toBe(0);
    // The pay-back question it replaced is kept in its turn.
    expect(w.s().shelf?.map((e) => e.key)).toContain('flow:payee');
    expect(await im(w, 'yes')).toMatch(/Tap to approve the £20/);
    expect(payments(w)).toBe(1);
  });

  it('an inline no to a set-aside read-back: nothing sent', async () => {
    const w = await world({ env: { SPLIT_ENABLED: '1' } });
    await im(w, 'send £20 to Jay for dinner');
    await im(w, DETAILS);
    const readBack = asked(w, 'Send £20 to Jay');
    await im(w, 'Add my pay back details');
    expect(await im(w, 'no', readBack)).toMatch(/nothing sent/i);
    expect(payments(w)).toBe(0);
  });

  it('a read-back answered two hours later, nothing in between: asked again (no payment), then a yes sends the link', async () => {
    const w = await world();
    await im(w, 'send £20 to Jay for dinner');
    const readBack = (await im(w, DETAILS)).split('\n').at(-1)!;
    const out = await im(w, 'yes', undefined, 2 * 3600);
    expect(out).toBe(`${STALE_SEND}\n\n${readBack}`);
    expect(payments(w)).toBe(0);
    expect(await im(w, 'yes')).toMatch(/Tap to approve the £20/);
    expect(payments(w)).toBe(1);
  });

  it('a yes to a read-back that was answered "no" is never used', async () => {
    const w = await world();
    await im(w, 'send £20 to Jay for dinner');
    await im(w, DETAILS);
    const readBack = asked(w, 'Send £20 to Jay');
    await im(w, 'no');
    expect(await im(w, 'yes', readBack)).toBe(INLINE_CLOSED_LINE);
    expect(payments(w)).toBe(0);
  });
});

describe('coming back after a while', () => {
  it('a yes three hours later to the pay-back question (still the last thing said) saves it, never "timed out"', async () => {
    const w = await paybackAsked();
    const out = await im(w, 'yes', undefined, 3 * 3600);
    expect(out).toMatch(/^Saved\./);
    expect(savedPayback(w)).toBe(true);
  });

  it('a question set aside more than a day ago is not picked back up', async () => {
    const w = await paybackAsked();
    const q = asked(w, PAYBACK_Q);
    await im(w, 'how much can I spend today?');
    const out = await im(w, 'yes', q, SHELF_KEEP_MS / 1000 + 60);
    expect(out).toBe(INLINE_CLOSED_LINE);
    expect(w.s().shelf).toBeUndefined();
  });
});

describe('a lot at once: each question answered by replying to it', () => {
  it('a split and a send in a row, then a reply to each', async () => {
    const w = await world({ env: { SPLIT_ENABLED: '1' } });
    await im(w, 'send £20 to Jay for dinner', undefined, 2);
    await im(w, DETAILS, undefined, 2);
    const readBack = asked(w, 'Send £20 to Jay');
    await im(w, 'Add my pay back details', undefined, 2);
    await im(w, PAYBACK, undefined, 2);
    const payQ = asked(w, PAYBACK_Q);
    // Reply to the first question (the payment): asked again first; then the pay-back question by replying to it.
    expect(await im(w, 'yes', readBack)).toContain(RESUME_SEND);
    expect(await im(w, 'yes', payQ)).toMatch(/^Saved\./);
    expect(payments(w)).toBe(0);
  });
});

describe('unchanged where a message cannot be replied to', () => {
  it('the simulator keeps the let-go line and keeps nothing', async () => {
    const w = await world({ env: { SPLIT_ENABLED: '1' } });
    await w.say('Add my pay back details');
    await w.say(PAYBACK);
    const out = await w.say('how much can I spend today?');
    expect(out).not.toContain(KEPT_ASIDE);
    expect(w.s().shelf).toBeUndefined();
  });
});

describe('through the real LoopMessage webhook', () => {
  it('an inline reply (reply_to_id) to the interrupted pay-back question saves it', async () => {
    const w = await transportWorld({ switches: ['SPLIT_ENABLED'] });
    const sec = (n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
    const sent = () => w.imSent().map((b) => String(b.text));
    sec(20); await w.loop('Add my pay back details', 'in1');
    sec(20); await w.loop(PAYBACK, 'in2');
    const q = [...w.s().outbox].reverse().find((m) => m.text === PAYBACK_Q)!.delivery!.providerId!;
    sec(20); await w.loop('how much can I spend today?', 'in3');
    sec(20); await w.loop('Yes', 'in4', { reply_to_id: q });
    expect(sent().at(-1)).toMatch(/^Saved\. Your split pages now show your account ending 3857/);
  });
});
