// Known-bugs fix (20 Nov 2026): an iMessage whose send to LoopMessage timed out was lost. It is now sent once more, but only when
// LoopMessage's own reports (which echo the tag every send carries) show it never got the first one (transport/loopConfirm.ts).
// Through the real sender and the real webhook route, with a fake provider fetch. FAIL-SAFE under test: unsure means NOT sent again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLoopConfirm, resetLoopConfirm } from '../src/transport/loopConfirm';
import { parseLoopWebhook } from '../src/transport/loopmessage';
import { opsCounts } from '../src/opsCounters';
import { transportWorld, PHONE } from './support/transportWorld';

afterEach(() => { vi.unstubAllEnvs(); resetLoopConfirm(); });

type World = Awaited<ReturnType<typeof transportWorld>>;
const WAIT = 60;
const isSend = (url: string, body: Record<string, unknown>) => url.endsWith('/message/send/') && typeof body.text === 'string';
const aborted = () => Object.assign(new Error('This operation was aborted'), { name: 'AbortError' });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One reply to the person through the real sender; returns the recorded message. */
const say = (w: World, text: string) => w.send(w.userId, 'reply', text);
/** LoopMessage's report on one of our sends, through the real webhook route. */
const report = (w: World, event: string, passthrough: string | undefined, id: string) => w.loopRaw({
  event, contact: PHONE, text: 'x', message_id: id, webhook_id: `hook-${event}-${id}-${Math.random()}`, ...(passthrough ? { passthrough } : {}),
});
/** Three ordinary sends, each with its accepted report: reports are now proven to arrive. */
async function prove(w: World, event = 'message_scheduled') {
  for (let i = 0; i < 3; i += 1) {
    await say(w, `warm up ${i}`);
    const sent = w.imSent().at(-1)!;
    await report(w, event, String(sent.passthrough), `LMwarm${i}`);
  }
}
/** The next `n` sends to LoopMessage time out. */
function timeOutNext(w: World, n: number) {
  let left = n;
  w.provider.hold = (url, body) => { if (!isSend(url, body) || left <= 0) return undefined; left -= 1; return Promise.reject(aborted()); };
}
const sendsOf = (w: World, text: string) => w.imSent().filter((b) => b.text === text);

async function world() {
  resetLoopConfirm({ waitMs: WAIT });
  return transportWorld();
}

describe('every iMessage send carries a tag LoopMessage echoes back', () => {
  it('the tag is the message id, and says nothing about the person', async () => {
    const w = await world();
    const m = await say(w, 'hello there');
    const body = w.imSent().at(-1)!;
    expect(body.passthrough).toBe(`stash:${m.id}`);
    expect(String(body.passthrough)).not.toContain(PHONE.slice(1));
  });

  it('a report on our send is read, counted, and starts no turn and no reply', async () => {
    const w = await world();
    await say(w, 'hello there');
    const before = { sends: w.imSent().length, inbox: w.s().inbox.length };
    const res = await report(w, 'message_scheduled', String(w.imSent().at(-1)!.passthrough), 'LMx1');
    expect(res.statusCode).toBe(200);
    await pause(20);
    expect(w.imSent().length).toBe(before.sends);
    expect(w.s().inbox.length).toBe(before.inbox);
    expect(opsCounts().imessageReports).toBe(1);
    expect(opsCounts().imessageReportsAccepted).toBe(1);
  });

  it('a delivered report is counted, but not as an accepted one; each kind is logged once, by name only', async () => {
    const w = await world();
    await say(w, 'hello there');
    const tag = String(w.imSent().at(-1)!.passthrough);
    await report(w, 'message_delivered', tag, 'LMd1');
    await report(w, 'message_delivered', tag, 'LMd2');
    expect(opsCounts().imessageReports).toBe(2);
    expect(opsCounts().imessageReportsAccepted).toBe(0);
    const lines = w.logs.filter((l) => l.startsWith('imessage report kind seen'));
    expect(lines).toEqual(['imessage report kind seen: message_delivered']);
  });

  it('a report with no tag, or a tag that is not ours, is ignored', async () => {
    const w = await world();
    await report(w, 'message_scheduled', undefined, 'LMx2');
    await report(w, 'message_delivered', 'someone-elses-tag', 'LMx3');
    expect(opsCounts().imessageReports).toBe(0);
    expect(parseLoopWebhook({ event: 'message_scheduled', message_id: 'a' }).type).toBe('ignore');
    expect(parseLoopWebhook({ event: 'message_scheduled', message_id: 'a', passthrough: 'stash:m1' })).toMatchObject({ type: 'status', passthrough: 'stash:m1', messageId: 'a' });
    expect(parseLoopWebhook({ event: 'message_failed', message_id: 'a', passthrough: 'stash:m1' })).toMatchObject({ type: 'failed', passthrough: 'stash:m1' });
  });
});

describe('a send that timed out', () => {
  it('reports not proven (a fresh server): failed and NOT sent again, exactly as before', async () => {
    const w = await world();
    timeOutNext(w, 1);
    const m = await say(w, 'your week is fine');
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
    expect(m.delivery).toMatchObject({ ok: false });
    expect(opsCounts().imessageTimeoutRetried).toBe(0);
  });

  it('reports proven and none comes for it: LoopMessage never got it, so it goes once more', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 1);
    const m = await say(w, 'your week is fine');
    const tries = sendsOf(w, 'your week is fine');
    expect(tries).toHaveLength(2);
    expect(tries[0].passthrough).toBe(tries[1].passthrough);
    expect(m.delivery).toMatchObject({ ok: true, channel: 'imessage' });
    expect(w.s().outbox.find((x) => x.id === m.id)?.delivery?.ok).toBe(true);
    expect(opsCounts().imessageTimeoutRetried).toBe(1);
  });

  it('its report arrives during the wait: LoopMessage has it, so it is kept as sent and never sent twice', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 1);
    const going = say(w, 'your week is fine');
    await pause(15);
    await report(w, 'message_scheduled', String(sendsOf(w, 'your week is fine')[0].passthrough), 'LMlate1');
    const m = await going;
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
    expect(m.delivery).toMatchObject({ ok: true, providerId: 'LMlate1' });
    expect(opsCounts().imessageTimeoutConfirmed).toBe(1);
    expect(opsCounts().imessageTimeoutRetried).toBe(0);
  });

  it('a delivered report during the wait also shows LoopMessage has it', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 1);
    const going = say(w, 'your week is fine');
    await pause(15);
    await report(w, 'message_delivered', String(sendsOf(w, 'your week is fine')[0].passthrough), 'LMlate2');
    expect((await going).delivery).toMatchObject({ ok: true });
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
  });

  it('LoopMessage reports it failed: recorded as failed, not sent again', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 1);
    const going = say(w, 'your week is fine');
    await pause(15);
    await report(w, 'message_failed', String(sendsOf(w, 'your week is fine')[0].passthrough), 'LMlate3');
    expect((await going).delivery).toMatchObject({ ok: false });
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
  });

  it('the second try times out too: two tries at most, then failed', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 5);
    const m = await say(w, 'your week is fine');
    expect(sendsOf(w, 'your week is fine')).toHaveLength(2);
    expect(m.delivery).toMatchObject({ ok: false });
  });

  it('the second try times out but its report then arrives: kept as sent', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 2);
    const going = say(w, 'your week is fine');
    await pause(WAIT + 25);
    expect(sendsOf(w, 'your week is fine')).toHaveLength(2);
    await report(w, 'message_scheduled', String(sendsOf(w, 'your week is fine')[0].passthrough), 'LMlate4');
    expect((await going).delivery).toMatchObject({ ok: true, providerId: 'LMlate4' });
    expect(sendsOf(w, 'your week is fine')).toHaveLength(2);
  });

  it('only DELIVERED reports were ever seen (a phone that is off gives none): not proven, not sent again', async () => {
    const w = await world();
    await prove(w, 'message_delivered');
    timeOutNext(w, 1);
    const m = await say(w, 'your week is fine');
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
    expect(m.delivery).toMatchObject({ ok: false });
  });

  it('an earlier accepted send is still waiting on its report: reports are not reliable right now, not sent again', async () => {
    const w = await world();
    await prove(w);
    await say(w, 'this one gets no report');
    await pause(WAIT + 20);
    timeOutNext(w, 1);
    const m = await say(w, 'your week is fine');
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
    expect(m.delivery).toMatchObject({ ok: false });
  });

  it('they texted STOP during the wait: nothing more is sent', async () => {
    const w = await world();
    await prove(w);
    timeOutNext(w, 1);
    const going = say(w, 'your week is fine');
    await pause(15);
    const st = w.s(); st.profile.stopped = true; w.store.put(st);
    await going;
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
  });

  it('a refusal or a 5xx is not a timeout: this path never runs for them', async () => {
    const w = await world();
    await prove(w);
    w.provider.fail = (url, body) => (isSend(url, body) && body.text === 'your week is fine' ? new Response(JSON.stringify({ success: false, code: 110 }), { status: 400 }) : undefined);
    const m = await say(w, 'your week is fine');
    expect(sendsOf(w, 'your week is fine')).toHaveLength(1);
    expect(m.delivery).toMatchObject({ ok: false, status: 'refused' });
    expect(opsCounts().imessageTimeoutRetried).toBe(0);
  });
});

describe('the registry on its own', () => {
  it('is proven only by enough accepted reports, with none overdue', () => {
    let t = 1_000_000;
    const c = createLoopConfirm({ now: () => t, waitMs: 1000, minSeen: 3 });
    expect(c.proven()).toBe(false);
    for (const k of ['a', 'b']) { c.sent(c.tag(k)); c.reported('message_scheduled', c.tag(k), k); }
    expect(c.proven()).toBe(false);
    c.sent(c.tag('c')); c.reported('message_sent', c.tag('c'), 'c');
    expect(c.proven()).toBe(true);
    c.sent(c.tag('d'));
    t += 500; expect(c.proven()).toBe(true); // still inside the wait
    t += 600; expect(c.proven()).toBe(false); // overdue: reports cannot be trusted right now
    c.reported('message_scheduled', c.tag('d'), 'd');
    expect(c.proven()).toBe(true);
    t += 16 * 60 * 1000; c.sent(c.tag('e')); t += 2000;
    expect(c.proven()).toBe(false);
  });

  it('a failed report is never undone by a later delivered one', async () => {
    const c = createLoopConfirm({ waitMs: 10 });
    c.reported('message_failed', c.tag('m'), 'x');
    c.reported('message_delivered', c.tag('m'), 'x');
    expect(await c.wait(c.tag('m'))).toMatchObject({ failed: true });
    expect(await c.wait(c.tag('never'))).toBeNull();
  });
});
