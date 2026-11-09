// The real sender: the simulator always mirrors every message; on top of that
// it goes to the app the person texts Stash on (flags.channel, WhatsApp by
// default), but only when that app's control-panel toggle is on, the provider
// is configured, AND their number is on that app's allow-list. Anyone else is
// never texted.
//
// WhatsApp (Twilio sandbox): the person must text the join code first; free-form
// messages only go out within 24h of their last message.
// iMessage (LoopMessage): the person must text Stash first, so messages before
// that are held and sent the moment they do (flushHeld). Messages to someone who
// hasn't texted in 24 hours are spaced 2 minutes apart (see loopmessage.ts).
import type { Channel, Clock, OutboundKind, OutboundMessage, SendFn, Store, UserState, UserView } from '../types';
import { normalisePhone } from '../store/store';
import { createPacer, imessageAllowList, loopConfig, sendIMessage } from './loopmessage';
import { recordDelivery, recordOutbound } from './outbox';
import { allowList, sendWhatsApp, twilioConfig } from './twilio';

const SESSION_MS = 24 * 60 * 60 * 1000;
/** LoopMessage's spacing for messages to people who haven't texted recently. */
export const IMESSAGE_COLD_GAP_MS = 2 * 60 * 1000;

type Env = Record<string, string | undefined>;
type Delivery = NonNullable<OutboundMessage['delivery']>;

export interface Sender extends SendFn {
  /** Send, in order, the iMessages held until this person texted. Returns how many went. */
  flushHeld(userId: string): Promise<number>;
}

/** True when some iMessages are waiting for this person to text Stash first. */
export function hasHeld(state: UserState): boolean {
  return state.outbox.some((m) => m.delivery?.channel === 'imessage' && m.delivery.status === 'held');
}

export function channelOf(state: UserState): Channel {
  return state.flags.channel ?? 'whatsapp';
}

function within24h(iso: string | undefined, now: Date): boolean {
  const ms = iso ? new Date(iso).getTime() : NaN;
  const age = now.getTime() - ms;
  return Number.isFinite(ms) && age >= 0 && age <= SESSION_MS;
}

export function createSender(o: {
  store: Store;
  clock: Clock;
  env: Env;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
  /** Spacing for iMessages to people who haven't texted recently (tests pass a fake). */
  pacer?: ReturnType<typeof createPacer>;
}): Sender {
  const { store, clock, env, fetchImpl, log } = o;
  const pacer = o.pacer ?? createPacer(IMESSAGE_COLD_GAP_MS);

  const deliverIMessage = async (userId: string, kind: string, messageId: string, phone: string, text: string): Promise<Delivery> => {
    const cfg = loopConfig(env);
    if (!cfg) return { channel: 'simulator', ok: true };
    const r = await sendIMessage(cfg, phone, text, fetchImpl);
    const d: Delivery = { channel: 'imessage', ok: r.ok };
    if (r.providerId) d.providerId = r.providerId;
    if (r.error) d.error = r.error;
    log?.(`imessage ${kind} to ${userId}: ${r.ok ? 'sent' : `failed (${r.error})`}`);
    recordDelivery(store, userId, messageId, d);
    return d;
  };

  const viaIMessage = async (state: UserState, message: OutboundMessage, phone: string): Promise<Delivery> => {
    const { userId } = state.profile;
    if (!state.flags.lastIMessageAt) {
      log?.(`imessage ${message.kind} to ${userId}: held until they text Stash`);
      return { channel: 'imessage', ok: false, status: 'held' };
    }
    if (within24h(state.flags.lastIMessageAt, clock.now())) {
      return deliverIMessage(userId, message.kind, message.id, phone, message.text);
    }
    // Not texted recently: LoopMessage wants these spaced out. Don't make the
    // scheduler wait; the delivery is filled in when the pacer sends it.
    void pacer.run(() => deliverIMessage(userId, message.kind, message.id, phone, message.text))
      .catch((err) => { log?.(`imessage ${message.kind} to ${userId}: failed (${err instanceof Error ? err.message : String(err)})`); });
    return { channel: 'imessage', ok: false, status: 'queued' };
  };

  const send = (async (userId: string, kind: OutboundKind, text: string): Promise<OutboundMessage> => {
    const message = recordOutbound(store, clock, userId, kind, text); // always: the simulator mirrors everything
    const state = store.require(userId);
    const phone = normalisePhone(state.profile.phone);
    const channel = channelOf(state);

    let delivery: Delivery = { channel: 'simulator', ok: true };
    if (channel === 'imessage') {
      const cfg = loopConfig(env);
      const allowed = imessageAllowList(env).includes(phone);
      if (state.flags.sendToIMessage && cfg && allowed) {
        delivery = await viaIMessage(state, message, phone);
      } else if (state.flags.sendToIMessage) {
        log?.(`imessage ${kind} to ${userId}: suppressed (${cfg ? 'number not in allow-list' : 'LoopMessage not configured'})`);
      }
    } else {
      const cfg = twilioConfig(env);
      const allowed = allowList(env).includes(phone);
      if (state.flags.sendToWhatsApp && cfg && allowed) {
        const r = await sendWhatsApp(cfg, phone, text, fetchImpl);
        delivery = { channel: 'whatsapp', ok: r.ok };
        if (r.providerId) delivery.providerId = r.providerId;
        if (r.error) delivery.error = r.error;
        log?.(`whatsapp ${kind} to ${userId}: ${r.ok ? 'sent' : `failed (${r.error})`}`);
      } else if (state.flags.sendToWhatsApp) {
        log?.(`whatsapp ${kind} to ${userId}: suppressed (${cfg ? 'number not in allow-list' : 'Twilio not configured'})`);
      }
    }
    // A queued iMessage may already have been delivered by the time we get here; keep that result.
    const current = store.require(userId).outbox.find((m) => m.id === message.id)?.delivery;
    if (!current) recordDelivery(store, userId, message.id, delivery);
    return { ...message, delivery: current ?? delivery };
  }) as Sender;

  send.flushHeld = async (userId: string) => {
    const state = store.require(userId);
    const held = state.outbox.filter((m) => m.delivery?.channel === 'imessage' && m.delivery.status === 'held');
    if (held.length === 0) return 0;
    const phone = normalisePhone(state.profile.phone);
    const cfg = loopConfig(env);
    if (!cfg || !state.flags.sendToIMessage || !imessageAllowList(env).includes(phone)) return 0;
    for (const m of held) await deliverIMessage(userId, m.kind, m.id, phone, m.text);
    return held.length;
  };

  return send;
}

/** What the control panel shows about the WhatsApp channel for one user. */
export function whatsappStatus(state: UserState, env: Env, now: Date): UserView['whatsapp'] {
  const last = state.flags.lastInboundAt;
  return {
    configured: twilioConfig(env) !== null,
    allowed: allowList(env).includes(normalisePhone(state.profile.phone)),
    enabled: state.flags.sendToWhatsApp,
    sessionOpen: within24h(last, now),
    lastInboundAt: last,
  };
}

/** What the control panel shows about the iMessage channel for one user. */
export function imessageStatus(state: UserState, env: Env): UserView['imessage'] {
  return {
    configured: loopConfig(env) !== null,
    allowed: imessageAllowList(env).includes(normalisePhone(state.profile.phone)),
    enabled: state.flags.sendToIMessage === true,
    started: Boolean(state.flags.lastIMessageAt),
    lastInboundAt: state.flags.lastIMessageAt,
  };
}
