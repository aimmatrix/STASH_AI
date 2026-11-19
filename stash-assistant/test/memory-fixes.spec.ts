// Review fixes for the memory merge: a waiting question is answered before memory reads the rest,
// shortening never splits a figure, forget/delete leave a flow alone, and the trial notice uses
// the day's one proactive message.
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { signUp } from './support/signUp';
import { handleInbound } from '../src/brain/router';
import { advanceTo } from '../src/scheduler/scheduler';
import { buildChatContext, refresh } from '../src/brain/context';
import { guardReply, shortenReply } from '../src/brain/guard';
import { REPLY_LIMITS } from '../src/brain/replyStyle';
import { YES_NO_KINDS } from '../src/engine/answers';
import type { ChatContext, Deps, OutboundMessage } from '../src/types';

type PersonaId = 'sam' | 'priya' | 'jay' | 'alex';

async function setup(persona: PersonaId = 'sam', startIso = '2026-11-09T16:41:00Z') {
  const store = createStore();
  const clock = createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: persona, consent: true });
  const state = store.require(userId);
  const say = (text: string) => handleInbound(deps, { userId, text, channel: 'simulator' });
  return { deps, state, say, userId, store };
}
const questions = (out: OutboundMessage[]) => out.reduce((n, m) => n + (m.text.match(/\?/g) ?? []).length, 0);

describe('a waiting question is answered before memory reads the rest', () => {
  async function withYesNo() {
    const s = await setup('jay');
    const q = s.state.questions.find((x) => x.status === 'asked' && YES_NO_KINDS.has(x.kind));
    expect(q, 'jay has a yes/no question waiting').toBeDefined();
    return { ...s, q: q! };
  }

  it('"yes, going out friday": no clear yes: nothing answered, no plan saved, the question asked again', async () => {
    // (Merge M6, MR3a finding 1, the decided rule, expectation changed: after a yes, only a joined sure spend of its own or a question the
    // code answers with confidence makes it a clear yes. A plan, a fact, or "can I afford…" (the honest "I can't answer that exactly" line,
    // no confident answer) is not: nothing is applied, nothing is noted, and the question is asked again.)
    const { say, state, q } = await withYesNo();
    const out = await say('yes, going out friday');
    expect(state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(state.memories ?? []).toEqual([]);
    expect(out.at(-1)?.text).toContain(q.prompt.split('\n')[0]);
  });

  it('a plain "yes" still just answers the question', async () => {
    const { say, state, q } = await withYesNo();
    const out = await say('yes');
    expect(out[0].kind).toBe('answer_ack');
    expect(state.questions.find((x) => x.id === q.id)?.status).toBe('answered');
    expect(state.memories ?? []).toEqual([]);
  });

  it('"1" answers an open, recent numbered question', async () => {
    const s = await setup('sam', '2026-11-09T09:00:00Z');
    const q = s.state.questions.find((x) => x.status === 'asked')!;
    expect(q.options.length).toBeGreaterThan(0);
    const out = await s.say('1');
    expect(out[0].kind).toBe('answer_ack');
    expect(s.state.questions.find((x) => x.id === q.id)?.status).toBe('answered');
  });

  it('a plan with no question waiting is still noted by memory', async () => {
    const s = await setup('sam');
    for (const q of s.state.questions) q.status = 'skipped';
    const out = await s.say('yes, going out friday');
    expect(out).toHaveLength(1);
    expect(out[0].text).toMatch(/night out on Fri/);
  });
});

describe('shortening keeps figures whole', () => {
  // Task 4.3: a model reply of more than three sentences is rejected, not cut, so the wordy replies here are three sentences at most
  // (still over 40 words, so the cut to whole sentences still happens).
  const tail = ' That is plenty for a quiet one so enjoy it and do not worry about the rest of the week at all.';
  const longTail = tail.repeat(2);
  // Quality push (17 Nov 2026): the 40-word cut is now the 'short' length (a person who asked for short replies); the default is longer.
  function ctx(allowed: string[]): ChatContext {
    return { ...({} as ChatContext), allowedNumbers: allowed, replyDetail: 'short' };
  }
  it('a £ decimal and a ₦ decimal in a long reply are kept exactly', () => {
    const gbp = guardReply(`You have £493.85 this week.${longTail}`, ctx(['£493.85']));
    expect(gbp.ok && gbp.text).toBe('You have £493.85 this week. That is plenty for a quiet one so enjoy it and do not worry about the rest of the week at all.');
    const ngn = guardReply(`You have ₦1,250.50 left.${longTail}`, ctx(['₦1,250.50']));
    expect(ngn.ok && ngn.text.startsWith('You have ₦1,250.50 left. ')).toBe(true);
    expect(ngn.ok && ngn.text.split(/\s+/).length).toBeLessThanOrEqual(REPLY_LIMITS.short.words);
  });
  it('shortenReply never splits inside a figure or after an abbreviation', () => {
    const t = `Your rent is £493.85 a month, e.g. the flat on St. James Road costs ₦1,250.50 a day.${tail.repeat(3)}`;
    const out = shortenReply(t, REPLY_LIMITS.short.words)!;
    expect(out).toContain('£493.85');
    expect(out).toContain('₦1,250.50');
    expect(out.startsWith('Your rent is £493.85 a month, e.g. the flat on St. James Road costs ₦1,250.50 a day.')).toBe(true);
    expect(shortenReply(`Try e.g. a coffee.${tail.repeat(3)}`, REPLY_LIMITS.short.words)!.startsWith('Try e.g. a coffee. That is plenty')).toBe(true);
  });
  it('a made-up figure is still rejected, before and after the cut', () => {
    expect(guardReply(`You have £493.85 this week.${longTail}`, ctx(['£493.80'])).ok).toBe(false);
    const lateFigure = guardReply(`You have £493.85 this week.${tail} Also £777 is a lot of money to have left over for a quiet week like this one.`, ctx(['£493.85']));
    expect(!lateFigure.ok && lateFigure.reason).toContain('£777');
  });
  it('the figure check also runs on the text that is sent', async () => {
    const s = await setup('sam', '2026-11-09T10:00:00Z');
    const c = buildChatContext(s.state, refresh(s.state, new Date('2026-11-09T10:00:00Z')));
    const v = guardReply(`You have £230 this week.${longTail}`, c);
    expect(v.ok && v.text.match(/£[\d,.]+/g)).toEqual(['£230']);
  });
});

describe('forget and delete leave a waiting flow alone', () => {
  it('"forget it" while a goal waits for an amount gets the flow\'s own reply', async () => {
    const s = await setup('sam');
    for (const q of s.state.questions) q.status = 'skipped';
    await s.say('save for a holiday');
    expect(s.state.flow).toBeDefined();
    const out = await s.say('forget it');
    // Fix round 4 (H-1): a way out lets an open question go first time, in the flow's own one line (never a memory "forgotten").
    expect(out[0].text).toBe("Okay, I've dropped Holiday.");
    expect(s.state.flow).toBeUndefined();
    expect(s.state.memories?.[0]?.status ?? 'active').toBe('active');
  });
  // (Task 5.1: "delete my account" is now the data-deletion request, test/stop.spec.ts; this keeps the same check with another delete-ish text.)
  it('"delete the usual stuff" falls through to normal routing, not "I don\'t have that saved"', async () => {
    const s = await setup('sam');
    for (const q of s.state.questions) q.status = 'skipped';
    const out = await s.say('delete the usual stuff');
    // Task 4.1 (item 4): with no model the unparsed text gets the "what I can do" line, not a menu (it is still not "I don't have that saved").
    expect(out.map((m) => m.text)).toEqual(['I\'m not sure what you mean. Try "I spent £12 on lunch" or "what can I spend today".']);
  });
  it('"forget the night out" with a saved plan still removes it', async () => {
    const s = await setup('sam');
    for (const q of s.state.questions) q.status = 'skipped';
    await s.say('going out friday');
    const out = await s.say('forget the night out');
    expect(out[0].text).toBe('Done, forgotten.');
    // Run 9 task 24.1: forget DELETES the plan (it used to stay, marked forgotten).
    expect(s.state.memories ?? []).toHaveLength(0);
  });
});

describe('the trial notice is the day\'s one proactive message', () => {
  it('trial ends 13 Nov and a plan is on Fri 13 Nov: Thu 12 Nov 18:00 sends the trial notice only', async () => {
    const s = await setup('sam', '2026-11-09T10:00:00Z');
    for (const q of s.state.questions) q.status = 'skipped';
    await s.say('going out friday');
    s.state.profile.trialEndsAt = '2026-11-13T12:00:00.000Z';
    delete s.state.profile.paidAt;
    const sent = await advanceTo(s.deps, londonAt('2026-11-12', '18:30'), { everyday: false });
    expect(sent.filter((m) => m.at.startsWith('2026-11-12T18:00')).map((m) => m.kind)).toEqual(['trial']);
    expect(s.state.flags.lastProactiveDay).toBe('2026-11-12');
  });
});

describe('forget inside a "did you mean" menu', () => {
  it('still removes the saved item (the menu is only a pick, not a question for the text)', async () => {
    const s = await setup('sam', '2026-11-09T10:00:00Z');
    for (const q of s.state.questions) q.status = 'skipped';
    await s.say('just got back from uni');
    await s.say('£12'); // task 4.1: unparsed text no longer opens a menu with no model; a lone amount still does
    expect(s.state.flow?.type).toBe('clarify');
    expect((await s.say('forget the university'))[0].text).toBe('Done, forgotten.');
  });
});

describe('round 2: the rest of "yes, …" is never dropped; a bare forget in a menu goes to the menu', () => {
  async function jayWithYesNo() {
    const s = await setup('jay');
    const q = s.state.questions.find((x) => x.status === 'asked' && YES_NO_KINDS.has(x.kind))!;
    expect(q).toBeDefined();
    return { ...s, q };
  }

  it('"yes, can I afford drinks tomorrow?": no clear yes (no confident code answer): asked again', async () => {
    // (Merge M6, MR3a finding 1, the decided rule, expectation changed: after a yes, only a joined sure spend of its own or a question the
    // code answers with confidence makes it a clear yes. A plan, a fact, or "can I afford…" (the honest "I can't answer that exactly" line,
    // no confident answer) is not: nothing is applied, nothing is noted, and the question is asked again.)
    const { say, state, q } = await jayWithYesNo();
    const out = await say('yes, can I afford drinks tomorrow?');
    expect(state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(state.memories ?? []).toEqual([]);
    expect(out.at(-1)?.text).toContain(q.prompt.split('\n')[0]);
  });

  it('"yes, going out friday": no clear yes: nothing saved, asked again', async () => {
    // (Merge M6, MR3a finding 1, the decided rule, expectation changed: after a yes, only a joined sure spend of its own or a question the
    // code answers with confidence makes it a clear yes. A plan, a fact, or "can I afford…" (the honest "I can't answer that exactly" line,
    // no confident answer) is not: nothing is applied, nothing is noted, and the question is asked again.)
    const { say, state, q } = await jayWithYesNo();
    const out = await say('yes, going out friday');
    expect(state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(state.memories ?? []).toEqual([]);
    expect(out.at(-1)?.text).toContain(q.prompt.split('\n')[0]);
  });

  it('"yes, I\'m at uni": no clear yes: nothing saved, asked again', async () => {
    // (Merge M6, MR3a finding 1, the decided rule, expectation changed: after a yes, only a joined sure spend of its own or a question the
    // code answers with confidence makes it a clear yes. A plan, a fact, or "can I afford…" (the honest "I can't answer that exactly" line,
    // no confident answer) is not: nothing is applied, nothing is noted, and the question is asked again.)
    const { say, state, q } = await jayWithYesNo();
    const out = await say("yes, I'm at uni");
    expect(state.questions.find((x) => x.id === q.id)?.status).toBe('asked');
    expect(state.memories ?? []).toEqual([]);
    expect(out.at(-1)?.text).toContain(q.prompt.split('\n')[0]);
  });

  it('a bare "forget it" in an open "did you mean" menu re-shows the menu and keeps the plan', async () => {
    const s = await setup('sam', '2026-11-09T10:00:00Z');
    for (const q of s.state.questions) q.status = 'skipped';
    await s.say('going out friday');
    await s.say('£12'); // task 4.1: "hmm" no longer opens a menu with no model; a lone amount still does
    expect(s.state.flow?.type).toBe('clarify');
    const out = await s.say('forget it');
    expect(out[0].text).not.toContain('forgotten');
    // Fix round 4 (H-1): "forget it" is a way out: the menu goes first time, in one line, and no note is forgotten (it was re-asked
    // under "I didn't catch that." in fix round 3, which trapped people).
    expect(out[0].text).not.toContain("I didn't catch that.");
    expect(out[0].text).not.toContain('Did you mean');
    expect(s.state.flow).toBeUndefined();
    expect(s.state.memories?.[0].status).toBe('active');
  });
});
