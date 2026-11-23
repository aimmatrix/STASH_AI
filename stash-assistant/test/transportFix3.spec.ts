// Third review of the transport push (branch feat/ahr-transport-fix3): the final duplicate-text rule (server/dedupe.ts), with the re-send
// machinery removed. Every scenario the third reviewer reproduced (C1, H1-H5, M1, L1, the merged photo text) and the full decision table,
// through the real webhook routes with a fake provider fetch (the merged photo text through receiveInbound, the simulator's way in, with
// fake timers for the photo wait).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TRY_AGAIN_LINES } from '../src/server/dedupe';
import { receiveInbound } from '../src/server/inbound';
import { LAST_REPLY_AGAIN, TURN_FAILED } from '../src/copy/turn';
import { findFailed, findOff } from '../src/copy/find';
import { createRecordingSender, threadLength } from '../src/transport/outbox';
import { opsCounts, resetOpsCounts } from '../src/opsCounters';
import { createStore } from '../src/store/store';
import { addDays, createClock, londonAt } from '../src/clock';
import { FakeLlm } from '../src/brain/llm';
import { refresh } from '../src/brain/context';
import { transportWorld } from './support/transportWorld';
import { signUp } from './support/signUp';
import type { Deps, OutboundMessage, VisionImage, WaitTimers } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

type World = Awaited<ReturnType<typeof transportWorld>>;
const SANDWICH = 'spent £4.50 on a sandwich';
const GOT_IT = /^Got it, £4\.50 on a sandwich/;
const KETTLE = 'find me a kettle under £30';
const sec = (w: World, n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
const pause = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const cash = (w: World) => w.s().txns.filter((t) => t.type === 'cash_manual').length;
const isSend = (url: string, body: Record<string, unknown>) => (url.endsWith('/message/send/') && typeof body.text === 'string') || url.includes('Messages.json');
const bodyText = (body: Record<string, unknown>) => String(body.text ?? body.Body ?? '');
/** Every text the provider was asked to send, in order (refused and timed-out tries included). */
const asked = (w: World) => w.calls.filter((c) => isSend(c.url, c.body)).map((c) => bodyText(c.body));
/** What the person actually received: Stash's messages the provider accepted, in order. */
const received = (w: World) => w.s().outbox.filter((m) => m.delivery?.ok === true).map((m) => m.text);
const inboxCount = (w: World, text: string) => w.s().inbox.filter((m) => m.text === text).length;

/** The first provider send is held in flight until `release()`; then the provider refuses it (400). */
function holdThenRefuse(w: World): { release: () => void; reached: Promise<void> } {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  let reach: () => void = () => {};
  const reached = new Promise<void>((r) => { reach = r; });
  let armed = true;
  let refuse = false;
  w.provider.hold = (url, body) => { if (!armed || !isSend(url, body)) return undefined; armed = false; refuse = true; reach(); return gate; };
  w.provider.fail = (url, body) => {
    if (!refuse || !isSend(url, body)) return undefined;
    refuse = false;
    return new Response(JSON.stringify({ success: false }), { status: 400 });
  };
  return { release, reached };
}
/** The first provider send is held in flight until `release()` (then accepted). */
function holdNextSend(w: World): { release: () => void; reached: Promise<void> } {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  let reach: () => void = () => {};
  const reached = new Promise<void>((r) => { reach = r; });
  let armed = true;
  w.provider.hold = (url, body) => { if (!armed || !isSend(url, body)) return undefined; armed = false; reach(); return gate; };
  return { release, reached };
}
/** The provider answers the next `n` sends with `status`. */
function failSends(w: World, n: number, status: number): void {
  let left = n;
  w.provider.fail = (url, body) => {
    if (left <= 0 || !isSend(url, body)) return undefined;
    left -= 1;
    return new Response(JSON.stringify({ success: false, message: 'no' }), { status });
  };
}
/** The next send through the sender throws (the turn fails: router.ts turnFailed rolls it back and says TURN_FAILED). */
function throwNextSend(w: World): void {
  const real = w.deps.send;
  let armed = true;
  const wrapped = (async (...a: Parameters<typeof real>) => {
    if (armed) { armed = false; throw new Error('provider exploded'); }
    return real(...a);
  }) as typeof real;
  if (real.route) wrapped.route = real.route;
  w.deps.send = wrapped;
}
/** Puts one Stash message in the thread, as if sent and accepted by LoopMessage. */
function stashSaid(w: World, text: string, providerId: string): OutboundMessage {
  const st = w.s();
  const m: OutboundMessage = {
    id: `out_${providerId}`, userId: w.userId, kind: 'reply', text, at: w.clock.now().toISOString(), inMark: threadLength(st).inbox,
    delivery: { channel: 'imessage', ok: true, providerId },
  };
  st.outbox.push(m);
  w.store.put(st);
  return m;
}

describe('C1. a copy that waited never wipes the record: later copies within 30 s are still dropped', () => {
  for (const n of [3, 4, 5]) {
    it(`${n} copies of a spend whose reply was refused (copy 2 at 1 s waits; the rest at 6 s, 9 s, ...): one cash row, the reply asked for once`, async () => {
      const w = await transportWorld({ webhookWaitMs: 20 });
      const h = holdThenRefuse(w);
      await w.loop(SANDWICH, 'a1');
      await h.reached;
      sec(w, 1);
      await w.loop(SANDWICH, 'a2'); // the first is still being answered: it waits
      h.release();
      await vi.waitFor(() => expect(opsCounts().duplicateTexts).toBe(1));
      for (let k = 3; k <= n; k += 1) {
        sec(w, k === 3 ? 5 : 3);
        await w.loop(SANDWICH, `a${k}`);
      }
      await pause();
      expect(cash(w)).toBe(1);
      expect(opsCounts().duplicateTexts).toBe(n - 1);
      expect(asked(w).filter((t) => GOT_IT.test(t))).toHaveLength(1);
      expect(inboxCount(w, SANDWICH)).toBe(1);
    });
  }
});

describe('H1 / M1. nothing old is ever re-sent after a newer reply', () => {
  // Production readiness R5-1 (23 Nov 2026): a reply that never reached the person now goes again ONCE when they next text, flagged
  // ("My last message may not have reached you. Here it is again:") and BEFORE the answer to the new text, never after it. So the refused
  // "Got it" below now arrives once, flagged, ahead of "Removed" / the taxi reply (these two tests pinned that it never arrived at all).
  it('undo: first reply refused, a copy waits, "undo" comes: the lost "Got it" goes once, flagged, before "Removed"; never after it; no rows', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const h = holdThenRefuse(w);
    await w.loop(SANDWICH, 'a1');
    await h.reached;
    sec(w, 1);
    await w.loop(SANDWICH, 'a2');
    sec(w, 1);
    await w.loop('undo', 'u1');
    h.release();
    await vi.waitFor(() => expect(received(w).some((t) => /^Removed/.test(t))).toBe(true));
    await pause(100);
    expect(cash(w)).toBe(0);
    expect(received(w).filter((t) => GOT_IT.test(t))).toHaveLength(1); // the stored reply, delivered by the flagged resend
    expect(asked(w).filter((t) => GOT_IT.test(t))).toHaveLength(1); // the refused first try only (the resend starts with its flag line)
    const again = asked(w).findIndex((t) => t.startsWith(`${LAST_REPLY_AGAIN}\n\nGot it, £4.50 on a sandwich`));
    expect(again).toBeGreaterThan(0);
    expect(asked(w).filter((t) => t.startsWith(LAST_REPLY_AGAIN))).toHaveLength(1);
    expect(again).toBeLessThan(asked(w).findIndex((t) => /^Removed/.test(t)));
    expect(asked(w).at(-1)).toMatch(/^Removed/);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('taxi: first reply refused, a copy waits, a taxi spend comes: the lost reply goes once, flagged, then the taxi reply last; two rows', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const h = holdThenRefuse(w);
    await w.loop(SANDWICH, 'a1');
    await h.reached;
    sec(w, 1);
    await w.loop(SANDWICH, 'a2');
    sec(w, 1);
    await w.loop('spent £10 on a taxi', 'b1');
    h.release();
    await vi.waitFor(() => expect(cash(w)).toBe(2));
    await pause(100);
    expect(cash(w)).toBe(2);
    expect(asked(w).filter((t) => GOT_IT.test(t))).toHaveLength(1);
    expect(asked(w).at(-1)).toMatch(/taxi/);
    expect(received(w).filter((t) => /sandwich/.test(t))).toHaveLength(1); // the stored reply, delivered once by the flagged resend
    expect(asked(w).filter((t) => t.startsWith(LAST_REPLY_AGAIN))).toHaveLength(1);
    expect(asked(w).findIndex((t) => t.startsWith(LAST_REPLY_AGAIN))).toBeLessThan(asked(w).length - 1);
  });

  it('M1: a split "yes" whose first reply failed: the copy is dropped, so nothing arrives out of order', async () => {
    const w = await transportWorld({ switches: ['SPLIT_ENABLED'] });
    await w.loop('split £60 dinner with Jay and Priya', 'p1');
    sec(w, 60);
    const before = asked(w).length;
    failSends(w, 1, 400);
    await w.loop('yes', 'y1');
    const afterFirst = asked(w).slice(before);
    sec(w, 5);
    await w.loop('yes', 'y2');
    await pause();
    // (Rehearsal fix 3: the pay-back question is now a message of its own, delivered after the forward message. A "yes" 5 s later
    // comes after a delivered question, so it runs as a text of its own (rule 3): it never saves the split again, and nothing
    // already sent (the saved line, the message to forward) is sent again.)
    const late = asked(w).slice(before + afterFirst.length);
    for (const t of afterFirst) expect(late).not.toContain(t);
    expect(late.some((t) => /Pay me here/.test(t))).toBe(false);
    expect(w.s().splits ?? []).toHaveLength(1);
  });
});

describe('H2 / H4. a reply that failed late, or may have gone, is never sent twice and the copy is dropped', () => {
  it('H2: accepted, then LoopMessage reports it failed; a copy at 8 s is dropped and nothing is sent or logged again', async () => {
    const w = await transportWorld();
    await w.loop(SANDWICH, 'a1');
    const pid = w.s().outbox.at(-1)?.delivery?.providerId;
    await w.loopRaw({ event: 'message_failed', message_id: pid, webhook_id: 'wf1', contact: '+447700900123', error_code: 100 });
    expect(w.s().outbox.at(-1)?.delivery?.ok).toBe(false);
    const n = asked(w).length;
    sec(w, 8);
    await w.loop(SANDWICH, 'a2');
    await pause();
    expect(cash(w)).toBe(1);
    expect(asked(w).length).toBe(n);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('H4: the first reply timed out ("may have gone"); a copy at 5 s is dropped and the reply is asked for exactly once', async () => {
    const w = await transportWorld();
    let armed = true;
    w.provider.fail = (url, body) => {
      if (!armed || !isSend(url, body)) return undefined;
      armed = false;
      const e = new Error('aborted');
      e.name = 'AbortError';
      throw e;
    };
    await w.loop(SANDWICH, 'a1');
    sec(w, 5);
    await w.loop(SANDWICH, 'a2');
    await pause();
    expect(cash(w)).toBe(1);
    expect(asked(w).filter((t) => GOT_IT.test(t))).toHaveLength(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });
});

describe('H5. a masked message is never sent in its stored (masked) form', () => {
  it('a reply masked in the thread is refused; a copy is dropped; no provider call ever carries the stand-in', async () => {
    const w = await transportWorld();
    const real = w.deps.send;
    const wrapped = (async (userId: string, kind: Parameters<typeof real>[1], text: string, opts?: Parameters<typeof real>[3]) => {
      if (!GOT_IT.test(text)) return real(userId, kind, text, opts);
      return real(userId, kind, text, { ...opts, threadMask: { full: text, kept: 'Got it, [approval link]' } });
    }) as typeof real;
    if (real.route) wrapped.route = real.route;
    w.deps.send = wrapped;
    failSends(w, 1, 400);
    await w.loop(SANDWICH, 'a1');
    expect(w.s().outbox.at(-1)?.text).toBe('Got it, [approval link]'); // stored masked
    sec(w, 5);
    await w.loop(SANDWICH, 'a2');
    await pause();
    expect(asked(w).some((t) => t.includes('[approval link]'))).toBe(false);
    expect(asked(w).filter((t) => GOT_IT.test(t))).toHaveLength(1);
    expect(cash(w)).toBe(1);
  });
});

describe('H3. only a delivered message that ASKS something lets the same words through', () => {
  it('a statement delivered in between (a bank sync note): the copy is still dropped', async () => {
    const w = await transportWorld();
    await w.loop(SANDWICH, 'a1');
    sec(w, 2);
    const note = await w.deps.send(w.userId, 'reply', 'Your bank synced: 3 new payments.');
    expect(note.delivery?.ok).toBe(true);
    sec(w, 2);
    await w.loop(SANDWICH, 'a2');
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('a question delivered in between: the copy runs (it may be the answer)', async () => {
    const w = await transportWorld();
    await w.loop(SANDWICH, 'a1');
    sec(w, 2);
    await w.deps.send(w.userId, 'question', 'Want me to remind you about lunch tomorrow?');
    sec(w, 4); // past QUESTION_READ_MS: they have had time to read it
    await w.loop(SANDWICH, 'a2');
    expect(cash(w)).toBe(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });

  it('a question delivered a moment before the copy (no time to read it): the copy is still dropped', async () => {
    // Final review: "delivered" is the provider accepting the send. A double tap whose second copy lands just after a fast turn's
    // question left is not an answer to it ("coffee 3" twice must not get its yes/no question twice; "1" twice must not answer question 2).
    const w = await transportWorld();
    await w.loop(SANDWICH, 'a1');
    await w.deps.send(w.userId, 'question', 'Want me to remind you about lunch tomorrow?');
    sec(w, 1);
    await w.loop(SANDWICH, 'a2');
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('a question in between that the provider REFUSED (never seen): the copy is dropped', async () => {
    const w = await transportWorld();
    await w.loop(SANDWICH, 'a1');
    sec(w, 2);
    failSends(w, 1, 400);
    const q = await w.deps.send(w.userId, 'question', 'Want me to remind you about lunch tomorrow?');
    expect(q.delivery?.ok).toBe(false);
    sec(w, 2);
    await w.loop(SANDWICH, 'a2');
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });
});

describe('L1. a turn that told them to try again is not answered: the retry runs', () => {
  it('the list holds the fixed try-again lines (TURN_FAILED, the shop search failing)', () => {
    expect(TRY_AGAIN_LINES.has(TURN_FAILED)).toBe(true);
    expect(TRY_AGAIN_LINES.has("I couldn't reach the shops just now. Try again in a bit.")).toBe(true);
  });

  it('in the turn: the search-off line (findOff) then the same text at 5 s runs', async () => {
    const w = await transportWorld({ switches: ['SEARCH_ENABLED'] });
    await w.loop(KETTLE, 'k1');
    expect(asked(w).at(-1)).toBe(findOff()); // (R8-11: it now says when, "Ask me again tomorrow")
    sec(w, 5);
    await w.loop(KETTLE, 'k2');
    expect(inboxCount(w, KETTLE)).toBe(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });

  it('after the turn (a background search that failed): the same text at 5 s runs', async () => {
    const w = await transportWorld();
    await w.loop(KETTLE, 'k1');
    sec(w, 2);
    await w.deps.send(w.userId, 'reply', findFailed());
    sec(w, 3);
    await w.loop(KETTLE, 'k2');
    expect(inboxCount(w, KETTLE)).toBe(2);
  });

  it('a copy that WAITED on a turn that ended with a try-again line runs too', async () => {
    const w = await transportWorld({ switches: ['SEARCH_ENABLED'], webhookWaitMs: 20 });
    const h = holdNextSend(w);
    await w.loop(KETTLE, 'k1');
    await h.reached;
    sec(w, 1);
    await w.loop(KETTLE, 'k2');
    h.release();
    await vi.waitFor(() => expect(inboxCount(w, KETTLE)).toBe(2));
    expect(opsCounts().duplicateTexts).toBe(0);
  });
});

describe('the decision table, cell by cell, through the webhook', () => {
  type Outcome = 'running' | 'kept+sent' | 'kept+not sent' | 'kept+said try again' | 'rolled back';
  const outcomes: Outcome[] = ['running', 'kept+sent', 'kept+not sent', 'kept+said try again', 'rolled back'];
  // Rule 6 (rehearsal fix): 'kept+sent' runs inside the window too: its answer reached them 4 s before the copy, so they typed it again.
  const expectRun = (o: Outcome, after: boolean, askedBefore: boolean): boolean =>
    askedBefore || o === 'kept+sent' || o === 'kept+said try again' || o === 'rolled back' || (after && o !== 'running');
  for (const o of outcomes) {
    for (const after of [false, true]) {
      for (const askedBefore of [false, true]) {
        const want = expectRun(o, after, askedBefore) ? 'RUN' : 'DROP';
        it(`${o} | copy ${after ? 'after 30 s' : 'within 30 s'} | asking message delivered before it: ${askedBefore ? 'yes' : 'no'} -> ${want}`, async () => {
          const w = await transportWorld({ webhookWaitMs: 20, switches: ['SEARCH_ENABLED'] });
          const text = o === 'kept+said try again' ? KETTLE : SANDWICH;
          const held = o === 'running' ? holdNextSend(w) : undefined;
          if (o === 'kept+not sent') failSends(w, 1, 400);
          if (o === 'rolled back') throwNextSend(w);
          await w.loop(text, 'c1');
          if (held) await held.reached;
          sec(w, after ? 27 : 0);
          if (askedBefore) stashSaid(w, 'Want me to remind you about it tomorrow?', 'LMask');
          sec(w, 4); // the copy lands 4 s (within) or 31 s (after) after the first, and past QUESTION_READ_MS after the question
          await w.loop(text, 'c2');
          held?.release();
          await vi.waitFor(() => expect(inboxCount(w, text) + opsCounts().duplicateTexts).toBe(2));
          await pause(40);
          expect(inboxCount(w, text)).toBe(want === 'RUN' ? 2 : 1);
          expect(opsCounts().duplicateTexts).toBe(want === 'RUN' ? 0 : 1);
          if (text === SANDWICH) expect(cash(w)).toBe((o === 'rolled back' ? 0 : 1) + (want === 'RUN' ? 1 : 0));
        });
      }
    }
  }
});

// ---- the merged photo text (consequence ii): a held split text whose words went into the photo's turn --------------------------------

const MON = '2026-11-09';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 0xff, 0xd9]);
const IMG: VisionImage = { bytes: JPEG, contentType: 'image/jpeg' };
const L = (name: string, lineTotal: number) => ({ name, qty: 1, unit_price: lineTotal, line_total: lineTotal, loyalty_discount: 0 });
const TESCO = { kind: 'receipt', screenshot: null, receipt: { merchant: 'Tesco', total: 15.2, currency: 'GBP', date: MON, line_items: [L('Milk', 1.65), L('Bread', 1.4), L('Chicken', 12.15)], tax: 0, service: 0, discount: 0, loyalty_scheme: null } };

function fakeTimers(): WaitTimers & { advance(ms: number): void } {
  let now = 0;
  let id = 0;
  const list = new Map<number, { at: number; fn: () => void }>();
  return {
    set: (fn, ms) => { id += 1; list.set(id, { at: now + ms, fn }); return id; },
    clear: (h) => { list.delete(h as number); },
    now: () => now,
    advance(ms) {
      now += ms;
      for (const [h, t] of [...list.entries()].sort((a, b) => a[1].at - b[1].at)) if (t.at <= now) { list.delete(h); t.fn(); }
    },
  };
}

describe('the merged photo text: a copy of a held split text that waited is dropped once its words were used', () => {
  it('"split this with Jay" (held), the same text again 1 s later (waits), then the photo: one split question, the copy dropped', async () => {
    for (const f of ['MEDIA_ENABLED', 'SPLIT_ENABLED', 'PHOTO_WAIT_ENABLED', 'PHOTO_SPLIT_ENABLED']) vi.stubEnv(f, '1');
    resetOpsCounts();
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const llm = new FakeLlm({ vision: () => TESCO });
    const timers = fakeTimers();
    const deps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), timers };
    const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    const st = store.require(userId);
    for (const q of st.questions) q.status = 'answered';
    st.txns = st.txns.filter((t) => t.date < addDays(MON, -7));
    refresh(st, clock.now());
    store.put(st);
    clock.set(londonAt(MON, '12:00').toISOString());
    const start = store.require(userId).outbox.length;
    const replies = () => store.require(userId).outbox.slice(start).map((m) => m.text);
    const send = { flushHeld: async () => 0 };
    const text = (t: string) => receiveInbound(deps, send, { userId, text: t, channel: 'simulator' });

    const first = text('split this with Jay'); // held for its photo
    await pause(10);
    clock.set(new Date(clock.now().getTime() + 1000).toISOString());
    const copy = text('split this with Jay'); // the same text while the first is still being answered: it waits
    await pause(10);
    timers.advance(2000);
    const photo = receiveInbound(deps, send, {
      userId, text: '', channel: 'simulator',
      photos: { media: [{ url: 'simulator:1', contentType: 'image/jpeg' }], loadImages: async () => ({ images: [IMG], refused: [] }) },
    });
    await Promise.all([first, copy, photo]);
    await pause();
    expect(replies()).toHaveLength(1);
    expect(replies()[0]).toMatch(/Split £15\.20 for Tesco/);
    expect(opsCounts().duplicateTexts).toBe(1);
    expect(store.require(userId).inbox.filter((m) => m.text === 'split this with Jay')).toHaveLength(1);
  });
});
