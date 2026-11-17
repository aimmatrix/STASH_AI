// Second review of the transport push (branch feat/ahr-transport-fix1): a text whose turn KEPT its changes is answered as far as state
// goes, even when its reply did not go (N1); a text that waited on the same text decides from THAT turn's outcome (N2); "Stash moved on"
// counts only what had reached the person before the copy arrived (N3); the not-current inline-reply guard never refuses a real answer to
// an untagged question (N4); same words inside one LoopMessage thread (a). Through the real webhook routes with a fake provider fetch.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INLINE_NOT_CURRENT_LINE } from '../src/brain/inlineReply';
import { TURN_FAILED } from '../src/copy/turn';
import { shortfallYes } from '../src/copy/replies';
import { threadLength } from '../src/transport/outbox';
import { opsCounts } from '../src/opsCounters';
import { transportWorld } from './support/transportWorld';
import type { OutboundMessage } from '../src/types';

afterEach(() => { vi.unstubAllEnvs(); });

type World = Awaited<ReturnType<typeof transportWorld>>;
const nowIso = (w: World) => w.clock.now().toISOString();
const sec = (w: World, n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
const cashRows = (w: World) => w.s().txns.filter((t) => t.type === 'cash_manual');
const cash = (w: World) => cashRows(w).length;
const lastSent = (w: World) => String(w.imSent().at(-1)?.text ?? '');
const pause = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const isSend = (url: string, body: Record<string, unknown>) => (url.endsWith('/message/send/') && typeof body.text === 'string') || url.includes('Messages.json');
const bodyText = (body: Record<string, unknown>) => String(body.text ?? body.Body ?? '');

/** The next provider send (or the next whose words match `match`) is held in flight until `release()`. */
function holdNextSend(w: World, match: (text: string) => boolean = () => true): { release: () => void; reached: Promise<void> } {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  let reach: () => void = () => {};
  const reached = new Promise<void>((r) => { reach = r; });
  let armed = true;
  w.provider.hold = (url, body) => {
    if (!armed || !isSend(url, body) || !match(bodyText(body))) return undefined;
    armed = false;
    reach();
    return gate;
  };
  return { release, reached };
}

/** The provider answers the next `n` sends with `status` (400: a refusal; 503: an error the sender tries again). */
function failSends(w: World, n: number, status: number): void {
  let left = n;
  w.provider.fail = (url, body) => {
    if (left <= 0 || !isSend(url, body)) return undefined;
    left -= 1;
    return new Response(JSON.stringify({ success: false, message: 'no', code: 21610 }), { status });
  };
}

/** The next send through the sender waits for `release()` and then THROWS (the turn fails: router.ts turnFailed rolls it back). */
function throwNextSendAfter(w: World): { release: () => void } {
  const real = w.deps.send;
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  let armed = true;
  const wrapped = (async (...a: Parameters<typeof real>) => {
    if (armed) { armed = false; await gate; throw new Error('provider exploded'); }
    return real(...a);
  }) as typeof real;
  if (real.route) wrapped.route = real.route;
  w.deps.send = wrapped;
  return { release };
}

/** Puts one Stash message in the thread (as if sent and accepted by LoopMessage with `providerId`). */
function stashSaid(w: World, text: string, providerId: string, extra: Partial<OutboundMessage> = {}): OutboundMessage {
  const st = w.s();
  const m: OutboundMessage = {
    id: `out_${providerId}`, userId: w.userId, kind: 'reply', text, at: nowIso(w), inMark: threadLength(st).inbox,
    delivery: { channel: 'imessage', ok: true, providerId }, ...extra,
  };
  st.outbox.push(m);
  w.store.put(st);
  return m;
}
const thread = (rootId: string) => ({ thread: { thread_id: `th_${rootId}`, initial_message_id: rootId } });

/** The messages Stash recorded with these words, and how many of them the provider accepted. */
function deliveries(w: World, text: string): { tried: number; went: number } {
  const ms = w.s().outbox.filter((m) => m.text === text && m.delivery?.status !== 'duplicate');
  return { tried: ms.length, went: ms.filter((m) => m.delivery?.ok === true).length };
}
/** The text of the one reply the provider did not accept (the test's failed reply). */
function failedReply(w: World): string {
  const failed = w.s().outbox.filter((m) => m.delivery && m.delivery.ok === false && m.delivery.status !== 'duplicate');
  expect(failed).toHaveLength(1);
  return failed[0].text;
}

describe('N1. a turn that kept its changes but whose reply did not go: the re-send gets the reply, never a second turn', () => {
  it('iMessage, reply refused (400), re-sent 5 s later: one cash row, and the reply is delivered on the re-send', async () => {
    const w = await transportWorld();
    failSends(w, 1, 400);
    await w.loop('spent £3 on coffee', 'm1');
    expect(cash(w)).toBe(1);
    const reply = failedReply(w);
    sec(w, 5);
    await w.loop('spent £3 on coffee', 'm2');
    expect(cash(w)).toBe(1);
    expect(deliveries(w, reply).went).toBe(1);
    expect(lastSent(w)).toBe(reply);
    expect(opsCounts().duplicateTexts).toBe(1);
    // Once: a third copy moments later sends nothing more and logs nothing.
    sec(w, 3);
    const n = w.imSent().length;
    await w.loop('spent £3 on coffee', 'm3');
    expect(cash(w)).toBe(1);
    expect(w.imSent().length).toBe(n);
  });

  it('iMessage, 503 after every retry: one cash row, and the reply is delivered on the re-send', async () => {
    const w = await transportWorld();
    failSends(w, Infinity, 503); // every try, retries included
    await w.loop('spent £3 on coffee', 'm1');
    expect(cash(w)).toBe(1);
    const reply = failedReply(w);
    w.provider.fail = undefined; // the provider is back
    sec(w, 5);
    await w.loop('spent £3 on coffee', 'm2');
    expect(cash(w)).toBe(1);
    expect(deliveries(w, reply).went).toBe(1);
  });

  it('WhatsApp, reply refused: one cash row, and the reply is delivered on the re-send', async () => {
    const w = await transportWorld();
    failSends(w, 1, 400);
    await w.twilio('spent £3 on coffee', 'SMa1');
    expect(cash(w)).toBe(1);
    const reply = failedReply(w);
    sec(w, 5);
    await w.twilio('spent £3 on coffee', 'SMa2');
    expect(cash(w)).toBe(1);
    expect(deliveries(w, reply).went).toBe(1);
    expect(String(w.waSent().at(-1)?.Body)).toBe(reply);
  });

  it('"put £20 in my holiday goal", reply refused, re-sent: the goal is at £20 (not £40) and the reply is delivered', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.goals.push({ id: 'g1', name: 'Holiday', target: 50000, saved: 0, weeklyContribution: 5000, status: 'active', createdAt: nowIso(w) });
    w.store.put(st);
    failSends(w, 1, 400);
    await w.loop('put £20 in my holiday goal', 'm1');
    expect(w.s().goals.find((g) => g.id === 'g1')?.saved).toBe(2000);
    const reply = failedReply(w);
    sec(w, 5);
    await w.loop('put £20 in my holiday goal', 'm2');
    expect(w.s().goals.find((g) => g.id === 'g1')?.saved).toBe(2000);
    expect(deliveries(w, reply).went).toBe(1);
  });

  it('a re-send that WAITED on a first turn whose reply is refused: one cash row, and the reply is delivered', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const held = holdNextSend(w);
    failSends(w, 1, 400);
    await w.loop('spent £3 on coffee', 'm1');
    await held.reached;
    sec(w, 2);
    await w.loop('spent £3 on coffee', 'm2'); // the first is still being answered: this one waits
    held.release();
    await vi.waitFor(() => expect(w.s().outbox.some((m) => m.delivery?.ok === true && /coffee/i.test(m.text))).toBe(true));
    await pause();
    expect(cash(w)).toBe(1);
    const reply = failedReply(w);
    expect(deliveries(w, reply).went).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('a third copy that arrives while the undelivered reply is being re-sent waits for it, and is dropped', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    failSends(w, 1, 400);
    await w.loop('spent £3 on coffee', 'm1');
    const reply = failedReply(w);
    const held = holdNextSend(w);
    sec(w, 3);
    await w.loop('spent £3 on coffee', 'm2'); // the re-send of the reply is held in flight
    await held.reached;
    sec(w, 1);
    await w.loop('spent £3 on coffee', 'm3');
    held.release();
    await vi.waitFor(() => expect(deliveries(w, reply).went).toBe(1));
    await pause();
    expect(cash(w)).toBe(1);
    expect(deliveries(w, reply).went).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(2);
  });

  it('after the 30 s window a re-send is a new text, as before this feature: the spend is logged again', async () => {
    const w = await transportWorld();
    failSends(w, 1, 400);
    await w.loop('spent £3 on coffee', 'm1');
    sec(w, 31);
    await w.loop('spent £3 on coffee', 'm2');
    expect(cash(w)).toBe(2);
  });

  it('a turn that THREW (rolled back, "try again"): the same text re-sent runs (nothing was kept)', async () => {
    const w = await transportWorld();
    const t = throwNextSendAfter(w);
    t.release();
    await w.loop('spent £3 on coffee', 'm1');
    expect(lastSent(w)).toBe(TURN_FAILED);
    expect(cash(w)).toBe(0);
    sec(w, 5);
    await w.loop('spent £3 on coffee', 'm2');
    expect(cash(w)).toBe(1);
  });
});

describe('N2. a text that waited decides from the outcome of the turn it waited on, never from the current last text', () => {
  const coffee = 'spent £3 on coffee';
  const taxi = 'spent £10 on taxi';
  const kinds = (w: World) => cashRows(w).map((t) => (/coffee/i.test(`${t.description} ${t.counterparty ?? ''}`) ? 'COFFEE' : /taxi/i.test(`${t.description} ${t.counterparty ?? ''}`) ? 'TAXI' : '?'));

  it('A, A, B while the first is being answered: rows A, B', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const held = holdNextSend(w);
    await w.loop(coffee, 'm1');
    await held.reached;
    await w.loop(coffee, 'm2');
    await w.loop(taxi, 'm3');
    held.release();
    await vi.waitFor(() => expect(cash(w)).toBe(2));
    await pause(60);
    expect(kinds(w)).toEqual(['COFFEE', 'TAXI']);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('A, A, A while the first is being answered: one row', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const held = holdNextSend(w);
    await w.loop(coffee, 'm1');
    await held.reached;
    await w.loop(coffee, 'm2');
    await w.loop(coffee, 'm3');
    held.release();
    await vi.waitFor(() => expect(opsCounts().duplicateTexts).toBe(2));
    await pause(60);
    expect(cash(w)).toBe(1);
  });

  it('A (its turn fails and is rolled back), A: one row, from the second', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const t = throwNextSendAfter(w);
    await w.loop(coffee, 'm1');
    await w.loop(coffee, 'm2');
    t.release();
    await vi.waitFor(() => expect(cash(w)).toBe(1));
    await pause(60);
    expect(cash(w)).toBe(1);
    expect(w.imSent().map((b) => String(b.text))).toContain(TURN_FAILED);
  });

  it('A, A, A (the first fails and is rolled back): one row (the second runs, the third waits on IT and is dropped)', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const t = throwNextSendAfter(w);
    await w.loop(coffee, 'm1');
    await w.loop(coffee, 'm2');
    await w.loop(coffee, 'm3');
    t.release();
    await vi.waitFor(() => expect(cash(w)).toBe(1));
    await pause(60);
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('A (fails), A, B: two rows; the waiting A runs after B (documented order: B was already queued when A failed)', async () => {
    const w = await transportWorld({ webhookWaitMs: 20 });
    const t = throwNextSendAfter(w);
    await w.loop(coffee, 'm1');
    await w.loop(coffee, 'm2');
    await w.loop(taxi, 'm3');
    t.release();
    await vi.waitFor(() => expect(cash(w)).toBe(2));
    await pause(60);
    expect(kinds(w)).toEqual(['TAXI', 'COFFEE']);
  });

  it('A, B, A (the second A after B was answered, within 30 s of the first): three rows (only the text just before is compared)', async () => {
    const w = await transportWorld();
    await w.loop(coffee, 'm1');
    sec(w, 3);
    await w.loop(taxi, 'm2');
    sec(w, 3);
    await w.loop(coffee, 'm3');
    expect(kinds(w)).toEqual(['COFFEE', 'TAXI', 'COFFEE']);
    expect(opsCounts().duplicateTexts).toBe(0);
  });
});

describe('N3. "Stash moved on" counts only what had reached the person BEFORE the copy arrived', () => {
  async function setUp() {
    const w = await transportWorld({ keepQuestions: true, webhookWaitMs: 20 });
    const st = w.s();
    for (const q of st.questions) if (q.status === 'asked') q.askedAt = nowIso(w);
    w.store.put(st);
    return w;
  }
  const answered = (w: World) => w.s().questions.filter((q) => q.status === 'answered').length;

  it('a double tap of "1" while the first is being answered is never the answer to question 2 (not sent when they tapped)', async () => {
    const w = await setUp();
    const held = holdNextSend(w);
    await w.loop('1', 'm1');
    await held.reached;
    sec(w, 1);
    await w.loop('1', 'm2');
    held.release();
    await vi.waitFor(() => expect(opsCounts().duplicateTexts).toBe(1));
    await pause(60);
    expect(answered(w)).toBe(1);
    expect(w.s().questions.some((q) => q.status === 'asked')).toBe(true);
  });

  it('the same, when question 2 was already on its way (in flight, not yet accepted) when the copy arrived', async () => {
    const w = await setUp();
    const held = holdNextSend(w, (t) => t.includes('?'));
    await w.loop('1', 'm1');
    await held.reached;
    expect(w.s().outbox.at(-1)?.text).toContain('?'); // recorded, being sent
    sec(w, 1);
    await w.loop('1', 'm2');
    held.release();
    await vi.waitFor(() => expect(opsCounts().duplicateTexts).toBe(1));
    await pause(60);
    expect(answered(w)).toBe(1);
  });

  it('question 2 delivered, THEN "1" again: it answers question 2', async () => {
    const w = await setUp();
    await w.loop('1', 'm1');
    expect(answered(w)).toBe(1);
    sec(w, 2);
    await w.loop('1', 'm2');
    expect(answered(w)).toBe(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });
});

describe('N4. the not-current inline-reply guard never refuses a real answer to an untagged question', () => {
  const SHORTFALL_ASK = "Is there money coming in that I'm missing? 1 Yes 2 No";

  it('the question that opened the flow has no tag (sent before this deploy) and Stash said something since: an inline "yes" to it answers it', async () => {
    const w = await transportWorld();
    const st = w.s();
    st.flow = { type: 'shortfall', at: nowIso(w) };
    w.store.put(st);
    stashSaid(w, SHORTFALL_ASK, 'LMask', { inMark: undefined }); // an older save: no tag, no mark
    sec(w, 20);
    stashSaid(w, 'Your rent went out: £650.', 'LMrent');
    sec(w, 20);
    await w.loop('yes', 'm1', thread('LMask'));
    expect(lastSent(w)).not.toBe(INLINE_NOT_CURRENT_LINE);
    expect(w.imSent().map((b) => String(b.text))).toContain(shortfallYes());
    expect(w.s().flow?.type).not.toBe('shortfall');
  });

  it('an inline "yes" to a message that asked nothing, while a different (tagged) message asks the open flow: the guard line, nothing changes', async () => {
    const w = await transportWorld();
    const at = nowIso(w);
    const st = w.s();
    st.flow = { type: 'shortfall', at };
    w.store.put(st);
    stashSaid(w, SHORTFALL_ASK, 'LMask', { asks: { key: 'flow:shortfall', flowAt: at } });
    sec(w, 20);
    stashSaid(w, 'Your rent went out: £650.', 'LMrent');
    sec(w, 5);
    stashSaid(w, 'Your phone bill went out: £20.', 'LMphone');
    sec(w, 20);
    await w.loop('yes', 'm1', thread('LMrent'));
    expect(lastSent(w)).toBe(INLINE_NOT_CURRENT_LINE);
    expect(w.s().flow?.type).toBe('shortfall');
  });

  it('send money: an inline "yes" to an OLD untagged confirmation never confirms the current (tagged) one', async () => {
    const w = await transportWorld({ switches: ['SEND_MONEY_ENABLED'] });
    stashSaid(w, 'Send £20 to Jay? Reply yes to confirm.', 'LMold', { inMark: undefined });
    sec(w, 60);
    const t2 = nowIso(w);
    const st = w.s();
    st.flow = { type: 'send_money', awaiting: 'confirm', sealed: 'sealed-draft-2', at: t2 };
    w.store.put(st);
    stashSaid(w, 'Send £200 to Sam? Reply yes to confirm.', 'LMnew', { asks: { key: 'flow:send_money', flowAt: t2 } });
    sec(w, 10);
    await w.loop('yes', 'm1', thread('LMold'));
    expect(lastSent(w)).toBe(INLINE_NOT_CURRENT_LINE);
    expect(w.s().flow).toMatchObject({ type: 'send_money', at: t2, sealed: 'sealed-draft-2', awaiting: 'confirm' });
    expect(w.s().sends ?? []).toHaveLength(0);
  });

  it('the line no longer claims the latest message asks something', () => {
    expect(INLINE_NOT_CURRENT_LINE).not.toMatch(/latest|newer/i);
  });
});

describe('(a) the same words inside ONE LoopMessage thread', () => {
  it('a spend sent twice inside a thread within seconds (a double tap, "Send again") is logged once', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Logged £5 lunch.', 'LMa');
    await w.loop('spent £3 on coffee', 'm1', thread('LMa'));
    sec(w, 3);
    await w.loop('spent £3 on coffee', 'm2', thread('LMa'));
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });

  it('"yes" in a thread, Stash asks something new in it, "yes" in the same thread again: two texts', async () => {
    const w = await transportWorld();
    stashSaid(w, 'Your rent went out: £650.', 'LMa');
    await w.loop('yes', 'm1', thread('LMa'));
    sec(w, 2);
    stashSaid(w, 'Want me to remind you about it tomorrow?', 'LMb', { delivery: { channel: 'imessage', ok: true, providerId: 'LMb', replyToId: 'm1' } });
    sec(w, 2);
    await w.loop('yes', 'm2', thread('LMa'));
    expect(w.s().inbox.filter((m) => m.text === 'yes')).toHaveLength(2);
    expect(opsCounts().duplicateTexts).toBe(0);
  });
});

