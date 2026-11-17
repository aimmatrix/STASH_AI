// Hardening D7 (OPS-9, OPS-13): counters for turns, turn time, model calls and no-answers, send failures, rate-limit drops and tick time,
// shown on the protected health view (HEALTH_SECRET) and in one summary line a day; each model call in a turn is logged with the masked id.
import { beforeEach, describe, expect, it } from 'vitest';
import { createClock } from '../src/clock';
import { createStore, newUserState } from '../src/store/store';
import { createRecordingSender } from '../src/transport/outbox';
import { FakeLlm } from '../src/brain/llm';
import { maskUserId } from '../src/log';
import { countedLlm, loggedLlm } from '../src/brain/llmUsage';
import { handleInbound } from '../src/brain/router';
import { onboardUser } from '../src/brain/onboard';
import { buildServer, type AppHandlers } from '../src/server/routes';
import { createWaitlist } from '../src/server/waitlist';
import { createTicker } from '../src/scheduler/ticker';
import { OPS_COUNTERS, createDailySummary, opsCounts, resetOpsCounts, summaryLine } from '../src/opsCounters';
import { INBOUND_PER_SENDER } from '../src/server/rateLimit';
import type { Deps } from '../src/types';

const HEALTH_SECRET = 'health-secret-0123456789';
beforeEach(() => { resetOpsCounts(); });

function person(store: ReturnType<typeof createStore>, id = 'u_d7') {
  const s = newUserState({
    userId: id, name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '',
  }, []);
  s.onboarding = undefined;
  for (const q of s.questions) q.status = 'answered';
  store.put(s);
  return id;
}

describe('D7 (OPS-9): what is counted', () => {
  it('a turn is counted with its time; a model call is counted, and one that gives nothing is a no-answer', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    const lines: string[] = [];
    const deps: Deps = { store, clock, llm: countedLlm(new FakeLlm({ reply: null, classify: null })), send: createRecordingSender(store, clock), log: (l) => lines.push(l) };
    const { userId } = await onboardUser(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
    store.put(((s) => { s.onboarding = undefined; for (const q of s.questions) q.status = 'answered'; return s; })(store.require(userId)));
    resetOpsCounts();
    lines.length = 0;
    await handleInbound(deps, { userId, text: 'is it normal to want a takeaway tonight?', channel: 'simulator' }); // (hardening round 4: an afford answer no longer calls a model, so an open question reaches it)
    const c = opsCounts();
    expect(c.turns).toBe(1);
    expect(c.turnsFailed).toBe(0);
    expect(c.turnMsMax).toBe(c.turnMsTotal);
    expect(c.modelCalls).toBeGreaterThanOrEqual(1);
    expect(c.modelNulls).toBe(c.modelCalls);
    // One line per model call in the turn, with the masked user id and nothing the person wrote.
    const calls = lines.filter((l) => l.startsWith('model call:'));
    expect(calls.length).toBe(c.modelCalls);
    for (const l of calls) expect(l).toMatch(new RegExp(`^model call: (classify|reply|categorise|structured|vision) \\d+ ms, no answer, for ${maskUserId(userId)}$`)); // hardening round 2: ids are masked
    expect(calls.join(' ')).not.toContain('jacket');
  });

  it('a throw from the model counts as a no-answer and is passed on', async () => {
    const llm = countedLlm({ classify: async () => { throw new Error('down'); }, reply: async () => 'ok' });
    await expect(llm.classify('x', {} as never)).rejects.toThrow('down');
    expect(await llm.reply('x', {} as never)).toBe('ok');
    expect(opsCounts()).toMatchObject({ modelCalls: 2, modelNulls: 1 });
  });

  it('the per-call log line masks an old phone-number id and names only the kind', async () => {
    const lines: string[] = [];
    let t = 0;
    const llm = loggedLlm({ classify: async () => null, reply: async () => { t += 42; return 'hi'; } }, 'u_447700900123', (l) => lines.push(l), () => t);
    await llm.reply('secret words', {} as never);
    expect(lines).toEqual(['model call: reply 42 ms, answered, for u_•••123']);
  });

  it('a tick is counted with its time', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T09:00:00Z');
    let wall = 1000;
    const deps = { store, clock, llm: null, send: createRecordingSender(store, clock) } as Deps;
    const ticker = createTicker({ deps, wallNow: () => { wall += 5; return wall; } });
    await ticker.tick();
    await ticker.tick();
    expect(opsCounts()).toMatchObject({ ticks: 2, tickMsTotal: 10, tickMsMax: 5 });
  });

  it('a text over the per-sender limit is counted as rate-limited', async () => {
    const store = createStore();
    person(store);
    const SECRET = 'loop-webhook-secret';
    const app = await buildServer({
      store, clock: createClock('2026-11-09T10:00:00Z'), webDir: '/nonexistent', waitlist: createWaitlist(),
      env: { LOOPMESSAGE_API_KEY: 'k', LOOPMESSAGE_WEBHOOK_SECRET: SECRET, ALLOWED_IMESSAGE_NUMBERS: '+447700900123' },
      handlers: { onboard: async () => ({ userId: 'u_d7' }), inbound: async () => {} } as unknown as AppHandlers,
    });
    for (let i = 0; i <= INBOUND_PER_SENDER.limit; i++) {
      await app.inject({ method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: SECRET }, payload: { event: 'message_inbound', contact: '+447700900123', text: 'hi', message_id: `m${i}` } });
    }
    expect(opsCounts().rateLimited).toBe(1);
    await app.close();
  });
});

describe('D7 (OPS-13): where the counters are shown', () => {
  it('on the detailed health view only (HEALTH_SECRET), as plain numbers; never on the public answer', async () => {
    const app = await buildServer({
      store: createStore(), clock: createClock('2026-11-09T10:00:00Z'), webDir: '/nonexistent', waitlist: createWaitlist(), handlers: {} as AppHandlers,
      env: { HEALTH_SECRET }, health: { counters: () => opsCounts() },
    });
    const pub = (await app.inject({ method: 'GET', url: '/api/health' })).json();
    expect(pub).not.toHaveProperty('counters');
    const detail = (await app.inject({ method: 'GET', url: '/api/health', headers: { 'x-health-secret': HEALTH_SECRET } })).json() as { counters: Record<string, unknown> };
    expect(Object.keys(detail.counters).sort()).toEqual([...OPS_COUNTERS].sort());
    expect(Object.values(detail.counters).every((v) => typeof v === 'number')).toBe(true);
    await app.close();
  });

  it('one summary line a day, from 08:00 UTC, counts and milliseconds only', () => {
    const lines: string[] = [];
    const daily = createDailySummary((l) => lines.push(l));
    expect(daily.run(new Date('2026-11-17T07:59:00Z'))).toBe(false);
    expect(daily.run(new Date('2026-11-17T08:00:00Z'))).toBe(true);
    expect(daily.run(new Date('2026-11-17T20:00:00Z'))).toBe(false);
    expect(daily.run(new Date('2026-11-18T08:01:00Z'))).toBe(true);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(summaryLine());
    expect(lines[0]).toMatch(/^daily summary \(since start\): turns 0 \(0 failed, avg 0 ms, max 0 ms\), model calls 0/);
  });
});
