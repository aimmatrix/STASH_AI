// Owner request, 4 Dec 2026: "users can report issues there in the chat and get it sent to me" (brain/reportTurn.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { world, DETAILS, type World } from './support/sendWorld';
import { readReport, defang, resetOwnerWindow, REPORTS_PER_DAY, OWNER_TEXTS_PER_HOUR } from '../src/brain/reportTurn';
import { reportCopy as copy } from '../src/copy/report';
import { reportTextTo } from '../src/server/alerts';

beforeEach(() => resetOwnerWindow());
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function withOwner(answer: string | null = null): Promise<{ w: World; owner: string[] }> {
  const w = await world();
  const owner: string[] = [];
  w.deps.ownerText = async (line) => { owner.push(line); return answer; };
  return { w, owner };
}

describe('reading a report', () => {
  it.each([
    ['report a problem: the payment link did not open', 'problem', 'the payment link did not open'],
    ['Bug: my balance shows £0', 'problem', 'my balance shows £0'],
    ['feedback - love it, but the recap is long', 'feedback', 'love it, but the recap is long'],
    ['hey stash, I want to report a bug, the split link shows the wrong name', 'problem', 'the split link shows the wrong name'],
    ['I found a bug where the recap came twice', 'problem', 'the recap came twice'],
    ["i'd like to report an issue with the app: it said my bank was gone", 'problem', 'it said my bank was gone'],
  ])('"%s" is a %s with its words', (text, kind, words) => {
    expect(readReport(text)).toEqual({ kind, words });
  });

  it.each(['REPORT', 'report a problem', 'Report a bug.', 'I found a bug', 'how do i report a problem?', 'can I report an issue', 'bug'])(
    '"%s" asks what happened', (text) => {
      expect(readReport(text)).toEqual({ kind: 'problem', words: null });
    },
  );

  it.each(['I have some feedback', 'feedback', 'can i give feedback?'])('"%s" asks for the feedback', (text) => {
    expect(readReport(text)).toEqual({ kind: 'feedback', words: null });
  });

  it.each([
    'report on my spending this month', 'what did I spend this month', 'I have a problem with my budget', 'send £20 to Jay',
    'my weekly report', 'the link doesn\'t work', 'is there a problem with my bank', 'problems paying rent',
  ])('"%s" is not a report', (text) => {
    expect(readReport(text)).toBeNull();
  });

  it('links are broken so the owner cannot tap one', () => {
    expect(defang('it sent me to https://evil.example.com/pay?x=1 and bit.ly/abc.')).toBe('it sent me to https[:]//evil[.]example[.]com/pay?x=1 and bit[.]ly/abc[.]');
    expect(defang('I spent £20.50 at Tesco. Then it broke')).toBe('I spent £20.50 at Tesco. Then it broke');
  });

  it('REPORT_TEXT_TO wins, else ALERT_TEXT_TO', () => {
    expect(reportTextTo({ REPORT_TEXT_TO: '+447700900999', ALERT_TEXT_TO: '+447700900111' })).toBe('+447700900999');
    expect(reportTextTo({ ALERT_TEXT_TO: '+447700900111' })).toBe('+447700900111');
    expect(reportTextTo({ REPORT_TEXT_TO: '07700 900999', ALERT_TEXT_TO: '+447700900111' })).toBeNull();
    expect(reportTextTo({})).toBeNull();
  });
});

describe('a report in the chat', () => {
  it('with its words: texted to the owner with the name, number and channel; one line back', async () => {
    const { w, owner } = await withOwner();
    expect(await w.say('report a problem: the pay link did not open')).toBe(copy.SENT);
    expect(owner).toEqual([copy.owner('problem', 'Sam Test, +447700900123', 'WhatsApp', 'the pay link did not open')]);
    expect(w.s().flags.reportsAt).toHaveLength(1);
    expect(w.logs.join('\n')).not.toContain('pay link');
  });

  it('with no words: asks, and the next text is the report', async () => {
    const { w, owner } = await withOwner();
    expect(await w.say('REPORT')).toBe(copy.ASK_PROBLEM);
    expect(owner).toEqual([]);
    expect(await w.say('ok')).toBe(copy.ASK_PROBLEM);
    expect(await w.say('It keeps saying my bank is not linked but it is')).toBe(copy.SENT);
    expect(owner[0]).toContain('"It keeps saying my bank is not linked but it is"');
    expect(w.s().flags.reportWait).toBeUndefined();
    // The wait is over: an ordinary text is read as usual again.
    expect(await w.say('send £20 to Jay')).not.toBe(copy.SENT);
    expect(owner).toHaveLength(1);
  });

  it('feedback is labelled feedback', async () => {
    const { w, owner } = await withOwner();
    expect(await w.say('I have some feedback')).toBe(copy.ASK_FEEDBACK);
    expect(await w.say('Love the Sunday recap')).toBe(copy.SENT);
    expect(owner[0]).toMatch(/^Stash feedback\n/);
  });

  it('"never mind" drops it; nothing is sent', async () => {
    const { w, owner } = await withOwner();
    await w.say('report a problem');
    expect(await w.say('never mind')).toBe(copy.DROPPED);
    expect(owner).toEqual([]);
    expect(w.s().flags.reportWait).toBeUndefined();
  });

  it('after 30 minutes the wait is over and the text is read as usual', async () => {
    const { w, owner } = await withOwner();
    await w.say('report a problem');
    w.at('2026-11-16', '12:31');
    await w.say('what is my balance');
    expect(owner).toEqual([]);
    expect(w.s().flags.reportWait).toBeUndefined();
  });

  it('in the middle of a payment: the report goes and the payment stays open', async () => {
    const { w, owner } = await withOwner();
    expect(await w.say('send £20 to Jay for dinner')).toMatch(/^What's Jay's sort code/);
    const flow = w.s().flow;
    expect(await w.say('bug: it asked me for a sort code twice')).toBe(copy.SENT);
    expect(owner).toHaveLength(1);
    expect(w.s().flow).toEqual(flow);
    expect(await w.say(DETAILS)).not.toBe(copy.SENT);
    expect(owner).toHaveLength(1);
  });

  it('no owner number: never says sent; tells them to email support', async () => {
    const w = await world();
    expect(await w.say('report a problem: nothing loads')).toBe(copy.NOT_SENT);
    expect(w.s().flags.reportsAt).toBeUndefined();
    expect(w.logs).toContain('report: not sent to the owner (no owner number set up)');
  });

  it('the text failed: never says sent', async () => {
    const { w } = await withOwner('rate_limited');
    expect(await w.say('report a problem: nothing loads')).toBe(copy.NOT_SENT);
    const { w: w2 } = await withOwner();
    w2.deps.ownerText = async () => { throw new Error('boom'); };
    expect(await w2.say('report a problem: nothing loads')).toBe(copy.NOT_SENT);
  });

  it(`at most ${REPORTS_PER_DAY} a day per person`, async () => {
    const { w, owner } = await withOwner();
    for (let i = 0; i < REPORTS_PER_DAY; i++) expect(await w.say(`bug: number ${i + 1} broke`)).toBe(copy.SENT);
    expect(await w.say('bug: one more thing broke')).toBe(copy.TOO_MANY);
    expect(owner).toHaveLength(REPORTS_PER_DAY);
    w.at('2026-11-17', '12:01');
    expect(await w.say('bug: the next day it broke again')).toBe(copy.SENT);
  });

  it(`at most ${OWNER_TEXTS_PER_HOUR} texts an hour to the owner, from everyone`, async () => {
    const { w, owner } = await withOwner();
    for (let i = 0; i < OWNER_TEXTS_PER_HOUR; i++) {
      w.s().flags.reportsAt = [];
      w.deps.store.put(w.s());
      expect(await w.say(`bug: number ${i + 1} broke`)).toBe(copy.SENT);
    }
    const s = w.s(); s.flags.reportsAt = []; w.deps.store.put(s);
    expect(await w.say('bug: one too many')).toBe(copy.NOT_SENT);
    expect(owner).toHaveLength(OWNER_TEXTS_PER_HOUR);
  });

  it('a long report is cut for the owner and its links broken', async () => {
    const { w, owner } = await withOwner();
    await w.say(`bug: go to evil.com ${'x'.repeat(2000)}`);
    expect(owner[0]).toContain('evil[.]com');
    expect(owner[0].length).toBeLessThan(1000);
  });

  it('a photo with no words while waiting: asks for words', async () => {
    vi.stubEnv('MEDIA_ENABLED', '1');
    const { w } = await withOwner();
    await w.say('report a problem');
    const { handleInbound } = await import('../src/brain/router');
    const out = await handleInbound(w.deps, { userId: w.userId, text: '', channel: 'simulator', images: [{ mimeType: 'image/png', data: 'aGVsbG8=' }] } as never);
    expect(out.map((m) => m.text).join('\n')).toBe(copy.NEED_WORDS);
    expect(w.s().flags.reportWait).toBeDefined();
  });
});
