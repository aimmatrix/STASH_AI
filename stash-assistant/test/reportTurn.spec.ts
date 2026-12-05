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
    ['report a bug where the recap came twice', 'problem', 'the recap came twice'],
    ['I found a bug where the recap came twice', 'problem', 'the recap came twice'],
    ["i'd like to report an issue with the app: it said my bank was gone", 'problem', 'it said my bank was gone'],
  ])('"%s" is a %s with its words', (text, kind, words) => {
    expect(readReport(text)).toMatchObject({ kind, words });
  });

  it.each(['REPORT', 'report a problem', 'Report a bug.', 'I found a bug', 'how do i report a problem?', 'can I report an issue', 'bug'])(
    '"%s" asks what happened', (text) => {
      expect(readReport(text)).toMatchObject({ kind: 'problem', words: null });
    },
  );

  it.each(['I have some feedback', 'feedback', 'can i give feedback?'])('"%s" asks for the feedback', (text) => {
    expect(readReport(text)).toEqual({ kind: 'feedback', words: null });
  });

  it.each([
    'report on my spending this month', 'what did I spend this month', 'I have a problem with my budget', 'send £20 to Jay',
    'my weekly report', 'the link doesn\'t work', 'is there a problem with my bank', 'problems paying rent', 'I have an issue with my budget',
  ])('"%s" is not a report', (text) => {
    expect(readReport(text)).toBeNull();
  });

  // Broadened, 5 Dec 2026: other ways people say it.
  it.each([
    ['complaint: the recap came at 3am', 'problem', 'the recap came at 3am'],
    ['tell the team the Sunday recap is empty', 'problem', 'the Sunday recap is empty'],
    ['can you let the developers know that the split page is blank', 'problem', 'the split page is blank'],
    ['pass this on to the team: my goal vanished', 'problem', 'my goal vanished'],
    ['I want to make a complaint, nobody answered my email', 'problem', 'nobody answered my email'],
    ['reprot a bug - the recap is wrong', 'problem', 'the recap is wrong'],
    ['i have an idea for the app: dark mode', 'feedback', 'dark mode'],
    ['suggestion: weekly goals', 'feedback', 'weekly goals'],
  ])('"%s" is a %s with its words', (text, kind, words) => {
    expect(readReport(text)).toMatchObject({ kind, words });
  });

  it.each([
    'the app keeps crashing every time I open the recap',
    'Stash has been really slow all day and keeps freezing on me',
    "why aren't you replying to anything I send you today",
    'something is wrong with the app, it keeps saying I have no goals',
    'the bot no dey work since morning, e just dey hang',
  ])('"%s" is a problem, sent as it is', (text) => {
    expect(readReport(text)).toMatchObject({ kind: 'problem', words: text });
  });

  it.each([
    'the app is broken', "you're not working", 'stash keeps crashing', 'why is the app not loading', 'whats wrong with you',
    'I keep getting an error', 'there is a glitch', 'I want to complain', 'contact support', 'tell the devs', 'report this',
    'complaint', 'I have a complaint', 'I have a problem with the app', 'the app no dey work', 'app is so buggy lol',
  ])('"%s" asks what happened', (text) => {
    expect(readReport(text)).toMatchObject({ words: null });
    expect(readReport(text)?.kind).toBe('problem');
    expect(readReport(text)?.offer).toBeUndefined();
  });

  it.each([
    "it's not working", 'this isnt working', 'nothing is loading', 'something went wrong', 'it crashed', 'error', 'it keeps freezing',
    'e no dey work', 'why is this not working', 'everything is broken', 'it froze when I opened it',
  ])('"%s" (names nothing) is offered first', (text) => {
    expect(readReport(text)).toEqual({ kind: 'problem', words: text, offer: true });
  });

  it.each([
    "you're wrong", "that's wrong", "that's not right", 'this is wrong, I spent £30', 'you down for football?', "you don't understand",
    "the link isn't working", "it's not working, the link won't open", "my card isn't working", 'you didnt send the link',
    "the payment isn't going through", 'my bank is not working', 'log that, £5 coffee', 'raise it to £50', 'flag this transaction',
    'tell jay i paid', 'send this to Jay', 'report on my spending', 'reports', 'did it go through?', 'did this go through', 'did it work?',
    'did it send', 'is it working now?',
  ])('"%s" is not a report (left to what reads it now)', (text) => {
    expect(readReport(text)).toBeNull();
  });

  it('a complaint about the bank or balance (no link or payment) is offered first', () => {
    expect(readReport("the app isn't showing my balance")).toEqual({ kind: 'problem', words: "the app isn't showing my balance", offer: true });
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

  it('"it\'s not working": offered; YES sends it', async () => {
    const { w, owner } = await withOwner();
    expect(await w.say("it's not working")).toBe(copy.OFFER);
    expect(owner).toEqual([]);
    expect(await w.say('yes')).toBe(copy.SENT);
    expect(owner[0]).toContain('"it\'s not working"');
  });

  it('"it\'s not working": more words are added to it', async () => {
    const { w, owner } = await withOwner();
    await w.say('nothing is loading');
    expect(await w.say('the recap page just spins')).toBe(copy.SENT);
    expect(owner[0]).toContain('"nothing is loading\nthe recap page just spins"');
  });

  it('"it\'s not working" then "no": nothing is sent', async () => {
    const { w, owner } = await withOwner();
    await w.say('something went wrong');
    expect(await w.say('nah its fine')).toBe(copy.DROPPED);
    expect(owner).toEqual([]);
  });

  it('while waiting, a plain money ask lets the wait go and is read as usual', async () => {
    const { w, owner } = await withOwner();
    await w.say('it crashed');
    expect(await w.say('send £20 to Jay')).toMatch(/^What's Jay's sort code/);
    expect(owner).toEqual([]);
    expect(w.s().flags.reportWait).toBeUndefined();
  });

  it('a vague "it\'s not working" in the middle of a payment is left to the payment', async () => {
    const { w, owner } = await withOwner();
    await w.say('send £20 to Jay for dinner');
    const flow = w.s().flow;
    expect(await w.say("it's not working")).not.toBe(copy.OFFER);
    expect(owner).toEqual([]);
    expect(w.s().flow?.type).toBe(flow?.type);
  });

  it('a strong complaint with its words is sent at once', async () => {
    const { w, owner } = await withOwner();
    expect(await w.say('the app keeps crashing every time I open the recap')).toBe(copy.SENT);
    expect(owner[0]).toContain('"the app keeps crashing every time I open the recap"');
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
