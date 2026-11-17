// Transport quality push: a signed-up person on the REAL webhook routes (LoopMessage and Twilio) with the real sender, the real inbound
// lane and the real brain (rules only unless an llm is given), and a fake provider fetch that records every call. Nothing reaches the network.
import { vi } from 'vitest';
import { createClock, londonAt } from '../../src/clock';
import { refresh } from '../../src/brain/context';
import { FakeLlm } from '../../src/brain/llm';
import { receiveInbound, type InboundInput } from '../../src/server/inbound';
import { buildServer, type AppHandlers } from '../../src/server/routes';
import { createWaitlist } from '../../src/server/waitlist';
import { createStore } from '../../src/store/store';
import { createSender } from '../../src/transport';
import { computeSignature } from '../../src/transport/twilio';
import { createRecordingSender } from '../../src/transport/outbox';
import { resetOpsCounts } from '../../src/opsCounters';
import { signUp } from './signUp';
import { ADMIN_ENV } from './admin';
import type { Deps, LlmClient, Store } from '../../src/types';

export const PHONE = '+447700900123';
export const BASE = 'https://stash.example.test';
export const TW_TOKEN = 'tw-token-transport';
export const LOOP_SECRET = 'loop-secret-transport';
const LOOP_KEY = 'loop-key-transport';

export const TRANSPORT_ENV: Record<string, string> = {
  LOOPMESSAGE_API_KEY: LOOP_KEY, LOOPMESSAGE_WEBHOOK_SECRET: LOOP_SECRET, ALLOWED_IMESSAGE_NUMBERS: PHONE,
  TWILIO_ACCOUNT_SID: 'ACtransport', TWILIO_AUTH_TOKEN: TW_TOKEN, TWILIO_WHATSAPP_FROM: 'whatsapp:+14155238886', ALLOWED_WHATSAPP_NUMBERS: PHONE,
  PUBLIC_BASE_URL: BASE,
};

export interface Call { url: string; body: Record<string, unknown>; at: number }

/**
 * A fetch that answers LoopMessage and Twilio sends with fresh ids. `fail` (set it on the returned object any time): when it returns a
 * Response for a call, that is the provider's answer instead (a refusal, an error).
 */
export function providerFetch() {
  const calls: Call[] = [];
  let n = 0;
  const ctl: {
    fail?: (url: string, body: Record<string, unknown>) => Response | undefined;
    /** When it returns a promise for a call, the provider answers only once that promise settles (a send held in flight). */
    hold?: (url: string, body: Record<string, unknown>) => Promise<void> | undefined;
  } = {};
  const fetchImpl = (async (url: string, init: RequestInit) => {
    const raw = String(init.body ?? '');
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw) as Record<string, unknown>; } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
    calls.push({ url: String(url), body, at: Date.now() });
    n += 1;
    const held = ctl.hold?.(String(url), body);
    if (held) await held;
    const failed = ctl.fail?.(String(url), body);
    if (failed) return failed;
    if (String(url).includes('loopmessage')) return new Response(JSON.stringify({ message_id: `LMout${n}`, success: true }), { status: 200 });
    return new Response(JSON.stringify({ sid: `SMout${n}` }), { status: 201 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl, ctl };
}

export async function transportWorld(o: {
  llm?: LlmClient | null; keepQuestions?: boolean; switches?: string[]; env?: Record<string, string>; simulator?: boolean; store?: Store;
  webhookWaitMs?: number; persona?: string;
} = {}) {
  vi.unstubAllEnvs();
  for (const f of o.switches ?? []) vi.stubEnv(f, '1');
  resetOpsCounts();
  const store = o.store ?? createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const llm = o.llm === undefined ? new FakeLlm({ classify: null, reply: null, structured: null }) : o.llm;
  const logs: string[] = [];
  const log = (l: string) => logs.push(l);
  const env = { ...TRANSPORT_ENV, ...(o.simulator ? ADMIN_ENV : {}), ...(o.env ?? {}) };
  const { calls, fetchImpl, ctl } = providerFetch();
  let userId = store.list()[0]?.profile.userId;
  if (!userId) {
    const signDeps: Deps = { store, clock, llm, send: createRecordingSender(store, clock), log };
    ({ userId } = await signUp(signDeps, { name: 'Sam', phone: PHONE, personaId: (o.persona ?? 'sam') as never, consent: true }));
    const st = store.require(userId);
    if (!o.keepQuestions) for (const q of st.questions) q.status = 'answered';
    refresh(st, clock.now());
    clock.set(londonAt('2026-11-10', '12:00').toISOString());
    // Texted on both apps a minute ago: trusted, windows open; answers go to iMessage until they text on WhatsApp.
    st.flags.channel = 'imessage';
    st.flags.sendToIMessage = true;
    st.flags.sendToWhatsApp = true;
    st.flags.lastIMessageAt = new Date(clock.now().getTime() - 60_000).toISOString();
    st.flags.lastInboundAt = st.flags.lastIMessageAt;
    store.put(st);
  }
  const send = createSender({ store, clock, env, fetchImpl, log, retryDelaysMs: [0, 0] });
  const deps: Deps = { store, clock, llm, send, log };
  const stub = () => { throw new Error('not used'); };
  const handlers: AppHandlers = {
    onboard: stub, inbound: (i: InboundInput) => receiveInbound(deps, send, i), view: stub, scenario: stub, setClock: stub, advanceClock: stub,
    reset: stub, setWhatsApp: stub, setIMessage: stub,
  } as unknown as AppHandlers;
  const app = await buildServer({
    store, clock, handlers, env, webDir: '/nonexistent', waitlist: createWaitlist(), log, providerFetch: fetchImpl,
    webhookWaitMs: o.webhookWaitMs ?? 10_000,
  });
  const loop = (text: string, id: string, extra: Record<string, unknown> = {}) => app.inject({
    method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET, 'content-type': 'application/json' },
    payload: { event: 'message_inbound', contact: PHONE, text, message_id: id, webhook_id: `w-${id}`, ...extra },
  });
  const loopRaw = (payload: Record<string, unknown>) => app.inject({
    method: 'POST', url: '/webhooks/loopmessage', headers: { authorization: LOOP_SECRET, 'content-type': 'application/json' }, payload,
  });
  const twilio = (text: string, sid: string, extra: Record<string, string> = {}) => {
    const p = { From: `whatsapp:${PHONE}`, To: 'whatsapp:+14155238886', Body: text, MessageSid: sid, NumMedia: '0', ...extra };
    return app.inject({
      method: 'POST', url: '/webhooks/twilio',
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-twilio-signature': computeSignature(TW_TOKEN, `${BASE}/webhooks/twilio`, p) },
      payload: new URLSearchParams(p).toString(),
    });
  };
  /** The texts that went to LoopMessage's send endpoint (not tapbacks or typing), in order. */
  const imSent = () => calls.filter((c) => c.url.endsWith('/message/send/') && typeof c.body.text === 'string').map((c) => c.body);
  /** The WhatsApp texts that went to Twilio, in order. */
  const waSent = () => calls.filter((c) => c.url.includes('Messages.json')).map((c) => c.body);
  const s = () => store.require(userId!);
  return { store, clock, llm, logs, deps, send, app, userId: userId!, loop, loopRaw, twilio, calls, imSent, waSent, s, env, provider: ctl };
}
