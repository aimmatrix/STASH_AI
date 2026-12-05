// Security review, 5 Dec 2026: a number's first text on a second app (SECOND_APP_NOTICE_ENABLED=1). The person is told once, on the app
// they already use; the owner gets one `security:` line; nothing is held. Switch unset: nothing is written and nothing is sent.
// Through the real router with a fake bank; no model, no network.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleInbound } from '../src/brain/router';
import { tellFirstAppOfSecond } from '../src/brain/secondApp';
import { createClock, londonAt } from '../src/clock';
import { checkMessage } from '../src/copy/format';
import { secondAppNotice } from '../src/copy/security';
import { createSecurityCounters, securityCounters, useSecurityCounters, WATCH_LINES } from '../src/server/securityCounters';
import { createStore, newUserState } from '../src/store/store';
import { createSender } from '../src/transport';
import { recordInbound } from '../src/transport/outbox';
import { firstAppOf, secondAppNoticeOn } from '../src/transport/trust';
import type { Channel, InboundMessage, OutboundKind, SendOptions } from '../src/types';
import { bankWorld } from './support/fakeBank';

const START = londonAt('2026-11-16', '10:00').toISOString();
const ON = { SECOND_APP_NOTICE_ENABLED: '1' };
type Env = Record<string, string>;
const before = securityCounters();
afterEach(() => { vi.unstubAllEnvs(); useSecurityCounters(before); });

async function world(env: Env) {
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const w = await bankWorld({ clock: 'virtual', start: START });
  const sends: { kind: OutboundKind; text: string; opts?: SendOptions }[] = [];
  const inner = w.deps.send;
  w.deps.send = Object.assign(async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions) => {
    sends.push({ kind, text, opts });
    return inner(userId, kind, text, opts);
  }, inner);
  const lines: string[] = [];
  const counters = createSecurityCounters({ env: { SECURITY_WATCH_ENABLED: '1' }, log: (l) => { lines.push(l); } });
  useSecurityCounters(counters);
  const say = async (text: string, channel: InboundMessage['channel']) => {
    vi.unstubAllEnvs();
    for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
    return (await handleInbound(w.deps, { userId: w.userId, text, channel })).map((m) => m.text);
  };
  const notices = () => sends.filter((s) => s.kind === 'system');
  return { ...w, say, sends, notices, lines, counters };
}

describe('the switch and the rule', () => {
  it('is on only when exactly 1', () => {
    expect(secondAppNoticeOn({})).toBe(false);
    for (const v of ['', '0', 'true', 'yes', ' 1']) expect(secondAppNoticeOn({ SECOND_APP_NOTICE_ENABLED: v }), v).toBe(false);
    expect(secondAppNoticeOn(ON)).toBe(true);
  });

  it('names the other app only for a first text on this one, from a number that texted on the other', () => {
    const s = newUserState({ userId: 'u', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    expect(firstAppOf(s, 'whatsapp')).toBeNull(); // texted on neither: their very first text
    expect(firstAppOf(s, 'imessage')).toBeNull();
    s.flags.lastInboundAt = START;
    expect(firstAppOf(s, 'imessage')).toBe('whatsapp');
    expect(firstAppOf(s, 'whatsapp')).toBeNull(); // the app they already use
    expect(firstAppOf(s, 'simulator')).toBeNull();
    s.flags.lastIMessageAt = START;
    expect(firstAppOf(s, 'imessage')).toBeNull(); // both apps known
  });

  it('the notice is plain: no question mark, no banned word, names the app', () => {
    for (const app of ['whatsapp', 'imessage'] as const) expect(checkMessage(secondAppNotice(app), 'system')).toEqual([]);
    expect(secondAppNotice('imessage')).toContain('iMessage');
    expect(secondAppNotice('whatsapp')).toContain('WhatsApp');
  });
});

describe('through the router', () => {
  it('switch unset: nothing is written, nothing is sent, the replies are the same', async () => {
    const off = await world({});
    await off.say('hi', 'whatsapp');
    const got = await off.say('how am I doing', 'imessage');
    expect(off.notices()).toEqual([]);
    expect(off.lines).toEqual([]);
    const s = off.store.require(off.userId);
    expect(s.flags.secondAppNotice).toBeUndefined();
    expect(s.inbox.some((m) => 'secondApp' in m)).toBe(false);

    const on = await world(ON);
    await on.say('hi', 'whatsapp');
    expect(await on.say('how am I doing', 'imessage')).toEqual(got); // the turn's own replies do not change
  });

  it.each([['whatsapp', 'imessage'], ['imessage', 'whatsapp']] as [Channel, Channel][])(
    'first on %s, then a first text on %s: told once on the first app, the owner line is written', async (first, second) => {
      const w = await world(ON);
      await w.say('hi', first);
      expect(w.notices()).toEqual([]);
      await w.say('how am I doing', second);
      expect(w.notices()).toEqual([{ kind: 'system', text: secondAppNotice(second), opts: { channel: first } }]);
      const s = w.store.require(w.userId);
      expect(s.flags.secondAppNotice?.app).toBe(second);
      expect(s.inbox.at(-1)?.secondApp).toBe(first);
      expect(s.flags.channel).toBe(second); // Stash still answers where they texted
      expect(w.lines).toEqual([WATCH_LINES.secondApp()]);
      expect(w.counters.counts().secondAppFirstTextsThisHour).toBe(1);

      // Never twice: more texts on either app say nothing more.
      await w.say('thanks', second);
      await w.say('hi again', first);
      await w.say('and again', second);
      expect(w.notices()).toHaveLength(1);
      expect(w.lines).toHaveLength(1);
    });

  it('nothing to say means no wait at all: the turn runs exactly as it did before (a wait here once changed a payment test)', async () => {
    const off = await world({});
    await off.say('hi', 'whatsapp');
    recordInbound(off.store, off.clock, off.userId, 'hello', 'imessage');
    expect(tellFirstAppOfSecond(off.deps, off.userId)).toBeNull(); // switch unset
    const on = await world(ON);
    await on.say('hi', 'whatsapp');
    vi.stubEnv('SECOND_APP_NOTICE_ENABLED', '1');
    expect(tellFirstAppOfSecond(on.deps, on.userId)).toBeNull(); // switch on, an ordinary text
  });

  it('their very first text, and the simulator, say nothing', async () => {
    const w = await world(ON);
    await w.say('hi', 'simulator');
    await w.say('hi', 'imessage');
    await w.say('hi', 'simulator');
    expect(w.notices()).toEqual([]);
    expect(w.lines).toEqual([]);
  });

  it('a text recorded before the turn runs (the live path) is still found, and a retry does not tell them twice', async () => {
    const w = await world(ON);
    await w.say('hi', 'whatsapp');
    vi.stubEnv('SECOND_APP_NOTICE_ENABLED', '1');
    recordInbound(w.store, w.clock, w.userId, 'how am I doing', 'imessage');
    recordInbound(w.store, w.clock, w.userId, 'hello', 'imessage'); // a second text lands before the first turn runs
    await handleInbound(w.deps, { userId: w.userId, text: 'how am I doing', channel: 'imessage', alreadyRecorded: true });
    await handleInbound(w.deps, { userId: w.userId, text: 'hello', channel: 'imessage', alreadyRecorded: true });
    expect(w.notices()).toHaveLength(1);
  });

  it('FAIL-SAFE: a notice that cannot be sent does not break the turn and is not tried again', async () => {
    const w = await world(ON);
    await w.say('hi', 'whatsapp');
    const inner = w.deps.send;
    let failed = 0;
    w.deps.send = Object.assign(async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions) => {
      if (kind === 'system') { failed += 1; throw new Error('provider down'); }
      return inner(userId, kind, text, opts);
    }, inner);
    const got = await w.say('how am I doing', 'imessage');
    expect(got.length).toBeGreaterThan(0);
    await w.say('thanks', 'imessage');
    expect(failed).toBe(1);
    expect(w.logs.filter((l) => l.startsWith('second app:'))).toHaveLength(1);
    expect(w.logs.join(' ')).not.toContain(w.userId);
  });

  it('the owner line is written once an hour, however many numbers do it', async () => {
    const w = await world(ON);
    for (let i = 0; i < 3; i += 1) w.counters.secondAppFirstText();
    expect(w.lines).toEqual([WATCH_LINES.secondApp()]);
    expect(w.counters.counts().secondAppFirstTextsThisHour).toBe(3);
  });
});

describe('the real sender', () => {
  const env = { LOOPMESSAGE_API_KEY: 'k', LOOPMESSAGE_WEBHOOK_SECRET: 's', LOOPMESSAGE_HANDLE: '+44 7700 900500', ALLOWED_IMESSAGE_NUMBERS: '+447700900123' };

  it('sends on the app it is told to, not the one they last texted on; unset, exactly as before', async () => {
    const store = createStore();
    const clock = createClock('2026-11-09T10:00:00.000Z');
    const state = newUserState({ userId: 'u1', name: 'Sam', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
    state.flags.channel = 'whatsapp';
    state.flags.sendToIMessage = true;
    state.flags.lastIMessageAt = '2026-11-09T09:59:00.000Z';
    store.put(state);
    const calls: string[] = [];
    const fetchImpl = (async (_url: string, init: RequestInit) => {
      calls.push(JSON.parse(init.body as string).text);
      return new Response(JSON.stringify({ message_id: `LM${calls.length}`, success: true }), { status: 200 });
    }) as unknown as typeof fetch;
    const send = createSender({ store, clock, env, fetchImpl });
    const plain = await send('u1', 'system', 'On the app they last used');
    expect(calls).toEqual([]); // WhatsApp is their app, and it is not set up here: nothing leaves
    expect(plain.delivery?.channel).not.toBe('imessage');
    const told = await send('u1', 'system', secondAppNotice('whatsapp'), { channel: 'imessage' });
    expect(calls).toEqual([secondAppNotice('whatsapp')]);
    expect(told.delivery).toMatchObject({ channel: 'imessage', ok: true });
    expect(store.require('u1').flags.channel).toBe('whatsapp'); // where Stash answers does not move
  });
});
