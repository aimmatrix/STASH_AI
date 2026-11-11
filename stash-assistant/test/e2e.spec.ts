// The scripted week for every persona (the same one `npm run e2e` runs): welcome, answers, a normal
// day, a bad day, end of day, daily on, a morning, a goal, a question, a light week, Sunday's review.
// The checks are the product rules: anti-spam, "ask, don't assume", copy limits. Welcome texts and
// whole transcripts are kept as golden files in test/golden/ so wording changes show up in review.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { FakeLlm } from '../src/brain/llm';
import { createClock, isQuietHours, londonAt, toIsoDay } from '../src/clock';
import { runScenario } from '../src/scheduler/scenarios';
import { advance, setTime } from '../src/scheduler/scheduler';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createStore } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { SCENARIOS } from '../src/types';
import type { Deps, ThreadItem } from '../src/types';
import { checkMessage } from '../src/copy/format';
import { PERSONA_LIST } from '../src/fixtures/personas';
import { ADMIN_ENV, asAdmin } from './support/admin';
import { checkWeek, renderTranscript, runWeek, type WeekRun } from '../scripts/demo';
import type { OutboundMessage } from '../src/types';

const ONE_A_DAY = ['eod_rebalance', 'weekly_review', 'bill_heads_up', 'income_landed'];
const UNPROMPTED = ['daily_reminder', 'over_alert', ...ONE_A_DAY];

// The plain scripted week (no model, no log) for a persona, run once and shared by every test that only READS it.
// 'is deterministic' and the guard test still run their own fresh weeks, and the demo script is run by `npm run e2e`.
const plainWeeks = new Map<string, Promise<WeekRun>>();
const plainWeek = (id: string): Promise<WeekRun> => {
  if (!plainWeeks.has(id)) plainWeeks.set(id, runWeek(id));
  return plainWeeks.get(id)!;
};

const dayOf = (m: OutboundMessage) => toIsoDay(new Date(m.at));
const time = (m: OutboundMessage) => m.at.slice(11, 16); // GMT in November = London

describe.each(PERSONA_LIST.map((p) => [p.id, p] as const))('scripted week: %s', (id, persona) => {
  let run: WeekRun;
  beforeAll(async () => {
    run = await plainWeek(id);
  });

  it('runs end to end and the demo checks pass', () => {
    expect(run.messages.length).toBeGreaterThan(15);
    expect(checkWeek(run)).toEqual([]);
  });

  it('every message passes the copy rules (limits, banned words, one question mark)', () => {
    for (const m of run.messages) {
      expect(checkMessage(m.text, m.kind), `${m.kind}: ${m.text}`).toEqual([]);
      expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
    }
  });

  it('anti-spam: nothing unprompted in quiet hours', () => {
    for (const m of run.messages) {
      if (UNPROMPTED.includes(m.kind) || m.text.includes('Quick one:')) {
        expect(isQuietHours(new Date(m.at)), `${m.at} ${m.kind}`).toBe(false);
      }
    }
  });

  it('anti-spam: at most one proactive message a day besides the over alert and the opted-in reminder', () => {
    const perDay = new Map<string, OutboundMessage[]>();
    for (const m of run.messages) perDay.set(dayOf(m), [...(perDay.get(dayOf(m)) ?? []), m]);
    for (const [day, list] of perDay) {
      expect(list.filter((m) => ONE_A_DAY.includes(m.kind)).length, `${day} proactive messages`).toBeLessThanOrEqual(1);
      expect(list.filter((m) => m.text.includes('Quick one:')).length, `${day} queued questions`).toBeLessThanOrEqual(1);
    }
  });

  it('anti-spam: no daily reminder before they ask for one, then one at 08:30 each morning (Sunday only with something important)', () => {
    const reminders = run.messages.filter((m) => m.kind === 'daily_reminder');
    // Task 8.5: Sunday's review keeps the day, so a reminder goes beside it only when it carries something important, said first (for
    // Sam and Priya a bill today or tomorrow; Alex and Jay have nothing important that Sunday, so theirs does not go).
    expect(reminders.map(dayOf).filter((d) => d !== '2026-11-15')).toEqual(['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']);
    const sunday = reminders.filter((m) => dayOf(m) === '2026-11-15');
    expect(sunday).toHaveLength(id === 'sam' || id === 'priya' ? 1 : 0);
    for (const m of sunday) expect(m.text.split('\n')[0]).toMatch(/ goes out (today|tomorrow)\.$/);
    expect(reminders.every((m) => time(m) === '08:30')).toBe(true);
    const dailyOn = run.thread.find((t) => t.from === 'user' && t.text === 'daily on')!;
    expect(reminders[0].at > dailyOn.at).toBe(true);
  });

  it('the weekly review arrives on Sunday at 18:00, once', () => {
    const reviews = run.messages.filter((m) => m.kind === 'weekly_review');
    expect(reviews).toHaveLength(1);
    expect(reviews[0].at).toBe(londonAt('2026-11-15', '18:00').toISOString());
    expect(reviews[0].text.length).toBeLessThanOrEqual(700);
    expect(run.messages.filter((m) => m.kind === 'eod_rebalance' && dayOf(m) === '2026-11-15')).toEqual([]);
  });

  it('ask, don\'t assume: every question this persona must raise was put to them as a question', () => {
    const state = run.store.require(run.userId);
    for (const kind of persona.expected.questionKinds) {
      const asked = state.questions.filter((q) => q.kind === kind && q.status !== 'queued');
      expect(asked.length, `${kind} was never asked`).toBeGreaterThan(0);
      const shown = asked.some((q) => run.messages.some((m) => m.text.includes(q.options[0].label) && m.text.includes('1 ')));
      expect(shown, `${kind} never appeared in a message`).toBe(true);
    }
  });

  it('answers are acknowledged with what changed to their week', () => {
    const acks = run.messages.filter((m) => m.kind === 'answer_ack');
    expect(acks.length).toBeGreaterThanOrEqual(2);
    expect(acks.every((m) => /Your week (is now|stays) \*£[\d,]+\*/.test(m.text))).toBe(true);
  });

  it('the guard turns a made-up number into the engine\'s own answer, and says so in the log', async () => {
    const lines: string[] = [];
    const inventor = new FakeLlm({ reply: 'Yes, go for it: you will still have £12,345 left this week.' });
    const withModel = await runWeek(id, { askLlm: inventor, log: (l) => lines.push(l) });
    expect(inventor.replyCalls).toHaveLength(1);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('£12,345');
    expect(withModel.messages.map((m) => m.text)).toEqual(run.messages.map((m) => m.text)); // same chat as with no model
    expect(withModel.messages.some((m) => m.text.includes('12,345'))).toBe(false);
  });

  it('is deterministic: a second run gives the same transcript', async () => {
    const again = await runWeek(id);
    expect(renderTranscript(again, persona.name)).toBe(renderTranscript(run, persona.name));
  });

  it('welcome text (golden file)', async () => {
    await expect(run.welcomeText).toMatchFileSnapshot(`./golden/welcome-${id}.md`);
  });

  it('whole week transcript (golden file)', async () => {
    await expect(renderTranscript(run, `${persona.name} (${persona.blurb}): scripted week from Mon 9 Nov 2026, 09:00`))
      .toMatchFileSnapshot(`./golden/week-${id}.md`);
  });
});

describe('the four weeks side by side', () => {
  it('each persona gets a different welcome with their own numbers', async () => {
    const runs = await Promise.all(PERSONA_LIST.map((p) => plainWeek(p.id)));
    const welcomes = runs.map((r) => r.welcomeText);
    expect(new Set(welcomes).size).toBe(4);
    expect(welcomes[0]).toContain('£230 to spend this week'); // Sam, PLAN.md section 6
    for (const w of welcomes) expect(w.length).toBeLessThanOrEqual(1000);
  });
});

describe('through the HTTP API (the handlers server/index.ts wires up)', () => {
  const webDir = mkdtempSync(join(tmpdir(), 'stash-e2e-web-'));
  writeFileSync(join(webDir, 'onboard.html'), '<h1>onboard</h1>');
  afterAll(() => rmSync(webDir, { recursive: true, force: true }));

  async function boot() {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00.000Z');
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const handlers: AppHandlers = {
      onboard: (i) => onboardUser(deps, i),
      inbound: async (i) => { await handleInbound(deps, i); },
      view: () => { throw new Error('not used here'); },
      scenario: (userId, id) => runScenario(deps, userId, id),
      setClock: async (iso) => { await setTime(deps, iso); },
      advanceClock: async (minutes) => { await advance(deps, minutes); },
      reset: async (userId) => { if (userId) store.remove(userId); else store.clear(); },
      setWhatsApp: () => {},
      setIMessage: () => {},
    };
    const app = asAdmin(await buildServer({ store, clock, handlers, env: ADMIN_ENV, webDir }));
    const onboard = async (personaId = 'sam') => {
      const res = await app.inject({
        method: 'POST', url: '/api/onboard',
        payload: { name: 'Sam', phone: '+447700900123', personaId, consent: true },
      });
      expect(res.statusCode).toBe(200);
      return res.json().userId as string;
    };
    return { app, store, clock, onboard };
  }

  it('every scenario button answers 200, or 400 with one plain sentence', async () => {
    let worked = 0;
    for (const { id } of SCENARIOS) {
      const { app, onboard } = await boot();
      const userId = await onboard('jay');
      const res = await app.inject({ method: 'POST', url: '/api/scenario', payload: { userId, scenario: id } });
      if (res.statusCode === 200) {
        worked++;
        expect(res.json()).toMatchObject({ ok: true });
      } else {
        expect(res.statusCode, id).toBe(400);
        expect(res.json().error, id).toMatch(/^[A-Z].*[.]$/);
      }
      await app.close();
    }
    expect(worked).toBeGreaterThanOrEqual(22);
  });

  it('moving the clock by minutes or to a time fires what is due and saves the time', async () => {
    const { app, store, onboard } = await boot();
    const userId = await onboard();
    await app.inject({ method: 'POST', url: '/api/sim/inbound', payload: { userId, text: 'daily on' } });

    const adv = await app.inject({ method: 'POST', url: '/api/clock', payload: { advanceMinutes: 24 * 60 } });
    expect(adv.statusCode).toBe(200);
    expect(adv.json().now).toBe('2026-11-10T09:00:00.000Z');
    expect(store.getMeta().clockIso).toBe('2026-11-10T09:00:00.000Z');

    const set = await app.inject({ method: 'POST', url: '/api/clock', payload: { set: '2026-11-15T19:00:00.000Z' } });
    expect(set.statusCode).toBe(200);
    expect(store.getMeta().clockIso).toBe('2026-11-15T19:00:00.000Z');

    const thread = (await app.inject({ method: 'GET', url: `/api/users/${userId}/thread` })).json().items as ThreadItem[];
    const kinds = thread.filter((t) => t.from === 'stash').map((t) => t.kind);
    expect(kinds).toContain('daily_reminder');
    expect(kinds).toContain('eod_rebalance');
    expect(kinds.filter((k) => k === 'weekly_review')).toHaveLength(1);
    expect(thread.find((t) => t.kind === 'weekly_review')!.at).toBe('2026-11-15T18:00:00.000Z');

    // Going back sets the clock and fires nothing.
    const count = thread.length;
    await app.inject({ method: 'POST', url: '/api/clock', payload: { set: '2026-11-11T09:00:00.000Z' } });
    const after = (await app.inject({ method: 'GET', url: `/api/users/${userId}/thread` })).json().items as ThreadItem[];
    expect(after).toHaveLength(count);
    await app.close();
  });

  it('a scenario that does not apply says why, in plain words', async () => {
    const { app, onboard } = await boot();
    const userId = await onboard('sam');
    const res = await app.inject({ method: 'POST', url: '/api/scenario', payload: { userId, scenario: 'pay_lower' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ error: "Sam's pay doesn't vary. Try Priya or Jay." });
    await app.close();
  });
});
