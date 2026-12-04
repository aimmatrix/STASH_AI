// The activity tracking and page (owner request, 4 Dec 2026): src/activity.ts, the router's `turn` event, server/activityRoutes.ts.
import Fastify from 'fastify';
import formbody from '@fastify/formbody';
import { describe, expect, it } from 'vitest';
import { buildActivity, featureFromWords, outcomeOf, turnFacts } from '../src/activity';
import { onboardUser } from '../src/brain/onboard';
import { handleInbound } from '../src/brain/router';
import { createRealClock } from '../src/clock';
import { activityPage, registerActivityRoutes } from '../src/server/activityRoutes';
import { createStore, newUserState } from '../src/store/store';
import { createSqliteStore } from '../src/store/sqlite';
import { createRecordingSender } from '../src/transport/outbox';
import type { AnalyticsEvent, Deps, Store, UserState } from '../src/types';

const NOW = '2026-12-04T12:00:00.000Z';
const clock = createRealClock(() => new Date(NOW));
const SECRET = 'a-very-long-activity-secret-123';

const user = (over: Partial<UserState> = {}): UserState => {
  const s = newUserState({ userId: 'u_AAAAAAAAAAAAAAAAAAAAAA', name: 'Jay Smith', phone: '+447700900001', personaId: 'bank', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: NOW, joinedAt: NOW } as UserState['profile'], []);
  return Object.assign(s, over);
};

describe('1. what a text was about (words only)', () => {
  const cases: [string, string | null][] = [
    ['send £20 to Jay', 'send_money'], ['pay jay 20', 'send_money'], ['same again', 'send_money'], ['did it go through?', 'send_money'],
    ['request £20 from Jay', 'get_paid'], ['split £60 dinner with Jay', 'get_paid'], ["who hasn't paid", 'get_paid'], ['£5 each for football', 'get_paid'],
    ['did i pay junaid', 'spending'], ['how much have i sent Junaid this year', 'spending'],
    ["what's my balance", 'balance'], ['how much do i have', 'balance'],
    ['can i afford a £60 jacket?', 'afford'],
    ['what can i spend today', 'safe_to_spend'], ['my week so far', 'safe_to_spend'], ["i'm going out tonight", 'safe_to_spend'],
    ['what did i spend this month', 'spending'],
    ['check my subscriptions', 'bills_subs'], ['reminders on', 'bills_subs'],
    ['save £500 for a holiday', 'goal'],
    ['my notifications', 'notifications'], ['text me when money comes in', 'notifications'],
    ['link my monzo account', 'bank'],
    ['spent 5 on coffee', 'log_spend'],
    ['help', 'help'], ['STOP', 'account'],
    ['hi', 'chat'], ['thanks!', 'chat'],
    ['what is the meaning of life', null],
  ];
  for (const [text, want] of cases) it(`"${text}" -> ${want}`, () => expect(featureFromWords(text, false)).toBe(want));

  it('a bare yes or number is an answer while Stash asked something, else chat', () => {
    expect(featureFromWords('yes', true)).toBe('answer');
    expect(featureFromWords('2', true)).toBe('answer');
    expect(featureFromWords('yes', false)).toBe('chat');
  });
});

describe('2. how a turn ended, and what it made', () => {
  it('reads Stash\'s own fallback lines', () => {
    expect(outcomeOf([], false)).toBe('silent');
    expect(outcomeOf(['anything'], true)).toBe('failed');
    expect(outcomeOf(['I\'m not sure what you mean. Try "I spent £12 on lunch"'], false)).toBe('not_understood');
    expect(outcomeOf(["I didn't catch that.\n\nWho to?"], false)).toBe('not_understood');
    expect(outcomeOf(['Did you mean one of these?\n1 x\n2 Neither'], false)).toBe('did_you_mean');
    expect(outcomeOf(["I'm having trouble with that right now. Try again in a minute."], false)).toBe('model_trouble');
    expect(outcomeOf(['You have £37.83.'], false)).toBe('answered');
  });

  it('a payment made this turn is send money, whatever the words; a request is get paid; a group link is "group"', () => {
    const before = user();
    const after = user({ sends: [{ id: 's1', paymentId: 'p', amountMinor: 2000, day: '2026-12-04', at: NOW, status: 'pending' }] as UserState['sends'] });
    expect(turnFacts({ before, after, text: 'yes', sentTexts: ['Tap to approve'], failed: false })).toEqual({ feature: 'send_money', outcome: 'answered', model: false, made: 'payment' });
    const group = user({ requests: [{ id: 'r1', group: true } as NonNullable<UserState['requests']>[number]] });
    expect(turnFacts({ before, after: group, text: 'ok', sentTexts: ['x'], failed: false })).toMatchObject({ feature: 'get_paid', made: 'group' });
  });

  it('a short reply inside an open flow is that flow\'s feature; other words inside it are their own', () => {
    const before = user({ flow: { type: 'send_money' } as UserState['flow'] });
    expect(turnFacts({ before, after: before, text: 'Jay', sentTexts: ['How much?'], failed: false }).feature).toBe('send_money');
    expect(turnFacts({ before, after: before, text: 'yes', sentTexts: ['x'], failed: false }).feature).toBe('send_money');
    expect(turnFacts({ before, after: before, text: "what's my balance", sentTexts: ['x'], failed: false }).feature).toBe('balance');
  });

  it('a model call this turn shows as model: true', () => {
    const before = user();
    const after = user({ modelUse: { day: '2026-12-04', calls: 1, images: 0 } as UserState['modelUse'] });
    expect(turnFacts({ before, after, text: 'hmm', sentTexts: ['x'], failed: false }).model).toBe(true);
  });
});

describe('3. the router keeps one turn event per text, with words only', () => {
  const stores: [string, () => Store][] = [
    ['the JSON store', () => createStore()],
    ['the SQLite store', () => createSqliteStore({ file: null, env: { SIMULATOR: '1' } })],
  ];
  for (const [label, make] of stores) it(label, async () => {
    const store = make();
    const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
    const { userId } = await onboardUser(deps, { name: 'Sam Jones', phone: '+447700900002', personaId: 'sam', consent: true });
    await handleInbound(deps, { userId, text: "what's my balance", channel: 'simulator' });
    await handleInbound(deps, { userId, text: 'asdfgh qwrtzx', channel: 'simulator' });
    const turns = store.listEvents().filter((e) => e.name === 'turn');
    expect(turns).toHaveLength(2);
    expect(turns[0].props.feature).toBe('balance');
    expect(turns.every((e) => Object.keys(e.props).every((k) => ['feature', 'outcome', 'model', 'made'].includes(k)))).toBe(true);
    expect(JSON.stringify(turns)).not.toMatch(/balance'|asdf|Sam|447700/);
    expect(turns[0].user).toBe(store.userKey!(userId));
  });
});

describe('4. the report', () => {
  it('counts people, texts, features and misses, and reads results from the records', () => {
    const u = user({
      inbox: [{ id: 'i1', userId: 'u_AAAAAAAAAAAAAAAAAAAAAA', text: 'x', at: '2026-12-04T11:00:00.000Z', channel: 'imessage' }],
      sends: [
        { id: 's1', paymentId: 'p', amountMinor: 2000, day: '2026-12-04', at: NOW, status: 'sent' },
        { id: 's2', paymentId: 'q', amountMinor: 900, day: '2026-12-04', at: NOW, status: 'not_sent' },
      ] as UserState['sends'],
      requests: [
        { id: 'r1', status: 'paid' }, { id: 'r2', status: 'open' }, { id: 'g1', status: 'open', group: true, payers: [{ name: 'A', at: NOW }, { name: 'B', at: NOW }] },
      ] as UserState['requests'],
    });
    const ev = (at: string, feature: string, outcome = 'answered'): AnalyticsEvent => ({ name: 'turn', at, user: 'k1', country: 'GB', channel: 'imessage', props: { feature, outcome, model: false, made: 'none' } });
    const events = [ev('2026-12-04T10:00:00.000Z', 'send_money'), ev('2026-12-04T10:01:00.000Z', 'balance', 'not_understood'), ev('2026-11-20T10:00:00.000Z', 'send_money'), ev('2026-10-01T10:00:00.000Z', 'goal')];
    const r = buildActivity(events, [u], () => 'k1', new Date(NOW));
    expect(r.people).toEqual({ total: 1, today: 1, week: 1, month: 1 });
    expect(r.texts).toEqual({ today: 2, week: 2, month: 3 });
    expect(r.missed).toMatchObject({ notUnderstood: 1, of: 2 });
    expect(r.features[0]).toEqual({ feature: 'send_money', texts: 2, people: 1, missed: 0 });
    expect(r.rows[0]).toMatchObject({ name: 'Jay', texts7: 2, payments: { made: 2, sent: 1, notSent: 1, booked: 0 }, requests: { made: 2, paid: 1 }, groups: { made: 1, payers: 2 } });
    expect(r.days).toHaveLength(14);
    const html = activityPage(r);
    expect(html).toContain('Jay');
    expect(html).not.toContain('Smith');
    expect(html).not.toContain('447700');
  });

  it('escapes a name', () => {
    const r = buildActivity([], [user({ profile: { ...user().profile, name: '<script>x' } })], () => '', new Date(NOW));
    expect(activityPage(r)).not.toContain('<script>x');
  });
});

describe('5. the page is locked', () => {
  const server = async (env: Record<string, string | undefined>) => {
    const store = createStore();
    store.put(user());
    const app = Fastify();
    await app.register(formbody);
    registerActivityRoutes(app, { deps: { store, clock }, env });
    return app;
  };

  it('does not exist without ACTIVITY_SECRET, or with one that is too short', async () => {
    for (const env of [{}, { ACTIVITY_SECRET: 'short' }]) {
      const app = await server(env);
      expect((await app.inject({ method: 'GET', url: '/ops/activity' })).statusCode).toBe(404);
      expect((await app.inject({ method: 'GET', url: '/ops/activity.json' })).statusCode).toBe(404);
    }
  });

  it('shows the form without the secret, the page with it, and never caches', async () => {
    const app = await server({ ACTIVITY_SECRET: SECRET });
    const none = await app.inject({ method: 'GET', url: '/ops/activity' });
    expect(none.statusCode).toBe(401);
    expect(none.body).toContain('name="secret"');
    expect(none.body).not.toContain('Jay');
    const ok = await app.inject({ method: 'GET', url: '/ops/activity', headers: { 'x-activity-secret': SECRET } });
    expect(ok.statusCode).toBe(200);
    expect(ok.body).toContain('Jay');
    expect(ok.headers['cache-control']).toBe('no-store');
    expect((await app.inject({ method: 'GET', url: '/ops/activity.json', headers: { authorization: `Bearer ${SECRET}` } })).json().people.total).toBe(1);
  });

  it('the form gives a cookie that opens the page; a wrong secret does not', async () => {
    const app = await server({ ACTIVITY_SECRET: SECRET, PUBLIC_BASE_URL: 'https://example.test' });
    const bad = await app.inject({ method: 'POST', url: '/ops/activity', payload: 'secret=nope', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(bad.statusCode).toBe(401);
    expect(bad.headers['set-cookie']).toBeUndefined();
    const good = await app.inject({ method: 'POST', url: '/ops/activity', payload: `secret=${SECRET}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(good.statusCode).toBe(303);
    const cookie = String(good.headers['set-cookie']);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).not.toContain(SECRET);
    const page = await app.inject({ method: 'GET', url: '/ops/activity', headers: { cookie: cookie.split(';')[0] } });
    expect(page.statusCode).toBe(200);
  });

  it('turns an address away after too many wrong tries', async () => {
    const app = await server({ ACTIVITY_SECRET: SECRET });
    let last = 0;
    for (let i = 0; i < 12; i += 1) last = (await app.inject({ method: 'GET', url: '/ops/activity.json', headers: { 'x-activity-secret': 'wrong-wrong-wrong-wrong' } })).statusCode;
    expect(last).toBe(429);
    expect((await app.inject({ method: 'GET', url: '/ops/activity.json', headers: { 'x-activity-secret': SECRET } })).statusCode).toBe(429);
  });
});
