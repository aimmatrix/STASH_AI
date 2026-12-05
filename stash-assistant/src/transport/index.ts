// The real sender: the simulator always mirrors every message; on top of that
// it goes to the app the person texts Stash on (flags.channel, WhatsApp by
// default), but only when that app's control-panel toggle is on, the provider
// is configured, AND their number is on that app's allow-list. Anyone else is
// never texted.
//
// A number is only trusted once its owner has texted Stash first on that app (transport/trust.ts, task 3.2).
// Until then nothing is sent to it on either app: a sign-up's welcome and first question (or intro and bank link) are
// HELD and go the moment the person texts (flushHeld); every other message is recorded but never sent.
//
// WhatsApp (Twilio sandbox): the person must text the join code first; free-form
// messages only go out within 24h of their last message. Outside that window only an
// approved template goes, at most one a day, and only for the kinds the table in
// transport/templates.ts allows (task 8.1); anything else is recorded and not sent.
// iMessage (LoopMessage): the person must text Stash first, so messages before
// that are held and sent the moment they do (flushHeld). Messages to someone who
// hasn't texted in 24 hours are spaced 2 minutes apart (see loopmessage.ts).
import type { Channel, Clock, OutboundKind, OutboundMessage, SendFn, SendOptions, SendRoute, Store, UserState, UserView } from '../types';
import { normalisePhone } from '../store/store';
import { maskUserId, safeError } from '../log';
import { createPacer, imessageAllowList, loopConfig, sendIMessage } from './loopmessage';
import { recordDelivery, recordOutbound, threadLength } from './outbox';
import { allowList, sendWhatsApp, sendWhatsAppTemplate, twilioConfig, type SendResult } from './twilio';
import { MAX_UNCOUNTED_TEMPLATES_A_DAY, outsideDailyLimit, templateLanguage, templateSid, validCall, windowOpen } from './templates';
import { timeZoneFor } from '../bank/countries';
import { isQuietHours, toLocalIsoDay } from '../clock';
import { SIGN_UP_KINDS, allowListAdmits, hasTextedFirst, type AllowList } from './trust';
import { LINK_TTL_MS, newToken, tokenLive } from '../brain/identity';
import { countOp } from '../opsCounters';
import { loopConfirm, type LoopConfirm } from './loopConfirm';

/**
 * Hardening D4 (OPS-3): a reply the provider provably did not accept (no connection at all, or, production readiness R5-1, a 429 rate
 * limit; never a 5xx, a timeout or another 4xx) is tried again after each of these waits, so twice more at most. Every send that still fails is counted (opsCounters sendFailures).
 */
export const SEND_RETRY_DELAYS_MS = [2_000, 10_000];

const SESSION_MS = 24 * 60 * 60 * 1000;

/**
 * Transport quality push (part B): the same words as the last message sent to this person, with nothing from them in between, within
 * this long, are not sent again (recorded as 'duplicate'). 10 minutes: a turn run twice, a retry or two code paths saying the same line
 * all land within seconds; a scheduled message that repeats yesterday's words is a day apart; and anything the person says in between
 * (asking the same thing again) lets the same answer go again at once.
 */
export const DUPLICATE_REPLY_WINDOW_MS = 10 * 60 * 1000;

/**
 * Transport quality push (part E): two messages to one person start at least this far apart (server/index.ts passes it; tests 0).
 * Each send already waits for the provider's answer before the next starts, but neither LoopMessage nor Twilio promises that two
 * near-simultaneous messages arrive in order, so a two-part reply is spaced by a little more than a typing beat.
 */
export const SEND_ORDER_GAP_MS = 600;
/**
 * Rehearsal fix 3 (19 Nov live run): iMessage shows a link as a bubble of its own with a preview it fetches first, so the next message
 * could land before it ("Dinner, £24. Pay me here:", then the next message, then the link). On iMessage, the message after one that
 * holds a link starts at least this long after it. Only when the order gap is on (the live server); nothing waits with no gap.
 */
export const LINK_PREVIEW_GAP_MS = 2_000;
/** LoopMessage's spacing for messages to people who haven't texted recently. */
export const IMESSAGE_COLD_GAP_MS = 2 * 60 * 1000;
/** Production readiness R5-2: LOOPMESSAGE_COLD_GAP_MS is clamped to 0..this. */
export const IMESSAGE_COLD_GAP_LIMIT_MS = 10 * 60 * 1000;

/**
 * Production readiness R5-2: the cold iMessage gap in ms. LOOPMESSAGE_COLD_GAP_MS (whole milliseconds, 0 for a paid sender with no such
 * rule) overrides IMESSAGE_COLD_GAP_MS; unset or unreadable, the default (unchanged). Clamped to 0..IMESSAGE_COLD_GAP_LIMIT_MS.
 */
export function coldGapMs(env: Record<string, string | undefined>): number {
  const raw = env.LOOPMESSAGE_COLD_GAP_MS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return IMESSAGE_COLD_GAP_MS;
  return Math.min(IMESSAGE_COLD_GAP_LIMIT_MS, Number(raw));
}

/** Production readiness R5-2: why a queued cold iMessage was not sent when its turn came (kept as its delivery's error). */
export const COLD_SEND_DROPPED = {
  paused: 'Not sent: they paused Stash before its turn came.',
  quiet: 'Not sent: its turn came in their quiet hours.',
  stale: 'Not sent: its turn came on a later day than it was written for.',
} as const;

/**
 * Production readiness R5-14: the longest text one message carries. WhatsApp (Twilio) refuses a body over 1,600 characters, so a longer
 * one is split below that; LoopMessage names no limit, so iMessage splits only a very long one. Never inside a line.
 */
export const MAX_TEXT_CHARS: Record<'whatsapp' | 'imessage', number> = { whatsapp: 1500, imessage: 4000 };

/**
 * R5-14: `text` as parts of at most `max` characters, in order: split on blank lines first, then on line breaks, and never inside a line
 * (a single line longer than `max` is one part on its own). A text that fits is returned as it is, as the only part.
 */
export function splitLongText(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let cur = '';
  const push = (piece: string, sep: string) => {
    if (!cur) { cur = piece; return; }
    if (cur.length + sep.length + piece.length <= max) { cur += sep + piece; return; }
    parts.push(cur);
    cur = piece;
  };
  for (const para of text.split(/\n[ \t]*\n/)) {
    if (para.length <= max) { push(para, '\n\n'); continue; }
    // A paragraph too long on its own: its lines, packed the same way (the first joins what is already open with a blank line).
    let first = true;
    for (const line of para.split('\n')) { push(line, first ? '\n\n' : '\n'); first = false; }
  }
  if (cur) parts.push(cur);
  return parts.filter((p) => p.trim() !== '');
}

type Env = Record<string, string | undefined>;
type Delivery = NonNullable<OutboundMessage['delivery']>;

export interface Sender extends SendFn {
  /** Send, in order, the iMessages held until this person texted. Returns how many went. */
  flushHeld(userId: string): Promise<number>;
  /**
   * Production readiness R5-1: send `text` again for the stored reply `messageId` that did not reach the person, now that they have
   * texted again (server/inbound.ts). NO new message is recorded: every "was this the last thing said" mark the brain keeps counts the
   * thread's length, and a second copy would move them (an undo or a yes to a question would no longer act). With `markDelivered` the
   * stored message takes this send's delivery (it reached them now); without it (the ask-again line for a payment message) the stored
   * message is left as it was. Only on the app they are on, with every gate of send() (STOP, the switch, the provider, the allow-list,
   * texted first) and only inside the window they just opened. Returns the delivery, or null when nothing was tried.
   */
  resendLost(userId: string, messageId: string, text: string, o: { markDelivered: boolean }): Promise<NonNullable<OutboundMessage['delivery']> | null>;
}

/** True when some sign-up messages are waiting for this person to text Stash first (on either app). */
export function hasHeld(state: UserState): boolean {
  return state.outbox.some((m) => m.delivery?.status === 'held' && (m.delivery.channel === 'imessage' || m.delivery.channel === 'whatsapp'));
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
  /** Waits before each retry of a send that was not accepted (default SEND_RETRY_DELAYS_MS; tests pass zeros). */
  retryDelaysMs?: number[];
  /** Least time between the starts of two sends to one person (part E). Default 0; the live server passes SEND_ORDER_GAP_MS. */
  orderGapMs?: number;
  /** Rehearsal fix 3: least time after an iMessage holding a link before the next send to that person starts (with orderGapMs on). Default LINK_PREVIEW_GAP_MS. */
  linkGapMs?: number;
  /** Known-bugs fix: LoopMessage's reports on our sends (default: the live server's shared registry; tests pass their own). */
  confirm?: LoopConfirm;
}): Sender {
  const { store, clock, env, fetchImpl, log } = o;
  const retryDelays = o.retryDelaysMs ?? SEND_RETRY_DELAYS_MS;
  /**
   * Hardening D4 (OPS-3): one send, tried again after each retry delay while the provider provably did not accept it. A person who
   * stopped or was deleted meanwhile is not tried again. Counts every send, every retry and every send that still failed.
   */
  const withRetry = async (userId: string, channel: string, kind: string, attempt: () => Promise<SendResult>): Promise<SendResult> => {
    let r = await attempt();
    for (const wait of retryDelays) {
      if (r.ok || !r.retryable) break;
      log?.(`${channel} ${kind} to ${maskUserId(userId)}: not accepted (${r.code ?? 'error'}), trying again`);
      countOp('sendRetries');
      if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      const cur = store.get(userId);
      if (!cur || cur.profile.stopped) break;
      r = await attempt();
    }
    countOp('sends');
    if (!r.ok) countOp('sendFailures');
    return r;
  };
  const pacer = o.pacer ?? createPacer(coldGapMs(env)); // R5-2: LOOPMESSAGE_COLD_GAP_MS, default unchanged

  /**
   * Part E: sends to one person start in the order they were asked for, at least orderGapMs apart (a chain per person; nothing waits when
   * the gap is 0). Each caller awaits its turn in the chain, then calls the provider.
   */
  const orderGap = Math.max(0, o.orderGapMs ?? 0);
  const linkGap = Math.max(orderGap, o.linkGapMs ?? LINK_PREVIEW_GAP_MS);
  const chains = new Map<string, Promise<void>>();
  const startedAt = new Map<string, number>();
  /** The last send started to this person was an iMessage holding a link (rehearsal fix 3: the next one waits linkGap). */
  const linkBefore = new Map<string, boolean>();
  const inOrder = (userId: string, iMessageText?: string): Promise<void> => {
    if (orderGap === 0) return Promise.resolve();
    const turn = (chains.get(userId) ?? Promise.resolve()).then(async () => {
      const gap = linkBefore.get(userId) ? linkGap : orderGap;
      const left = (startedAt.get(userId) ?? -Infinity) + gap - Date.now();
      if (left > 0) await new Promise((r) => setTimeout(r, left));
      startedAt.set(userId, Date.now());
      linkBefore.set(userId, iMessageText !== undefined && /https?:\/\//i.test(iMessageText));
    });
    chains.set(userId, turn);
    void turn.then(() => { if (chains.get(userId) === turn) chains.delete(userId); });
    return turn;
  };

  /**
   * The LAST gate before anything leaves the process (task 5.1): called right before the provider is asked, so it also covers a message
   * that waited (a held sign-up message being flushed, an iMessage queued by the pacer). A person who has since texted STOP (anything but the
   * opt-out line) or was deleted gets nothing: the message is dropped, never sent late. Returns the delivery to record, or null to go ahead.
   */
  const blocked = (userId: string, kind: string, messageId: string, channel: Channel): Delivery | null => {
    const cur = store.get(userId);
    if (cur && !cur.profile.stopped) return null;
    if (cur && kind === 'optout') return null;
    log?.(`${channel} ${kind} to ${maskUserId(userId)}: dropped, ${cur ? 'they opted out' : 'they are gone'}`);
    const d: Delivery = { channel, ok: false, status: 'stopped' };
    if (cur) recordDelivery(store, userId, messageId, d);
    return d;
  };
  /** Records a delivery unless the person was deleted while the provider was being asked. */
  const record = (userId: string, messageId: string, d: Delivery): void => { if (store.get(userId)) recordDelivery(store, userId, messageId, d); };

  /** The delivery for a provider's answer. `refused` only when it answered no (task 8.1): then the scheduler leaves the day free. */
  const deliveryOf = (channel: Channel, r: SendResult): Delivery => {
    const d: Delivery = { channel, ok: r.ok };
    if (r.providerId) d.providerId = r.providerId;
    if (r.error) d.error = r.error;
    if (!r.ok && r.refused) d.status = 'refused';
    return d;
  };

  const deliverIMessage = async (userId: string, kind: string, messageId: string, phone: string, text: string, replyToId?: string): Promise<Delivery> => {
    const cfg = loopConfig(env);
    if (!cfg) return { channel: 'simulator', ok: true };
    if (orderGap > 0) await inOrder(userId, text); // (no await at all with no gap: a send starts exactly as before)
    const stop = blocked(userId, kind, messageId, 'imessage');
    if (stop) return stop;
    const confirm = o.confirm ?? loopConfirm();
    const tag = confirm.tag(messageId);
    const attempt = () => sendIMessage(cfg, phone, text, fetchImpl, { ...(replyToId ? { replyToId } : {}), passthrough: tag });
    let r = await withRetry(userId, 'imessage', kind, attempt);
    if (r.ok) confirm.sent(tag);
    // Known-bugs fix (20 Nov 2026): a send that TIMED OUT may or may not have reached LoopMessage. Its report (which echoes our tag) says
    // which: a report means it has the message (kept, or failed if it says so; never sent again); none within the wait, on a server where
    // those reports are proven to arrive, means it never got it, and the message goes once more. Anything unsure: as before, not retried.
    for (let again = 0; !r.ok && r.code === 'timed out' && again < 2; again += 1) {
      const proven = confirm.proven(); // read BEFORE the wait: this send's own missing report must not count against it
      // (Not proven: no waiting at all. A report that is already in still counts; otherwise the send is failed at once, as before.)
      const report = proven ? await confirm.wait(tag) : confirm.seen(tag);
      if (report) {
        countOp('imessageTimeoutConfirmed');
        log?.(`imessage ${kind} to ${maskUserId(userId)}: the send timed out, but LoopMessage reported it ${report.failed ? 'failed' : 'has it'}`);
        r = report.failed ? { ok: false, error: "iMessage didn't deliver this.", code: 'not delivered' } : { ok: true, ...(report.messageId ? { providerId: report.messageId } : {}) };
        break;
      }
      if (again > 0 || !proven) break;
      const stopped = blocked(userId, kind, messageId, 'imessage'); // they texted STOP (or were deleted) during the wait: nothing more goes
      if (stopped) return stopped;
      countOp('imessageTimeoutRetried');
      countOp('sendRetries');
      log?.(`imessage ${kind} to ${maskUserId(userId)}: the send timed out and LoopMessage never reported it, sending once more`);
      r = await attempt();
      if (r.ok) confirm.sent(tag);
    }
    const d = deliveryOf('imessage', r);
    if (replyToId && r.ok) d.replyToId = replyToId;
    log?.(`imessage ${kind} to ${maskUserId(userId)}: ${r.ok ? 'sent' : `failed (${r.code ?? 'error'})`}`);
    record(userId, messageId, d);
    return d;
  };

  const deliverWhatsApp = async (userId: string, kind: string, messageId: string, phone: string, text: string): Promise<Delivery> => {
    const cfg = twilioConfig(env);
    if (!cfg) return { channel: 'simulator', ok: true };
    if (orderGap > 0) await inOrder(userId); // (no await at all with no gap: a send starts exactly as before)
    const stop = blocked(userId, kind, messageId, 'whatsapp');
    if (stop) return stop;
    const r = await withRetry(userId, 'whatsapp', kind, () => sendWhatsApp(cfg, phone, text, fetchImpl));
    const d = deliveryOf('whatsapp', r);
    log?.(`whatsapp ${kind} to ${maskUserId(userId)}: ${r.ok ? 'sent' : `failed (${r.code ?? 'error'})`}`);
    record(userId, messageId, d);
    return d;
  };

  /** The person's own local day (the template-a-day rule counts on it). */
  const localDay = (state: UserState): string => toLocalIsoDay(clock.now(), timeZoneFor(state.profile));

  /**
   * WhatsApp to a trusted number (task 8.1). Inside the 24-hour window: free text, as always. Outside it: only an approved template the
   * table allows for this kind, built from engine figures by the caller, at most MAX_TEMPLATES_A_DAY (one) a day. FAIL-SAFE, in order:
   * no template form for this message (no_window), no approved SID for it (no_template), today's template already gone (template_cap):
   * nothing is sent, and none of these uses up the day's template. The day is CLAIMED before the provider is asked, so two sends at once
   * can never both go; a definite refusal (4xx) gives it back.
   */
  const viaWhatsApp = async (state: UserState, kind: OutboundKind, message: OutboundMessage, phone: string, opts: SendOptions | undefined): Promise<Delivery> => {
    const { userId } = state.profile;
    if (windowOpen(state.flags.lastInboundAt, clock.now())) return deliverWhatsApp(userId, kind, message.id, phone, message.text);
    const tpl = opts?.template;
    if (!validCall(kind, tpl)) {
      log?.(`whatsapp ${kind} to ${maskUserId(userId)}: not sent, outside the 24-hour window and it has no template`);
      return { channel: 'whatsapp', ok: false, status: 'no_window' };
    }
    const lang = templateLanguage(phone);
    const template = { name: tpl.name, lang };
    const sid = templateSid(env, tpl.name, lang);
    if (!sid) {
      log?.(`whatsapp ${kind} to ${maskUserId(userId)}: not sent, no approved template id for ${tpl.name} (${lang})`);
      return { channel: 'whatsapp', ok: false, status: 'no_template', template };
    }
    const today = localDay(state);
    // Owner, 3 Dec 2026: a template the person asked for, or one about a problem (templates.ts OUTSIDE_DAILY_LIMIT), is neither held
    // back by the day's one template nor counted as it. FAIL-SAFE: those have a ceiling of their own.
    const uncounted = outsideDailyLimit(tpl.name);
    const uncountedToday = state.flags.uncountedTemplates?.day === today ? state.flags.uncountedTemplates.count : 0;
    if (uncounted ? uncountedToday >= MAX_UNCOUNTED_TEMPLATES_A_DAY : state.flags.lastTemplateDay === today) {
      log?.(`whatsapp ${kind} to ${maskUserId(userId)}: not sent, today's template${uncounted ? 's of this kind have' : ' has'} already gone`);
      return { channel: 'whatsapp', ok: false, status: 'template_cap', template };
    }
    const cfg = twilioConfig(env);
    if (!cfg) return { channel: 'simulator', ok: true };
    const stop = blocked(userId, kind, message.id, 'whatsapp');
    if (stop) return stop;
    // Claim the day before the await (never two templates in a day, even with two sends at once).
    const cur = store.require(userId);
    if (uncounted) cur.flags.uncountedTemplates = { day: today, count: uncountedToday + 1 };
    else cur.flags.lastTemplateDay = today;
    store.put(cur);
    if (orderGap > 0) await inOrder(userId); // (no await at all with no gap: a send starts exactly as before)
    const r = await sendWhatsAppTemplate(cfg, phone, sid, tpl.vars, fetchImpl);
    countOp('sends'); // hardening D4: counted, never retried (a template is the day's one, claimed above)
    if (!r.ok) countOp('sendFailures');
    const d: Delivery = { ...deliveryOf('whatsapp', r), template };
    if (d.status === 'refused') {
      const now = store.get(userId);
      if (now && uncounted) {
        const u = now.flags.uncountedTemplates;
        if (u && u.day === today && u.count > 0) { u.count -= 1; store.put(now); }
      } else if (now && now.flags.lastTemplateDay === today) { now.flags.lastTemplateDay = undefined; store.put(now); }
    }
    log?.(`whatsapp ${kind} to ${maskUserId(userId)}: template ${tpl.name} (${lang}) ${r.ok ? 'sent' : `failed (${r.code ?? 'error'})`}`);
    record(userId, message.id, d);
    return d;
  };

  /**
   * R5-14: the parts an over-long text goes as, or null to send it as it is: it fits; the app it would go on has no provider set up (the
   * simulator shows it whole); or it is a WhatsApp message outside the 24-hour window with a template (the template goes, not the text).
   */
  const longParts = (state: UserState, text: string, opts: SendOptions | undefined): string[] | null => {
    const channel = channelOf(state);
    const max = MAX_TEXT_CHARS[channel === 'imessage' ? 'imessage' : 'whatsapp'];
    if (typeof text !== 'string' || text.length <= max) return null;
    if (channel === 'imessage' ? !loopConfig(env) : !twilioConfig(env)) return null;
    if (channel !== 'imessage' && opts?.template && !windowOpen(state.flags.lastInboundAt, clock.now())) return null;
    const parts = splitLongText(text, max);
    return parts.length > 1 ? parts : null;
  };

  /** The number has not texted Stash on this app: a sign-up message waits (held), anything else is not sent at all. */
  const untrusted = (userId: string, channel: Channel, kind: OutboundKind): Delivery => {
    if (SIGN_UP_KINDS.has(kind)) {
      log?.(`${channel} ${kind} to ${maskUserId(userId)}: held until they text Stash`);
      return { channel, ok: false, status: 'held' };
    }
    log?.(`${channel} ${kind} to ${maskUserId(userId)}: not sent, the number has not texted Stash first`);
    return { channel, ok: false, status: 'unverified' };
  };

  const viaIMessage = async (state: UserState, message: OutboundMessage, phone: string, replyToId?: string): Promise<Delivery> => {
    const { userId } = state.profile;
    if (!hasTextedFirst(state, 'imessage')) return untrusted(userId, 'imessage', message.kind);
    if (within24h(state.flags.lastIMessageAt, clock.now())) {
      return deliverIMessage(userId, message.kind, message.id, phone, message.text, replyToId);
    }
    // Not texted recently: LoopMessage wants these spaced out. Don't make the
    // scheduler wait; the delivery is filled in when the pacer sends it.
    const writtenFor = localDay(state);
    void pacer.run(async () => {
      const why = coldSendStale(userId, message.kind, writtenFor);
      if (why) {
        log?.(`imessage ${message.kind} to ${maskUserId(userId)}: dropped from the queue (${why === COLD_SEND_DROPPED.paused ? 'paused' : why === COLD_SEND_DROPPED.quiet ? 'quiet hours' : 'a later day'})`);
        const dropped: Delivery = { channel: 'imessage', ok: false, status: 'dropped', error: why };
        record(userId, message.id, dropped);
        return dropped;
      }
      return deliverIMessage(userId, message.kind, message.id, phone, message.text);
    }).catch((err) => { log?.(`imessage ${message.kind} to ${maskUserId(userId)}: failed (${safeError(err)})`); });
    return { channel: 'imessage', ok: false, status: 'queued' };
  };

  /**
   * Production readiness R5-2: when a queued cold iMessage's turn comes (possibly long after it was written), is it still wanted? Not for
   * a person who has paused Stash, not in their quiet hours, and not on a later local day than it was written for: then the reason, and
   * it is dropped (recorded as not sent). STOP is checked by the send itself (blocked). The answer to STOP / START / DELETE always goes.
   */
  const coldSendStale = (userId: string, kind: OutboundKind, writtenFor: string): string | null => {
    const cur = store.get(userId);
    // (Gone or stopped: deliverIMessage's own gate records it as 'stopped'. STOP also sets `paused`, so this comes first.)
    if (!cur || cur.profile.stopped || kind === 'optout') return null;
    if (cur.profile.paused) return COLD_SEND_DROPPED.paused;
    if (isQuietHours(clock.now(), timeZoneFor(cur.profile))) return COLD_SEND_DROPPED.quiet;
    if (localDay(cur) !== writtenFor) return COLD_SEND_DROPPED.stale;
    return null;
  };

  const send = (async (userId: string, kind: OutboundKind, text: string, opts?: SendOptions): Promise<OutboundMessage> => {
    // STOP (task 5.1): a number that has opted out is never sent anything but the answer to STOP, START, HELP or DELETE ('optout').
    // This is the last gate, whatever asked for the send (scheduler, a late bank callback, a held message): the text is not even
    // written to their thread. FAIL-SAFE: unsure who this is, or whether they stopped: a missing record is not stopped, but it is not sent either (require throws).
    if (store.require(userId).profile.stopped && kind !== 'optout') {
      log?.(`${kind} to ${maskUserId(userId)}: not sent, they have opted out`);
      return { id: 'stopped', userId, kind, text, at: clock.now().toISOString(), delivery: { channel: 'simulator', ok: false, status: 'stopped' } };
    }
    // Production readiness R5-14: a text longer than the app takes is sent as parts, in order, each its own message (never split inside a
    // line). The last part's message is returned. Only where a provider would really carry it as free text.
    const parts = longParts(store.require(userId), text, opts);
    if (parts) {
      let last: OutboundMessage | undefined;
      for (const [k, part] of parts.entries()) {
        const mask = opts?.threadMask && part.includes(opts.threadMask.full) ? opts.threadMask : undefined;
        const { threadMask: _m, replyToId, ...rest } = opts ?? {};
        last = await send(userId, kind, part, { ...rest, ...(mask ? { threadMask: mask } : {}), ...(k === 0 && replyToId ? { replyToId } : {}) });
      }
      return last!;
    }
    // Part B: the same words as the last message, with nothing from the person since, a moment ago: recorded as 'duplicate', not sent.
    const dupOf = duplicateOfLast(store.require(userId), text, clock.now());
    if (dupOf) {
      const skipped = recordOutbound(store, clock, userId, kind, text, opts?.threadMask);
      const d: Delivery = { channel: channelOf(store.require(userId)), ok: false, status: 'duplicate' };
      record(userId, skipped.id, d);
      countOp('duplicateReplies');
      log?.(`${kind} to ${maskUserId(userId)}: not sent, the same words went ${Math.round(dupOf.ageMs / 1000)}s ago with nothing from them since (duplicate)`);
      return { ...skipped, delivery: d };
    }
    const message = recordOutbound(store, clock, userId, kind, text, opts?.threadMask); // always: the simulator mirrors everything (round 6 X item 8: the mask is this message's own)
    const state = store.require(userId);
    const phone = normalisePhone(state.profile.phone);
    const channel = opts?.channel ?? channelOf(state);

    let delivery: Delivery = { channel: 'simulator', ok: true };
    // The allow-list, with the same admission rule inbound uses (task 8.2, transport/trust.ts allowListAdmits): a number the open list
    // (`*`) does not let in (in the beta, anyone but a founder) is never sent anything but the answer to STOP, START or DELETE ('optout').
    const admits = (list: AllowList) => list.includes(phone) && (kind === 'optout' || allowListAdmits(env, list, phone, state.profile, clock.now()));
    if (channel === 'imessage') {
      const cfg = loopConfig(env);
      const allowed = admits(imessageAllowList(env));
      if (state.flags.sendToIMessage && cfg && allowed) {
        delivery = await viaIMessage(state, message, phone, opts?.replyToId);
      } else if (state.flags.sendToIMessage) {
        log?.(`imessage ${kind} to ${maskUserId(userId)}: suppressed (${cfg ? 'number not in allow-list' : 'LoopMessage not configured'})`);
      } else if (cfg) {
        // Production readiness R7-1: this branch was silent. (A text in on this app turns the switch on: server/routes.ts optInApp.)
        log?.(`imessage ${kind} to ${maskUserId(userId)}: suppressed (send switch off)`);
      }
    } else {
      const cfg = twilioConfig(env);
      const allowed = admits(allowList(env));
      if (state.flags.sendToWhatsApp && cfg && allowed) {
        delivery = hasTextedFirst(state, 'whatsapp') ? await viaWhatsApp(state, kind, message, phone, opts) : untrusted(userId, 'whatsapp', kind);
      } else if (state.flags.sendToWhatsApp) {
        log?.(`whatsapp ${kind} to ${maskUserId(userId)}: suppressed (${cfg ? 'number not in allow-list' : 'Twilio not configured'})`);
      } else if (cfg) {
        log?.(`whatsapp ${kind} to ${maskUserId(userId)}: suppressed (send switch off)`); // R7-1, as above
      }
    }
    // A queued iMessage may already have been delivered by the time we get here; keep that result.
    const current = store.get(userId)?.outbox.find((m) => m.id === message.id)?.delivery;
    if (!current) record(userId, message.id, delivery);
    return { ...message, delivery: current ?? delivery };
  }) as Sender;

  /**
   * The pre-flight the scheduler asks before it decides what goes (SendFn.route): 'template' only when a message would really go to
   * WhatsApp (the app they are on, the toggle on, Twilio set up, the number allowed and trusted) and the 24-hour window is closed.
   * Everything else is 'free' (the send itself still refuses a stopped or untrusted number).
   */
  send.route = (userId: string): SendRoute => {
    const state = store.get(userId);
    if (!state || channelOf(state) !== 'whatsapp') return { via: 'free' };
    const phone = normalisePhone(state.profile.phone);
    const list = allowList(env);
    if (!state.flags.sendToWhatsApp || !twilioConfig(env) || !list.includes(phone) || !allowListAdmits(env, list, phone, state.profile, clock.now())
      || !hasTextedFirst(state, 'whatsapp')) return { via: 'free' };
    if (windowOpen(state.flags.lastInboundAt, clock.now())) return { via: 'free' };
    const lang = templateLanguage(phone);
    return { via: 'template', lang, usedToday: state.flags.lastTemplateDay === localDay(state), ready: (name) => templateSid(env, name, lang) !== null };
  };

  send.templateReady = (userId: string, name: string): boolean => {
    const state = store.get(userId);
    if (!state || channelOf(state) !== 'whatsapp') return false;
    const phone = normalisePhone(state.profile.phone);
    const list = allowList(env);
    if (!state.flags.sendToWhatsApp || !twilioConfig(env) || !list.includes(phone) || !allowListAdmits(env, list, phone, state.profile, clock.now())
      || !hasTextedFirst(state, 'whatsapp')) return false;
    return templateSid(env, name, templateLanguage(phone)) !== null;
  };

  send.resendLost = async (userId, messageId, text, o2) => {
    const state = store.get(userId);
    if (!state || state.profile.stopped || !state.outbox.some((m) => m.id === messageId)) return null;
    const phone = normalisePhone(state.profile.phone);
    const channel = channelOf(state);
    if (!hasTextedFirst(state, channel)) return null;
    const list = channel === 'imessage' ? imessageAllowList(env) : allowList(env);
    if (!list.includes(phone) || !allowListAdmits(env, list, phone, state.profile, clock.now())) return null;
    // (Without markDelivered the delivery is recorded against an id no message has: nothing in the thread changes.)
    const target = o2.markDelivered ? messageId : `resend_${messageId}`;
    if (channel === 'imessage') {
      if (!loopConfig(env) || !state.flags.sendToIMessage || !within24h(state.flags.lastIMessageAt, clock.now())) return null;
      return deliverIMessage(userId, 'reply', target, phone, text);
    }
    if (!twilioConfig(env) || !state.flags.sendToWhatsApp || !windowOpen(state.flags.lastInboundAt, clock.now())) return null;
    return deliverWhatsApp(userId, 'reply', target, phone, text);
  };

  send.flushHeld = async (userId: string) => {
    const state = store.require(userId);
    if (state.profile.stopped) return 0; // opted out: held sign-up messages are never released
    const held = state.outbox.filter((m) => m.delivery?.status === 'held' && (m.delivery.channel === 'imessage' || m.delivery.channel === 'whatsapp'));
    if (held.length === 0) return 0;
    const phone = normalisePhone(state.profile.phone);
    // They go on the app the person is on NOW (the last one they texted on), and only once they have texted on it.
    const channel = channelOf(state);
    if (!hasTextedFirst(state, channel)) return 0;
    const list = channel === 'imessage' ? imessageAllowList(env) : allowList(env);
    if (!list.includes(phone) || !allowListAdmits(env, list, phone, state.profile, clock.now())) return 0; // task 8.2: not let in
    if (channel === 'imessage') {
      if (!loopConfig(env) || !state.flags.sendToIMessage) return 0;
    } else if (!twilioConfig(env) || !state.flags.sendToWhatsApp) {
      return 0;
    }
    // CLAIM them before the first await: from here no other caller (a second text arriving at once, a second flush) sees them as
    // held, so none can be sent twice. FAIL-SAFE: a claimed message is sent at most once. If this process stops before its send is
    // recorded, it stays 'sending' and is never sent again (a lost welcome is better than a second one).
    const now = clock.now();
    const ob = state.onboarding;
    if (ob && held.some((m) => m.kind === 'link' && m.text.includes(ob.linkToken)) && !tokenLive(ob.linkTokenAt, LINK_TTL_MS, now)) {
      // The link in a held text is released only now: if it has gone stale since sign-up, make it again so the first link works.
      const fresh = newToken();
      for (const m of held) m.text = m.text.split(ob.linkToken).join(fresh);
      ob.linkToken = fresh;
      ob.linkTokenAt = now.toISOString();
      ob.linkMeta = undefined;
    }
    for (const m of held) m.delivery = { channel, ok: false, status: 'sending' };
    store.put(state);
    for (const m of held) {
      if (channel === 'imessage') await deliverIMessage(userId, m.kind, m.id, phone, m.text);
      else await deliverWhatsApp(userId, m.kind, m.id, phone, m.text);
    }
    return held.length;
  };

  return send;
}

/**
 * Part B: is `text` the same as the last message recorded for this person (the last one not itself held back as a duplicate), with
 * nothing from them since, within DUPLICATE_REPLY_WINDOW_MS, and that message went (or is on its way)? Returns how old it is, or null.
 * A message that failed or was never sent (refused, no window, not trusted, stopped) does not block the same words going again.
 * An older save's message has no inMark: never a duplicate.
 */
export function duplicateOfLast(state: UserState, text: string, now: Date, windowMs = DUPLICATE_REPLY_WINDOW_MS): { ageMs: number } | null {
  let prev: OutboundMessage | undefined;
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    if (state.outbox[i].delivery?.status === 'duplicate') continue;
    prev = state.outbox[i];
    break;
  }
  if (!prev || prev.inMark === undefined || prev.text.trim() !== String(text ?? '').trim() || !prev.text.trim()) return null;
  if (prev.inMark !== threadLength(state).inbox) return null;
  const ageMs = now.getTime() - Date.parse(prev.at);
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > windowMs) return null;
  const d = prev.delivery;
  const went = !d || d.ok || d.status === 'queued' || d.status === 'sending' || d.status === 'held';
  return went ? { ageMs } : null;
}

/** What the control panel shows about the WhatsApp channel for one user. */
export function whatsappStatus(state: UserState, env: Env, now: Date): UserView['whatsapp'] {
  const last = state.flags.lastInboundAt;
  return {
    configured: twilioConfig(env) !== null,
    allowed: allowList(env).includes(normalisePhone(state.profile.phone)),
    enabled: state.flags.sendToWhatsApp,
    sessionOpen: windowOpen(last, now),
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
