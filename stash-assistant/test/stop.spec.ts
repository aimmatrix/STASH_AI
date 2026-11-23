// Phase 5, task 5.1: STOP, START and "delete my data".
//   1  what counts as STOP (and what does not)
//   2  STOP from every state: nothing but one confirmation is ever sent
//   3  nothing is sent to a stopped number by anything (the transport and the scheduler)
//   4  START resumes with one line; nothing missed is replayed; trial and billing are untouched
//   5  "delete my data": one confirmation, then everything of theirs is gone, the bank is told
//   6  the bank providers' revoke calls (mocked; UNVERIFIED against the live APIs)
// No network: a fake fetch behind the real sender records everything that would reach a phone.
// These tests read behaviour only (no import of brain/stop.ts at the top), so they fail cleanly on the code before the task.
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createSender } from '../src/transport';
import { createRecordingSender } from '../src/transport/outbox';
import { onboardUser } from '../src/brain/onboard';
import { completeLink } from '../src/brain/linking';
import { handleInbound } from '../src/brain/router';
import { receiveInbound } from '../src/server/inbound';
import { advanceTo } from '../src/scheduler/scheduler';
import { createCategoryLibrary, learnFromUser } from '../src/engine/categoryLibrary';
import { completeRelink } from '../src/bank/sync';
import { newUserState } from '../src/store/store';
import { createProviders } from '../src/bank';
import { createMono } from '../src/bank/mono';
import { createTrueLayer } from '../src/bank/truelayer';
import { createVault } from '../src/bank/vault';
import { bankWorld, TEST_KEY, TL_REFRESH } from './support/fakeBank';
import type { Deps, OutboundKind, UserState } from '../src/types';

const MON = '2026-11-09T10:00:00.000Z'; // Monday 10:00 London
const PHONE = '+447700900123';
const DAY = 24 * 3_600_000;
const at = (day: string, hhmm: string) => londonAt(day, hhmm);
const ENV = {
  TWILIO_ACCOUNT_SID: 'ACtest', TWILIO_AUTH_TOKEN: 'twilio-secret', TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886',
  ALLOWED_WHATSAPP_NUMBERS: `${PHONE},+447700900456`,
};
const ALL_KINDS: OutboundKind[] = [
  'welcome', 'question', 'answer_ack', 'daily_reminder', 'over_alert', 'eod_rebalance', 'weekly_review', 'goal_confirm', 'goal_update',
  'bill_heads_up', 'income_landed', 'reply', 'system', 'intro', 'link', 'bank_linked', 'digest', 'budget', 'subscriptions', 'sub_reminder',
  'trial', 'event_eve',
];

/** The real sender behind a fake Twilio: `sent` is everything that would reach the phone. */
function world(o: { file?: string; library?: boolean } = {}) {
  const store = createStore(o.file ? { file: o.file } : {});
  const clock = createClock(MON);
  const sent: { to: string; text: string }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const b = new URLSearchParams(String(init.body));
    sent.push({ to: String(b.get('To')), text: String(b.get('Body')) });
    return new Response(JSON.stringify({ sid: `SM${sent.length}` }), { status: 201 });
  }) as unknown as typeof fetch;
  const send = createSender({ store, clock, env: ENV, fetchImpl });
  const library = o.library ? createCategoryLibrary() : undefined;
  const deps: Deps = { store, clock, llm: null, send, baseUrl: 'https://stash.test', ...(library ? { library } : {}) };
  const signUp = async (persona: 'sam' | 'bank', phone = PHONE) => {
    const { userId } = await onboardUser(deps, {
      name: 'Sam', phone, personaId: persona, consent: true, email: 'sam@example.com', channel: 'whatsapp', sendToWhatsApp: true,
    });
    return userId;
  };
  /** A text from the person's phone, through the real inbound path (the first one releases held sign-up messages). */
  const text = (t: string, phone = PHONE) => receiveInbound(deps, send, { phone, text: t, channel: 'whatsapp' });
  const state = (id: string): UserState => store.require(id);
  const settle = (id: string) => { const s = state(id); for (const q of s.questions) q.status = 'answered'; store.put(s); };
  const move = (mut: (s: UserState) => void, id: string) => { const s = state(id); mut(s); store.put(s); };
  return { store, clock, deps, send, sent, library, signUp, text, state, settle, move };
}
type World = ReturnType<typeof world>;

// =====================================================================================================================
describe('1. what counts as STOP', () => {
  const STOPS = ['STOP', 'stop', 'Stop.', 'STOP!', ' stop ', 'STOPALL', 'STOP ALL', 'stop all', 'Unsubscribe', 'UNSUBSCRIBE', 'quit', 'END', 'stop texting me',
    'Stop messaging me', 'please stop', 'stop 🛑', "stop it", 'leave me alone', 'opt out',
    'stop pls', 'stop thanks', 'unsubscribe me', 'stop stop', 'STOP ALL MESSAGES', 'stop now please'];
  const NOT_STOPS = ['stop sending me daily texts', 'daily off', "I can't stop spending", 'I need to stop it with the takeaways', 'stop the daily reminders',
    'please stop texting me every morning', 'cancel', 'cancel my subscription', 'how do I stop overspending', 'pause', 'start', 'stopped at the shop for 5',
    'bus stop £3', 'delete', 'help', 'stop sending me daily texts please', 'stop me spending', 'end of the month', 'I quit my job'];

  for (const t of STOPS) {
    it(`"${t}" opts out (one confirmation, nothing else)`, async () => {
      const w = world();
      const id = await w.signUp('sam');
      await w.text('Hi Stash');
      w.sent.length = 0;
      await w.text(t);
      expect(w.state(id).profile.stopped).toBe(true);
      expect(w.sent).toHaveLength(1);
      expect(w.sent[0].text).toMatch(/opted out/i);
      expect(w.sent[0].text).toContain('START');
    });
  }

  for (const t of NOT_STOPS) {
    it(`"${t}" does not opt out`, async () => {
      const w = world();
      const id = await w.signUp('sam');
      await w.text('Hi Stash');
      w.settle(id);
      await w.text(t);
      expect(w.state(id).profile.stopped).toBeFalsy();
      expect(w.sent.every((m) => !/opted out/i.test(m.text))).toBe(true);
    });
  }

  it('STOP is the first step: it beats the soft pause, "undo" wording and the ended-trial reply', async () => {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('Hi Stash');
    // (Production readiness R7-3: the pay gate never answers before the bank link, so this person has linked: onboarding done.)
    w.move((s) => { s.profile.trialEndsAt = new Date(new Date(MON).getTime() - 3 * DAY).toISOString(); if (s.onboarding) s.onboarding.step = 'done'; }, id); // trial ended, unpaid
    w.sent.length = 0;
    await w.text('hello'); // control: an ended-trial person gets the pay link for any text
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toContain('/pay/');
    w.sent.length = 0;
    await w.text('STOP');
    expect(w.sent.map((m) => m.text)).toHaveLength(1);
    expect(w.sent[0].text).not.toContain('/pay/');
    expect(w.sent[0].text).toMatch(/opted out/i);
  });
});

// =====================================================================================================================
describe('2. STOP from every state: one confirmation, nothing else, held messages dropped', () => {
  const afterStop = async (w: World, id: string) => {
    // Later texts get no reply at all (HELP and START are the only exceptions).
    const n = w.sent.length;
    for (const t of ['hi', 'how much can I spend today', '1', 'yes', 'save £400 for a holiday', 'March', 'link', 'hello?']) await w.text(t);
    expect(w.sent).toHaveLength(n);
    expect(w.state(id).inbox.at(-1)?.text).toBe('hello?'); // still written to the thread
  };

  it('pending: never texted, sign-up messages held: STOP drops them and sends only the confirmation; they never go afterwards', async () => {
    const w = world();
    const id = await w.signUp('sam');
    expect(w.sent).toHaveLength(0);
    expect(w.state(id).outbox.map((m) => m.delivery?.status)).toEqual(['held', 'held']);
    await w.text('STOP');
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toMatch(/opted out/i);
    const s = w.state(id);
    expect(s.profile.stopped).toBe(true);
    expect(s.outbox.filter((m) => m.kind !== 'optout').map((m) => m.delivery?.status)).toEqual(['dropped', 'dropped']);
    expect(await w.send.flushHeld(id)).toBe(0);
    await afterStop(w, id);
  });

  it('pending with the bank sign-up (intro and link held): same', async () => {
    const w = world();
    const id = await w.signUp('bank');
    expect(w.state(id).outbox.map((m) => m.kind)).toEqual(['intro', 'link']);
    await w.text('Stop');
    expect(w.sent.map((m) => m.text)).toHaveLength(1);
    expect(w.sent[0].text).toMatch(/opted out/i);
    expect(w.state(id).outbox.filter((m) => m.delivery?.status === 'held')).toHaveLength(0);
    expect(w.sent.some((m) => m.text.includes('/link/'))).toBe(false);
    await afterStop(w, id);
  });

  it('mid-link: the link finishing after STOP attaches no bank, sends nothing, and the consent is ended at the provider', async () => {
    const world0 = await bankWorld({ clock: 'virtual', start: MON, paid: false });
    // A second person in the middle of linking, on the same fake bank.
    const { deps, bank } = world0;
    const calls: string[] = [];
    const wrapped = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(String(input));
      if (u.host === 'auth.truelayer-sandbox.com' && u.pathname === '/api/delete') { calls.push(`${init?.method} ${u.pathname} ${(init?.headers as Record<string, string>).authorization}`); return new Response('{}', { status: 200 }); }
      return bank.fetch(input, init);
    }) as typeof fetch;
    deps.bank = { providers: createProviders(world0.env, wrapped, () => deps.clock.now()), vault: deps.bank!.vault };
    const sentTo: string[] = [];
    const inner = deps.send;
    deps.send = async (u, k, t) => { sentTo.push(k); return inner(u, k, t); };
    const { userId } = await onboardUser(deps, { name: 'Alex', phone: '+447700900456', personaId: 'bank', consent: true, email: 'alex@example.com' });
    expect(deps.store.require(userId).onboarding?.step).toBe('link');
    await handleInbound(deps, { userId, text: 'STOP', channel: 'simulator' });
    sentTo.length = 0;
    const linked = await deps.bank.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    await completeLink(deps, deps.store.require(userId), linked);
    const s = deps.store.require(userId);
    expect(s.bank).toBeUndefined();
    expect(s.onboarding?.step).toBe('link'); // still to link, after START
    expect(sentTo).toEqual([]);
    expect(calls).toEqual(['DELETE /api/delete Bearer at-2']);
  });

  it('mid-onboarding question: the open question stays unanswered, a later "1" is not read as its answer', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    expect(w.state(id).questions.some((q) => q.status === 'asked')).toBe(true);
    const rules = w.state(id).rules.length;
    w.sent.length = 0;
    await w.text('STOP');
    expect(w.sent).toHaveLength(1);
    await w.text('1');
    expect(w.sent).toHaveLength(1);
    expect(w.state(id).rules).toHaveLength(rules);
    expect(w.state(id).questions.some((q) => q.status === 'answered')).toBe(false);
  });

  it('mid-flow: the open goal flow is cleared and the next answer starts nothing', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    w.settle(id);
    await w.text('I want to save £400 for a holiday');
    expect(w.state(id).flow).toBeDefined();
    w.sent.length = 0;
    await w.text('STOP');
    expect(w.state(id).flow).toBeUndefined();
    expect(w.sent).toHaveLength(1);
    await w.text('March');
    expect(w.sent).toHaveLength(1);
    expect(w.state(id).goals).toHaveLength(0);
  });

  it('paused: STOP still opts out (one confirmation), it is not answered with the pause notice', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    await w.text('pause');
    w.sent.length = 0;
    await w.text('STOP');
    expect(w.sent.map((m) => m.text)).toHaveLength(1);
    expect(w.sent[0].text).toMatch(/opted out/i);
    expect(w.state(id).profile.stopped).toBe(true);
  });

  it('trial active: STOP keeps the trial dates and the pay token', async () => {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('Hi Stash');
    const { trialEndsAt, payToken, paidAt } = w.state(id).profile;
    expect(trialEndsAt).toBeDefined();
    await w.text('STOP');
    const p = w.state(id).profile;
    expect([p.trialEndsAt, p.payToken, p.paidAt]).toEqual([trialEndsAt, payToken, paidAt]);
  });

  it('trial ended, unpaid: a later text gets NO pay link', async () => {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('Hi Stash');
    w.move((s) => { s.profile.trialEndsAt = new Date(new Date(MON).getTime() - 5 * DAY).toISOString(); }, id);
    await w.text('STOP');
    w.sent.length = 0;
    await w.text('hello');
    await w.text('HELP'); // HELP gets only the one stopped line, never the pay link
    expect(w.sent.map((m) => m.text).join('\n')).not.toContain('/pay/');
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toContain('START');
  });

  it('paid: STOP keeps them paid (billing is not messages)', async () => {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('Hi Stash');
    w.move((s) => { s.profile.paidAt = MON; }, id);
    await w.text('STOP');
    expect(w.state(id).profile.paidAt).toBe(MON);
    expect(w.state(id).profile.stopped).toBe(true);
  });

  it('a second STOP is not answered again', async () => {
    const w = world();
    await w.signUp('sam');
    await w.text('Hi Stash');
    w.sent.length = 0;
    await w.text('STOP');
    await w.text('STOP');
    expect(w.sent).toHaveLength(1);
  });

  it('another number is untouched', async () => {
    const w = world();
    const a = await w.signUp('sam');
    const b = await w.signUp('sam', '+447700900456');
    await w.text('Hi Stash');
    await w.text('Hi Stash', '+447700900456');
    await w.text('STOP');
    expect(w.state(a).profile.stopped).toBe(true);
    expect(w.state(b).profile.stopped).toBeFalsy();
  });
});

// =====================================================================================================================
describe('3. nothing is sent to a stopped number by anything', () => {
  it('the sender refuses every kind of message (and does not write it to their thread); only the opt-out line goes', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    await w.text('STOP');
    const before = w.state(id).outbox.length;
    w.sent.length = 0;
    for (const k of ALL_KINDS) {
      const m = await w.deps.send(id, k, `an ${k}`);
      expect(m.delivery?.ok, k).toBe(false);
    }
    expect(w.sent).toHaveLength(0);
    expect(w.state(id).outbox).toHaveLength(before);
    await w.deps.send(id, 'optout', 'the one allowed line');
    expect(w.sent).toHaveLength(1);
  });

  async function runWeek(stop: boolean) {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('Hi Stash');
    w.settle(id);
    w.move((s) => {
      s.profile.dailyReminders = true;
      s.profile.trialEndsAt = new Date(new Date(MON).getTime() + 3 * DAY).toISOString();
      s.onboarding = { ...s.onboarding!, step: 'done' };
    }, id);
    if (stop) await w.text('STOP');
    w.sent.length = 0;
    // Mon 9 Nov to Mon 23 Nov: trial notice, pay link, follow-up, a Sunday review and the daily reminders all fall due.
    for (let d = 1; d <= 14; d++) await advanceTo(w.deps, new Date(new Date(MON).getTime() + d * DAY), { everyday: false });
    return w.sent.length;
  }

  it('control: without STOP the scheduler does send in that fortnight (so the next test is not vacuous)', async () => {
    expect(await runWeek(false)).toBeGreaterThan(0);
  });

  it('with STOP: not the trial notice, pay link, follow-up, review, reminder, alert or re-link, in two weeks of clock', async () => {
    expect(await runWeek(true)).toBe(0);
  });

  it('a re-link text and a held review that were owed are not sent after STOP (and not after START either)', async () => {
    const w = await bankWorld({ clock: 'virtual', start: MON });
    const { deps, userId } = w;
    const sent: string[] = [];
    const inner = deps.send;
    deps.send = async (u, k, t) => { sent.push(k); return inner(u, k, t); };
    const s = deps.store.require(userId);
    s.bank!.status = 'needs_relink';
    s.bank!.relinkOwed = true;
    s.flags.heldOverAlert = true;
    deps.store.put(s);
    await handleInbound(deps, { userId, text: 'STOP', channel: 'simulator' });
    expect(deps.store.require(userId).bank!.relinkOwed).toBe(false);
    expect(deps.store.require(userId).flags.heldOverAlert).toBe(false);
  });
});

// =====================================================================================================================
describe('4. START', () => {
  it('turns Stash back on with one line; trial dates, the pay token and billing are untouched (STOP and START are about messages)', async () => {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('Hi Stash');
    w.settle(id);
    w.move((s) => { s.profile.trialEndsAt = new Date(new Date(MON).getTime() + 2 * DAY).toISOString(); }, id);
    const before = (({ trialEndsAt, paidAt, payToken, payTokenAt }) => ({ trialEndsAt, paidAt, payToken, payTokenAt }))(w.state(id).profile);
    await w.text('STOP');
    for (let d = 1; d <= 3; d++) await advanceTo(w.deps, new Date(new Date(MON).getTime() + d * DAY), { everyday: false });
    w.sent.length = 0;
    await w.text('START');
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toMatch(/back on/i);
    const p = w.state(id).profile;
    expect(p.stopped).toBe(false);
    expect(p.paused).toBe(false);
    expect({ trialEndsAt: p.trialEndsAt, paidAt: p.paidAt, payToken: p.payToken, payTokenAt: p.payTokenAt }).toEqual(before);
  });

  it('nothing that came due while stopped is replayed: the Sunday review, reminders and alerts of the stopped days stay unsent', async () => {
    const run = async (stop: boolean) => {
      const w = world();
      const id = await w.signUp('bank');
      await w.text('Hi Stash');
      w.settle(id);
      w.move((s) => {
        s.profile.dailyReminders = true;
        s.profile.paidAt = MON;
        s.onboarding = { ...s.onboarding!, step: 'done' };
      }, id);
      w.sent.length = 0;
      if (stop) await w.text('STOP');
      // Task 8.1: WhatsApp free text needs the person's 24-hour window open. It is kept open for BOTH runs (the stopped one too), so the
      // stopped person's silence below comes from STOP alone, never from a closed window.
      const openWindow = () => w.move((s) => { s.flags.lastInboundAt = w.clock.now().toISOString(); }, id);
      // Mon 9 Nov to Mon 16 Nov 10:00: the whole of a week, with Sunday's review and the daily reminders due.
      for (let d = 1; d <= 7; d++) { openWindow(); await advanceTo(w.deps, new Date(new Date(MON).getTime() + d * DAY), { everyday: false }); }
      const during = w.sent.length;
      if (stop) await w.text('START');
      openWindow(); // START is a text, so it opened the window; the control person's is opened at the same moment
      w.sent.length = 0;
      // Mon 16 Nov, just after START: only today's own messages, none of the week's.
      await advanceTo(w.deps, at('2026-11-16', '23:30'), { everyday: false });
      return { during, after: w.sent.map((m) => m.text) };
    };
    const control = await run(false);
    expect(control.during).toBeGreaterThan(0); // without STOP the week did send things
    const stopped = await run(true);
    expect(stopped.during).toBe(1); // only the opt-out line
    // After START the same day's own messages go as for anyone (Monday's end-of-day line), and nothing else: no review, no reminder backlog.
    // Task 8.5: the control person's Monday 08:30 reminder (nothing important in it) was their one message that day, so no 20:30 line
    // follows for them; the stopped person had no Monday reminder, so theirs goes. That one line is all: nothing from the stopped week.
    expect(control.after).toEqual([]);
    expect(stopped.after).toHaveLength(1);
    expect(stopped.after[0]).toMatch(/^Today: /);
  });

  it('works in lower case, "unstop" and "resume", and is nothing special from someone who has not stopped', async () => {
    for (const word of ['start', 'Start.', 'UNSTOP', 'resume']) {
      const w = world();
      const id = await w.signUp('sam');
      await w.text('Hi Stash');
      await w.text('STOP');
      w.sent.length = 0;
      await w.text(word);
      expect(w.state(id).profile.stopped, word).toBe(false);
      expect(w.sent, word).toHaveLength(1);
    }
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    w.settle(id);
    w.sent.length = 0;
    await w.text('start');
    expect(w.state(id).profile.stopped).toBeFalsy();
    expect(w.sent.every((m) => !/back on/i.test(m.text))).toBe(true);
  });

  it('a pending number that stopped can start again, and the dropped sign-up messages are not sent', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('STOP');
    await w.text('START');
    expect(w.sent.map((m) => m.text).filter((t) => !/opted out|back on/i.test(t))).toEqual([]);
    expect(w.state(id).profile.stopped).toBe(false);
  });
});

// =====================================================================================================================
describe('5. "delete my data"', () => {
  const ASKS = ['delete my data', 'Delete my data.', 'delete my account', 'delete everything', 'erase my data', 'please delete my data'];

  for (const t of ASKS) {
    it(`"${t}" asks once and deletes nothing yet`, async () => {
      const w = world();
      const id = await w.signUp('sam');
      await w.text('Hi Stash');
      w.sent.length = 0;
      await w.text(t);
      expect(w.sent).toHaveLength(1);
      expect(w.sent[0].text).toBe("This deletes everything Stash knows about you and can't be undone. Reply DELETE within 10 minutes to confirm.");
      expect(w.store.get(id)).toBeDefined();
    });
  }

  it('DELETE removes them, sends one last line, and nothing is ever sent to the number again', async () => {
    const w = world({ library: true });
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    const forgotten: string[] = [];
    const forget = w.library!.forgetUser.bind(w.library!);
    w.library!.forgetUser = (u: string) => { forgotten.push(u); return forget(u); };
    await w.text('delete my data');
    w.sent.length = 0;
    await w.text('DELETE');
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toMatch(/deleted/i);
    expect(w.store.get(id)).toBeUndefined();
    expect(w.store.list()).toHaveLength(0);
    expect(forgotten).toEqual([id]); // through removeUser: their answers in the shared library are taken back
    for (const t of ['hi', 'START', 'STOP', 'DELETE', 'help']) await w.text(t);
    expect(w.sent).toHaveLength(1);
  });

  it('anything other than DELETE cancels the request; a bare DELETE with no request asks, it never deletes', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    w.settle(id);
    await w.text('delete my data');
    w.sent.length = 0;
    await w.text('what can I spend today');
    await w.text('DELETE'); // the request was cancelled by the question: this is just a word now
    expect(w.store.get(id)).toBeDefined();
    expect(w.state(id).flags.deleteAskedAt).toBeUndefined();
    await w.text('delete my data');
    await w.text('no');
    expect(w.sent.at(-1)?.text).toMatch(/nothing was deleted/i);
    await w.text('DELETE');
    expect(w.store.get(id)).toBeDefined();
  });

  it('DELETE only counts within the window (10 minutes); later it does not delete', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    await w.text('delete my data');
    w.clock.advanceMinutes(11);
    await w.text('DELETE');
    expect(w.store.get(id)).toBeDefined();
    const { DELETE_CONFIRM_WINDOW_MS } = await import('../src/brain/stop');
    expect(DELETE_CONFIRM_WINDOW_MS).toBe(10 * 60_000);
  });

  it('hardening C7 (UX-15): a DELETE after the window, or after another text, is told the request timed out; nothing is deleted', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    w.settle(id);
    await w.text('delete my data');
    w.clock.advanceMinutes(11);
    w.sent.length = 0;
    await w.text('DELETE');
    expect(w.sent.map((m) => m.text)).toEqual(['That request timed out. Say "delete my data" to start again.']);
    expect(w.store.get(id)).toBeDefined();
    await w.text('delete my data');
    await w.text('what can I spend today');
    w.sent.length = 0;
    await w.text('DELETE');
    expect(w.sent.map((m) => m.text)).toEqual(['That request timed out. Say "delete my data" to start again.']);
    expect(w.store.get(id)).toBeDefined();
    // said once: a further bare DELETE is just a word, and a plain no ends the request without the timed-out line later
    w.sent.length = 0;
    await w.text('DELETE');
    expect(w.sent.map((m) => m.text)).not.toContain('That request timed out. Say "delete my data" to start again.');
    await w.text('delete my data');
    await w.text('no');
    w.sent.length = 0;
    await w.text('DELETE');
    expect(w.sent.map((m) => m.text)).not.toContain('That request timed out. Say "delete my data" to start again.');
    expect(w.store.get(id)).toBeDefined();
  });

  it('from a pending number (never texted, messages held): asks, then deletes, and the held messages never go', async () => {
    const w = world();
    const id = await w.signUp('bank');
    await w.text('delete my data');
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toContain('Reply DELETE');
    await w.text('DELETE');
    expect(w.store.get(id)).toBeUndefined();
    expect(w.sent).toHaveLength(2);
    expect(w.sent.some((m) => m.text.includes('/link/'))).toBe(false);
  });

  it('from a stopped number: still works, and the reply goes (it is their own request)', async () => {
    const w = world();
    const id = await w.signUp('sam');
    await w.text('Hi Stash');
    await w.text('STOP');
    w.sent.length = 0;
    await w.text('delete my data');
    await w.text('DELETE');
    expect(w.sent).toHaveLength(2);
    expect(w.store.get(id)).toBeUndefined();
  });

  it('the delete never points to BILLING (gone once deleted; task 8.3): someone who paid before subscriptions (a founder, nothing to cancel) hears nothing of billing; nor does an unpaid one', async () => {
    const paid = world();
    const a = await paid.signUp('sam');
    await paid.text('Hi Stash');
    paid.move((s) => { s.profile.paidAt = MON; }, a);
    paid.sent.length = 0;
    await paid.text('delete my data');
    await paid.text('DELETE');
    expect(paid.sent).toHaveLength(2);
    expect(paid.sent.map((m) => m.text).join(' ')).not.toMatch(/billing/i);
    expect(paid.store.get(a)).toBeUndefined();
    const free = world();
    await free.signUp('sam');
    await free.text('Hi Stash');
    free.sent.length = 0;
    await free.text('delete my data');
    await free.text('DELETE');
    expect(free.sent.map((m) => m.text).join(' ')).not.toMatch(/billing/i);
  });

  it('with a linked bank: the provider is told to revoke (with the clear credential), then everything is gone', async () => {
    const w = await bankWorld({ clock: 'virtual', start: MON, paid: false });
    const calls: string[] = [];
    const wrapped = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(String(input));
      if (u.host === 'auth.truelayer-sandbox.com' && u.pathname === '/api/delete') { calls.push(`${init?.method} ${u.pathname} ${(init?.headers as Record<string, string>).authorization}`); return new Response('{}', { status: 200 }); }
      return w.bank.fetch(input, init);
    }) as typeof fetch;
    w.deps.bank = { providers: createProviders(w.env, wrapped, () => w.clock.now()), vault: w.deps.bank!.vault };
    expect(w.store.require(w.userId).bank?.credential).toBeDefined();
    const sealed = w.store.require(w.userId).bank!.credential!;
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
    expect(calls).toEqual(['DELETE /api/delete Bearer at-2']);
    expect(w.bank.tokenBodies.at(-1)).toContain(TL_REFRESH); // the credential was opened from the vault for this call
    expect(out).toHaveLength(1);
    expect(out[0].text).not.toMatch(/banking app/i);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.logs.join('\n')).not.toContain(sealed);
    expect(w.logs.join('\n')).not.toContain(TL_REFRESH);
  });

  it('the bank cannot be reached: everything of theirs is still deleted, they are told to remove Stash in their banking app, no token is logged', async () => {
    const w = await bankWorld({ clock: 'virtual', start: MON, paid: false });
    w.bank.mode = 'down';
    await handleInbound(w.deps, { userId: w.userId, text: 'delete my data', channel: 'simulator' });
    const out = await handleInbound(w.deps, { userId: w.userId, text: 'DELETE', channel: 'simulator' });
    expect(out[0].text).toMatch(/banking app/i);
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(w.logs.join('\n')).not.toContain(TL_REFRESH);
    expect(w.logs.join('\n')).not.toContain('v1.');
    expect(createVault({ BANK_TOKEN_KEY: TEST_KEY }).keyed).toBe(true);
  });

  it('nothing of the user is left in the saved store file (id, phone, email, name, tokens, credential, memories, goals, rules, undo, cash logs)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'stash-delete-'));
    try {
      const file = join(dir, 'state.json');
      const store = createStore({ file });
      const clock = createClock(MON);
      const library = createCategoryLibrary();
      const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), library, baseUrl: 'https://stash.test' };
      const { userId } = await onboardUser(deps, { name: 'Zebediah', phone: '+447700911222', personaId: 'bank', consent: true, email: 'zeb.unique@example.com' });
      const s = store.require(userId);
      s.bank = { provider: 'truelayer', credential: 'v1.sealed-credential-zzz', accounts: [], ownNames: ['ZEBEDIAH QUINCE'], status: 'ok', relinkToken: 'relink-token-zzz', relinkTokenAt: MON };
      s.memories = [{ id: 'm', kind: 'fact', key: 'fact:student', label: 'Student zzz', at: MON, status: 'active' }];
      s.goals = [{ id: 'g', name: 'Holiday zzz', target: 100000, saved: 0, weeklyContribution: 1000, status: 'active', createdAt: MON }];
      s.rules = [{ key: 'ZZZ SHOP', meaning: 'category', category: 'Food' }];
      s.undo = [{ at: MON, change: { kind: 'goal_new', goalId: 'g', goalName: 'Holiday zzz' } }];
      s.txns.push({ id: 'cash-zzz', date: '2026-11-09', amount: -800, description: 'haircut zzz', type: 'cash_manual' });
      store.put(s);
      learnFromUser(library, { userId, country: 'GB', key: 'ZQX HOLDINGS', category: 'Transport', now: new Date(MON), bankTypes: ['card'] });
      const other = await onboardUser(deps, { name: 'Other', phone: '+447700900456', personaId: 'bank', consent: true, email: 'other@example.com' });
      const traces = [userId, '+447700911222', '447700911222', 'zeb.unique@example.com', 'Zebediah', 'ZEBEDIAH', 'sealed-credential-zzz', 'relink-token-zzz',
        s.onboarding!.linkToken, s.profile.payToken!, 'Student zzz', 'Holiday zzz', 'ZZZ SHOP', 'haircut zzz', 'cash-zzz'];
      const saved = readFileSync(file, 'utf8');
      for (const t of traces) expect(saved, `before: ${t}`).toContain(t);
      await handleInbound(deps, { userId, text: 'delete my data', channel: 'simulator' });
      await handleInbound(deps, { userId, text: 'DELETE', channel: 'simulator' });
      const text = readFileSync(file, 'utf8');
      for (const t of traces) expect(text, t).not.toContain(t);
      expect(text).toContain(other.userId);
      expect(library.contributors('ZQX HOLDINGS', 'GB')).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// =====================================================================================================================
describe('6. provider revoke (mocked; UNVERIFIED against the live APIs)', () => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const TL = { clientId: 'cid', clientSecret: 'sec', redirectUri: 'http://x/cb', live: false };

  it('TrueLayer: refresh the token, then DELETE the credential with the access token', async () => {
    const calls: string[] = [];
    const f = (async (u: string, init: RequestInit) => {
      calls.push(`${init.method} ${new URL(u).host}${new URL(u).pathname} ${String((init.headers as Record<string, string>)?.authorization ?? '')}`);
      return u.endsWith('/connect/token') ? json({ access_token: 'acc-1' }) : json({});
    }) as unknown as typeof fetch;
    await createTrueLayer(TL, f).revoke!('refresh-1');
    expect(calls).toEqual(['POST auth.truelayer-sandbox.com/connect/token ', 'DELETE auth.truelayer-sandbox.com/api/delete Bearer acc-1']);
  });

  it('TrueLayer: a credential that is already dead counts as revoked; a bank error rejects (no token in the message)', async () => {
    const dead = (async () => json({ error: 'invalid_grant' }, 400)) as unknown as typeof fetch;
    await expect(createTrueLayer(TL, dead).revoke!('refresh-1')).resolves.toBeUndefined();
    const down = (async (u: string) => (u.endsWith('/connect/token') ? json({ access_token: 'acc-1' }) : json({ error: 'x' }, 500))) as unknown as typeof fetch;
    const err = await createTrueLayer(TL, down).revoke!('refresh-1').catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(String((err as Error).message)).not.toContain('refresh-1');
    expect(String((err as Error).message)).not.toContain('acc-1');
  });

  it('Mono: unlinks the account; an account Mono no longer knows (404) counts as unlinked; other errors reject', async () => {
    const calls: string[] = [];
    const ok = (async (u: string, init: RequestInit) => { calls.push(`${init.method} ${new URL(u).pathname}`); return json({ status: 'successful' }); }) as unknown as typeof fetch;
    await createMono({ secretKey: 'sk', live: false }, ok).revoke!('acct1');
    expect(calls).toEqual(['POST /v2/accounts/acct1/unlink']);
    const gone = (async () => json({ message: 'not found' }, 404)) as unknown as typeof fetch;
    await expect(createMono({ secretKey: 'sk', live: false }, gone).revoke!('acct1')).resolves.toBeUndefined();
    const down = (async () => json({ message: 'x' }, 500)) as unknown as typeof fetch;
    await expect(createMono({ secretKey: 'sk', live: false }, down).revoke!('acct1')).rejects.toThrow();
  });
});

// =====================================================================================================================
describe('7. a deleted person is never brought back or messaged by something that was already under way (rework 1)', () => {
  /** A bank world whose providers record the revoke call (TrueLayer DELETE /api/delete) and a send wrapper that records every kind sent. */
  async function revoking() {
    const w = await bankWorld({ clock: 'virtual', start: MON, paid: false });
    const revokes: string[] = [];
    const wrapped = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(String(input));
      if (u.host === 'auth.truelayer-sandbox.com' && u.pathname === '/api/delete') { revokes.push(`${init?.method} ${(init?.headers as Record<string, string>).authorization}`); return new Response('{}', { status: 200 }); }
      return w.bank.fetch(input, init);
    }) as typeof fetch;
    w.deps.bank = { providers: createProviders(w.env, wrapped, () => w.clock.now()), vault: w.deps.bank!.vault };
    const kinds: string[] = [];
    const inner = w.deps.send;
    w.deps.send = async (u, k, t) => { kinds.push(k); return inner(u, k, t); };
    const erase = async (userId: string) => {
      await handleInbound(w.deps, { userId, text: 'delete my data', channel: 'simulator' });
      await handleInbound(w.deps, { userId, text: 'DELETE', channel: 'simulator' });
    };
    return { w, revokes, kinds, erase };
  }

  it('completeLink with a record read before DELETE: the person stays deleted, nothing is sent, the new consent is revoked', async () => {
    const { w, revokes, kinds, erase } = await revoking();
    const { userId } = await onboardUser(w.deps, { name: 'Alexandrina', phone: '+447700900456', personaId: 'bank', consent: true, email: 'alexandrina@example.com' });
    const stale = w.store.require(userId); // what the link route read before it asked the bank
    await erase(userId);
    expect(w.store.get(userId)).toBeUndefined();
    kinds.length = 0;
    const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    await completeLink(w.deps, stale, linked);
    expect(w.store.get(userId)).toBeUndefined();
    expect(w.store.list().some((u) => u.profile.email === 'alexandrina@example.com')).toBe(false);
    expect(kinds).toEqual([]);
    expect(revokes).toEqual(['DELETE Bearer at-2']);
  });

  it('deleted while the bank was being read (during the first message): nothing is saved back and the consent is revoked', async () => {
    const { w, revokes, kinds, erase } = await revoking();
    const { userId } = await onboardUser(w.deps, { name: 'Alexandrina', phone: '+447700900456', personaId: 'bank', consent: true, email: 'alexandrina@example.com' });
    const state = w.store.require(userId);
    const inner = w.deps.send;
    w.deps.send = async (u, k, t) => {
      const m = await inner(u, k, t);
      if (k === 'bank_linked') await erase(userId); // they delete while Stash is still reading their bank
      return m;
    };
    const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    kinds.length = 0;
    await completeLink(w.deps, state, linked);
    expect(w.store.get(userId)).toBeUndefined();
    expect(kinds).not.toContain('digest');
    // Twice: the delete revoked the bank it had already saved, and the link finishing afterwards revoked what it was about to attach.
    expect(revokes).toEqual(['DELETE Bearer at-2', 'DELETE Bearer at-2']);
  });

  it('completeRelink with a record read before DELETE: same', async () => {
    const { w, revokes, kinds, erase } = await revoking();
    const s = w.store.require(w.userId);
    s.bank!.status = 'needs_relink';
    w.store.put(s);
    const stale = w.store.require(w.userId);
    await erase(w.userId);
    kinds.length = 0;
    const linked = await w.deps.bank!.providers.truelayer.finish({ token: 't', callbackUrl: '', query: { code: 'c' } });
    const out = await completeRelink(w.deps, stale, linked);
    expect(out).toEqual({ added: 0, merged: 0 });
    expect(w.store.get(w.userId)).toBeUndefined();
    expect(kinds).toEqual([]);
    expect(revokes).toEqual(['DELETE Bearer at-2', 'DELETE Bearer at-2']); // the delete's own, then the new consent
  });

  /** An iMessage person who has gone quiet: the sender's pacer queues what is sent to them; `paced` are the queued sends, released by hand. */
  function iMessageWorld() {
    const store = createStore();
    const clock = createClock(MON);
    const IM = '+447700900777';
    const state = newUserState({
      userId: 'u_im', name: 'Imo', phone: IM, personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: MON, joinedAt: MON,
      email: 'imo@example.com',
    }, []);
    state.flags.channel = 'imessage';
    state.flags.sendToIMessage = true;
    state.flags.lastIMessageAt = '2026-11-07T09:00:00.000Z'; // more than 24 hours ago
    store.put(state);
    const calls: string[] = [];
    const fetchImpl = (async (_u: string, init: RequestInit) => {
      calls.push(JSON.parse(String(init.body)).text);
      return new Response(JSON.stringify({ message_id: `LM${calls.length}`, success: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const paced: (() => Promise<unknown>)[] = [];
    const pacer = { run: <T>(job: () => Promise<T>) => { paced.push(job); return new Promise<T>(() => {}); } };
    const env = { LOOPMESSAGE_API_KEY: 'loop-key', LOOPMESSAGE_HANDLE: '+44 7700 900500', ALLOWED_IMESSAGE_NUMBERS: IM };
    const send = createSender({ store, clock, env, fetchImpl, pacer });
    const deps: Deps = { store, clock, llm: null, send, baseUrl: 'https://stash.test' };
    return { store, deps, send, calls, paced, id: 'u_im' };
  }

  it('an iMessage queued before STOP is dropped when the pacer reaches it: no review, no pay link after the opt-out', async () => {
    const t = iMessageWorld();
    const a = await t.send(t.id, 'weekly_review', 'Your week: £120 left');
    const b = await t.send(t.id, 'trial', 'Pay here: https://stash.test/pay/x');
    expect([a.delivery?.status, b.delivery?.status]).toEqual(['queued', 'queued']);
    await t.paced[0](); // the first goes
    expect(t.calls).toEqual(['Your week: £120 left']);
    await handleInbound(t.deps, { userId: t.id, text: 'STOP', channel: 'imessage' });
    await t.paced[1](); // the pay link's turn comes after STOP
    expect(t.calls).toHaveLength(2);
    expect(t.calls[1]).toMatch(/opted out/i);
    expect(t.calls.join('\n')).not.toContain('/pay/');
    expect(t.store.require(t.id).outbox.find((m) => m.kind === 'trial')?.delivery?.status).toBe('stopped');
  });

  it('the very first queued message is dropped too when STOP came before the pacer started', async () => {
    const t = iMessageWorld();
    await t.send(t.id, 'weekly_review', 'Your week: £120 left');
    await handleInbound(t.deps, { userId: t.id, text: 'STOP', channel: 'imessage' });
    await t.paced[0]();
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]).toMatch(/opted out/i);
  });

  it('a queued message for someone who has since been deleted is dropped (and does not throw)', async () => {
    const t = iMessageWorld();
    await t.send(t.id, 'weekly_review', 'Your week: £120 left');
    await handleInbound(t.deps, { userId: t.id, text: 'delete my data', channel: 'imessage' });
    await handleInbound(t.deps, { userId: t.id, text: 'DELETE', channel: 'imessage' });
    expect(t.store.get(t.id)).toBeUndefined();
    const sentBefore = t.calls.length;
    await expect(t.paced[0]()).resolves.toMatchObject({ ok: false, status: 'stopped' });
    expect(t.calls).toHaveLength(sentBefore);
    expect(t.store.get(t.id)).toBeUndefined();
  });

  it('a held sign-up message being flushed is dropped if they stop between two sends', async () => {
    const w = world();
    const id = await w.signUp('sam');
    let n = 0;
    const inner = w.send;
    // The second held message is about to go when STOP lands (simulated by stopping after the first goes out).
    const sender = createSender({
      store: w.store, clock: w.clock, env: ENV,
      fetchImpl: (async (_u: string, init: RequestInit) => {
        w.sent.push({ to: '', text: String(new URLSearchParams(String(init.body)).get('Body')) });
        if (++n === 1) { const s = w.store.require(id); s.profile.stopped = true; w.store.put(s); }
        return new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 });
      }) as unknown as typeof fetch,
    });
    void inner;
    const s = w.store.require(id);
    s.flags.lastInboundAt = MON; // they have texted
    w.store.put(s);
    await sender.flushHeld(id);
    expect(w.sent).toHaveLength(1); // the question never went
  });
});
