// Live retest (19 Nov 2026): "never mind" at the correction ask got two acknowledgements: "Okay, it stays at £20." and then the stray-reply
// "Okay. Text "help" any time to see what I can do.". One bubble now; what is saved is exactly as before (nothing changes).
import { describe, expect, it } from 'vitest';
import { chat, DEMO_SWITCHES } from './support/chat';

async function atTheAsk() {
  const w = await chat({ switches: DEMO_SWITCHES });
  const say = async (t: string) => { w.clock.set(new Date(w.clock.now().getTime() + 60_000).toISOString()); return w.say(t); };
  await say('spent 20 on shoes');
  await say('how much have i spent today');
  expect(await say('no i meant 30')).toEqual(['Do you mean the £20 on shoes? Reply yes to make it £30, or no to leave it.']);
  return { ...w, say };
}
const saved = (s: ReturnType<Awaited<ReturnType<typeof chat>>['s']>) => JSON.stringify({ txns: s.txns.map((t) => [t.id, t.amount, t.description]), goals: s.goals, flow: s.flow ?? null, q: s.questions.map((q) => q.status), undo: (s.undo ?? []).length });

describe('a way out at the correction ask: one acknowledgement', () => {
  it.each(['never mind', 'nevermind', 'never mind thanks', 'leave it', 'forget it', 'nvm', 'cancel', 'drop it', 'Never mind!'])('%s', async (t) => {
    const w = await atTheAsk();
    const out = await w.say(t);
    expect(out).toEqual(['Okay, it stays at £20.']);
    expect(w.s().txns.find((x) => x.description.toLowerCase().includes('shoes'))?.amount).toBe(-2000);
    expect(w.s().flow).toBeUndefined();
  });

  // Small nits (19 Nov 2026, live): still two bubbles for a let-go with more words in it. The ask now answers these itself (redoAskTurn
  // settlesAsk) instead of saying its line and handing the text on to the stray-reply or not-understood line.
  it.each(['Never mind, leave it', 'never mind it\u2019s fine', 'oops never mind', 'sorry never mind', 'never mind, my mistake', 'actually never mind',
    "it's fine", 'all good', 'no worries', 'keep it', 'leave it as it is', 'fair enough', 'not sure'])('%s: one bubble, nothing changed', async (t) => {
    const w = await atTheAsk();
    const b = await atTheAsk();
    expect(await w.say(t)).toEqual(['Okay, it stays at £20.']);
    await b.say('no');
    expect(saved(w.s())).toBe(saved(b.s()));
  });

  // (Terra round 4, H7, expectation changed: a text of its own is done first and the ask is put again after it, once; was "Okay, it stays
  // at £20." first and the ask gone.)
  it('a text with something of its own is still read, and the ask is put again after it', async () => {
    const w = await atTheAsk();
    const out = await w.say('spent 5 on coffee');
    expect(out[0]).toMatch(/^Got it, £5 on coffee/);
    expect(out.at(-1)).toMatch(/Reply yes to make it/);
    expect(w.s().txns.some((x) => x.amount === -500)).toBe(true);
    expect(w.s().flow?.type).toBe('redo');
    // (A second text of its own lets it go, in its line first, as before.)
    expect((await w.say('spent 3 on a drink'))[0]).toBe('Okay, it stays at £20.');
    expect(w.s().flow).toBeUndefined();
  });

  it('the same state as the plain "no" (nothing applied either way)', async () => {
    const a = await atTheAsk();
    const b = await atTheAsk();
    expect(await a.say('no')).toEqual(['Okay, it stays at £20.']);
    await b.say('never mind');
    expect(saved(b.s())).toBe(saved(a.s()));
  });

  it('"stop" is never read as a way out of the ask (it stays the opt-out it is)', async () => {
    const w = await atTheAsk();
    const out = (await w.say('stop')).join(' ');
    expect(out).not.toBe('Okay, it stays at £20.');
  });

  it('"Okay 👍" answers a stray "never mind" with nothing open (Terra stress test, 20 Nov 2026: no help pointer)', async () => {
    const w = await chat({ switches: DEMO_SWITCHES });
    expect(await w.say('never mind')).toEqual(['Okay 👍']);
  });
});
