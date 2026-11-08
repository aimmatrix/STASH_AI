// The real sender: the simulator always mirrors every message; WhatsApp is
// added only when the control-panel toggle is on, Twilio is configured, AND the
// user's number is in ALLOWED_WHATSAPP_NUMBERS. Anyone else is never texted.
//
// Sandbox limits to design around: the user must first text the join code;
// free-form messages only go out within 24h of the user's last message to us;
// sandbox membership expires after a few days.
import type { Clock, OutboundKind, OutboundMessage, SendFn, Store, UserState, UserView } from '../types';
import { normalisePhone } from '../store/store';
import { recordDelivery, recordOutbound } from './outbox';
import { allowList, sendWhatsApp, twilioConfig } from './twilio';

const SESSION_MS = 24 * 60 * 60 * 1000;

export function createSender(o: {
  store: Store;
  clock: Clock;
  env: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
}): SendFn {
  const { store, clock, env, fetchImpl, log } = o;
  return async (userId: string, kind: OutboundKind, text: string): Promise<OutboundMessage> => {
    const message = recordOutbound(store, clock, userId, kind, text); // always: the simulator mirrors everything
    const state = store.require(userId);
    const cfg = twilioConfig(env);
    const phone = normalisePhone(state.profile.phone);
    const allowed = allowList(env).includes(phone);

    let delivery: NonNullable<OutboundMessage['delivery']>;
    if (state.flags.sendToWhatsApp && cfg && allowed) {
      const r = await sendWhatsApp(cfg, phone, text, fetchImpl);
      delivery = { channel: 'whatsapp', ok: r.ok };
      if (r.providerId) delivery.providerId = r.providerId;
      if (r.error) delivery.error = r.error;
      log?.(`whatsapp ${kind} to ${userId}: ${r.ok ? 'sent' : `failed (${r.error})`}`);
    } else {
      if (state.flags.sendToWhatsApp) {
        log?.(`whatsapp ${kind} to ${userId}: suppressed (${cfg ? 'number not in allow-list' : 'Twilio not configured'})`);
      }
      delivery = { channel: 'simulator', ok: true };
    }
    recordDelivery(store, userId, message.id, delivery);
    return { ...message, delivery };
  };
}

/** What the control panel shows about the WhatsApp channel for one user. */
export function whatsappStatus(state: UserState, env: Record<string, string | undefined>, now: Date): UserView['whatsapp'] {
  const last = state.flags.lastInboundAt;
  const lastMs = last ? new Date(last).getTime() : NaN;
  const age = now.getTime() - lastMs;
  return {
    configured: twilioConfig(env) !== null,
    allowed: allowList(env).includes(normalisePhone(state.profile.phone)),
    enabled: state.flags.sendToWhatsApp,
    sessionOpen: Number.isFinite(lastMs) && age >= 0 && age <= SESSION_MS,
    lastInboundAt: last,
  };
}
