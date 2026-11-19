// Rehearsal fix 1 (19 Nov live run): "undo", its reply, then "undo" again 19 s later got NOTHING (dropped as a duplicate). Rule 6 in
// server/dedupe.ts: a copy that comes after the person has SEEN the whole answer (every message since delivered, the newest 3 s or more
// before the copy) is typed on purpose and runs. A true double delivery still acts once: the provider's own retry (same message id) is
// dropped by the replay guard, a double tap waits on the running turn, and a copy moments after a fast reply is still dropped.
import { describe, expect, it } from 'vitest';
import { opsCounts } from '../src/opsCounters';
import { transportWorld } from './support/transportWorld';

type World = Awaited<ReturnType<typeof transportWorld>>;
const sec = (w: World, n: number) => w.clock.set(new Date(w.clock.now().getTime() + n * 1000).toISOString());
const cash = (w: World) => w.s().txns.filter((t) => t.type === 'cash_manual').length;
const isSend = (url: string, body: Record<string, unknown>) => (url.endsWith('/message/send/') && typeof body.text === 'string') || url.includes('Messages.json');
const asked = (w: World) => w.calls.filter((c) => isSend(c.url, c.body)).map((c) => String(c.body.text ?? c.body.Body ?? ''));
function holdNextSend(w: World): { release: () => void; reached: Promise<void> } {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  let reach: () => void = () => {};
  const reached = new Promise<void>((r) => { reach = r; });
  let armed = true;
  w.provider.hold = (url, body) => { if (!armed || !isSend(url, body)) return undefined; armed = false; reach(); return gate; };
  return { release, reached };
}

describe('rehearsal 1: a text typed again after Stash replied runs; a double delivery acts once', () => {
  it('"undo", its reply, then "undo" again 19 s later: the second is answered, not dropped', async () => {
    const w = await transportWorld();
    await w.loop('spent £3 on coffee', 'c1');
    sec(w, 20);
    await w.loop('spent £4 on a taxi', 't1');
    expect(cash(w)).toBe(2);
    sec(w, 20);
    await w.loop('undo', 'u1');
    expect(cash(w)).toBe(1);
    const sent = asked(w).length;
    sec(w, 19);
    await w.loop('undo', 'u2');
    expect(asked(w).length).toBeGreaterThan(sent);
    expect(opsCounts().duplicateTexts).toBe(0);
    expect(w.s().inbox.filter((m) => m.text === 'undo')).toHaveLength(2);
  });

  it('"never mind" sent again after its reply was read runs (an answer, not silence)', async () => {
    const w = await transportWorld();
    await w.loop('never mind', 'n1');
    const sent = asked(w).length;
    sec(w, 6);
    await w.loop('never mind', 'n2');
    expect(asked(w).length).toBeGreaterThan(sent);
    expect(opsCounts().duplicateTexts).toBe(0);
  });

  it('LoopMessage delivers the same "yes" twice (same message_id, new webhook id): the split is saved once, one answer', async () => {
    const w = await transportWorld({ switches: ['SPLIT_ENABLED'] });
    await w.loop('split £60 dinner with Jay and Priya', 'p1');
    sec(w, 30);
    const before = asked(w).length;
    await w.loop('yes', 'y1');
    const afterFirst = asked(w).length;
    expect(afterFirst).toBeGreaterThan(before);
    sec(w, 20);
    await w.loop('yes', 'y1'); // the provider's own retry: same message id
    expect(asked(w).length).toBe(afterFirst);
    expect(w.s().splits ?? []).toHaveLength(1);
    expect(w.s().inbox.filter((m) => m.text === 'yes')).toHaveLength(1);
  });

  it('Twilio delivers the same "yes" twice (same MessageSid): the split is saved once', async () => {
    const w = await transportWorld({ switches: ['SPLIT_ENABLED'] });
    await w.twilio('split £60 dinner with Jay and Priya', 'SMa');
    sec(w, 30);
    await w.twilio('yes', 'SMy');
    sec(w, 20);
    await w.twilio('yes', 'SMy');
    expect(w.s().splits ?? []).toHaveLength(1);
    expect(w.s().inbox.filter((m) => m.text === 'yes')).toHaveLength(1);
  });

  it('a "yes" double tap (two message ids) while the first is still being answered: the split is saved once, the copy dropped', async () => {
    const w = await transportWorld({ switches: ['SPLIT_ENABLED'], webhookWaitMs: 20 });
    await w.loop('split £60 dinner with Jay and Priya', 'p1');
    sec(w, 30);
    const h = holdNextSend(w);
    await w.loop('yes', 'y1');
    await h.reached;
    sec(w, 1);
    await w.loop('yes', 'y2');
    h.release();
    await expect.poll(() => opsCounts().duplicateTexts).toBe(1);
    expect(w.s().splits ?? []).toHaveLength(1);
  });

  it('a spend copy 1 s after a fast reply (not yet read): still dropped, logged once', async () => {
    const w = await transportWorld();
    await w.loop('spent £5 on coffee', 'm1');
    sec(w, 1);
    await w.loop('spent £5 on coffee', 'm2');
    expect(cash(w)).toBe(1);
    expect(opsCounts().duplicateTexts).toBe(1);
  });
});
