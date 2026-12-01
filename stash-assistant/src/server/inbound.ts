// One inbound text from any app, before the brain sees it.
import { readPayWith } from '../request/payWith';
import { PAY_LINK_AFTER_SIGNUP } from '../copy/payLink';
import { payWithStashOn } from '../features';
import { handleInbound, photoBeforePause } from '../brain/router';
import { capInboundText } from '../brain/promptGuard';
import { hasHeld, type Sender } from '../transport';
import { recordDelivery, recordInbound, recordOutbound, threadLength } from '../transport/outbox';
import { handleDeleteOnly, isDeleteAskText, isOptOutInput, isStopText } from '../brain/stop';
import { betaOpen, founderList, isFounder, type FounderEnv, type FounderProfile } from '../billing/founders';
import { signUpFirst, waitlistFirst } from '../copy/replies';
import { imessageAllowList, loopConfig, sendIMessage } from '../transport/loopmessage';
import { allowList, sendWhatsApp, twilioConfig } from '../transport/twilio';
import { allowListAdmits, type AllowList } from '../transport/trust';
import { errorName, maskUserId } from '../log';
import { LAST_REPLY_AGAIN, LAST_REPLY_ASK_AGAIN, SLOW_DOWN, TURN_FAILED } from '../copy/turn';
import { LINK_STAND_IN } from '../copy/sendMoney';
import { countOp } from '../opsCounters';
import { normalisePhone } from '../store/store';
import type { Deps, InboundMedia, InboundMessage, OutboundKind, OutboundMessage, SendFn, Store, VisionImage, WaitTimers } from '../types';
import { claimText, finishedText } from './dedupe';
import { resolveReplyTo, replyToView, type ReplyToView } from '../transport/replyTo';
import { waitlistMode } from '../waitlist/holding';
import { waitlistCheckoutOn } from './waitlist';
import { MAX_IMAGES, type MediaFetchResult } from '../media/fetch';
import { MEDIA_FAILED_LINE, MEDIA_NO_MODEL_LINE, refusedLine } from '../media/lines';
import { canReadImages } from '../media/read';
import { trialPhase } from '../brain/trial';
import { isLinking } from '../brain/linking';
import { bankStanding } from '../brain/bankRequired';
import { priceForUser } from '../billing/price';
import { parseSplitWords, splitOn } from '../brain/splitTurn';
import { looksLikeSplitRequest, parseCorrection, parseRules } from '../brain/rules';
import { topicLive } from '../brain/topicTurn';
import { moneyMentions } from '../money';
import { toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';

/**
 * Task 9.4 (MEDIA_ENABLED=1 only: with the flag off the routes never set it, and a message is exactly what it was before).
 * `media` is where the pictures are (the provider's URLs, or `simulator:<n>`); `loadImages` fetches them into memory (server/routes.ts
 * builds it with the provider's allow-list and credentials, media/fetch.ts). It runs inside the person's lane, so a photo and the text
 * after it keep their order. The bytes are never written anywhere: not the store, the inbox, the outbox or a log.
 */
export interface InboundPhotos {
  media: InboundMedia[];
  loadImages: () => Promise<MediaFetchResult>;
}

/**
 * The sender's own parts inbound uses: releasing held sign-up messages, and (production readiness R5-1) sending a lost reply again
 * without recording a second copy. `resendLost` is optional: a caller without it (some tests) never resends.
 */
export type InboundSender = Pick<Sender, 'flushHeld'> & Partial<Pick<Sender, 'resendLost'>>;

/** One inbound message from a route. `photos` only with MEDIA_ENABLED=1 and at least one attachment. */
export interface InboundInput {
  userId?: string; phone?: string; text: string; channel: InboundMessage['channel'];
  photos?: InboundPhotos;
  /** Transport: the provider's id for this text (LoopMessage message_id, Twilio MessageSid); stored on the inbound message. */
  providerId?: string;
  /**
   * Transport: the provider says this text is an inline reply to the message with this id (LoopMessage `thread`, Twilio
   * OriginalRepliedMessageSid). `exact`: that id is the very message replied to (not only the first message of a reply thread).
   */
  replyToRef?: { providerId: string; exact: boolean; /** LoopMessage's thread_id, when given. */ threadId?: string };
  /** Transport: the route already ran the duplicate check (server/dedupe.ts) for this text and holds its token. */
  claimed?: string;
  /**
   * The simulator page and the local test rig (POST /api/sim/inbound) only: skip the duplicate check. Their clock is virtual and stands
   * still, so every repeat would look like "within 30 seconds" for ever and a second "skip" to the next question would be dropped. The
   * duplicate check is exercised through the webhooks (and POST /api/sim/loopmessage on a rig).
   */
  noDuplicateCheck?: boolean;
  /** Transport (internal): this text's place in the person's arrivals (an answer to an older one goes as an inline reply). */
  arrival?: number;
  /** Transport (internal): what became of this text's turn, for the duplicate check (server/dedupe.ts finishedText). */
  report?: TurnReport;
  /**
   * Production readiness R5-4: the typing bubble's "ready" (server/routes.ts presence), awaited INSIDE the person's lane. The route enters
   * the lane at the door (arrival order) and the variable network wait happens in the lane, so two texts a second apart keep their order.
   * Absent: nothing to wait for.
   */
  ready?: Promise<void>;
}

/**
 * What became of one inbound text's turn, for the duplicate check (server/dedupe.ts rule 1). `ran`: a turn was handled for it; `failed`:
 * it threw (router.ts turnFailed sent TURN_FAILED and put the record back, or handleOne's own catch). KEPT = ran and not failed, whether or
 * not its replies were delivered. A text merged into another message's turn gets that turn's report (shareReport).
 */
export interface TurnReport { ran: boolean; failed: boolean }

/** A text whose words went into another message's turn: once that turn is over, it reports what that turn did. */
function shareReport(work: Promise<void>, from: TurnReport | undefined, to: readonly (TurnReport | undefined)[]): Promise<void> {
  const copy = () => { for (const r of to) if (r && from && r !== from) { r.ran = from.ran; r.failed = from.failed; } };
  return work.then(copy, (err) => { copy(); throw err; });
}

/** The sender for one turn: asking for the fixed TURN_FAILED line (router.ts turnFailed: the turn was rolled back) marks it failed. */
function reportingSender(base: SendFn, report: TurnReport): SendFn {
  const wrapped = ((userId, kind, text, opts) => {
    if (text === TURN_FAILED) report.failed = true;
    return base(userId, kind, text, opts);
  }) as SendFn;
  if (base.route) wrapped.route = base.route;
  return wrapped;
}

/**
 * What the brain (brain/router.ts handleInbound) is handed. `media` and `images` ride beside the text: the router does not read them yet
 * (tasks 10.3 and 13.1 hook in and call media/read.ts readImage(images, llm)). recordInbound stores only the text, so neither reaches
 * the saved inbox.
 */
export type BrainInbound = Parameters<typeof handleInbound>[1] & {
  media?: InboundMedia[]; images?: VisionImage[];
  /** Transport: the earlier message this text is an inline reply to (also stored on the inbound message as `replyTo`). */
  replyTo?: Pick<ReplyToView, 'from' | 'text' | 'at'>;
};

/**
 * Someone's first text ("Hi Stash") releases the sign-up messages held for them since sign-up (the welcome and first
 * question, or the intro and bank link): it is their way of starting, not a question for the brain, and it is also what
 * makes their number trusted (recordInbound stamps it; transport/trust.ts). Everything else goes to the brain as usual.
 * If nothing could be sent (the app the held messages wait on is not set up for them), the text is read as normal.
 */
/**
 * Texts from one person are handled one at a time, in the order they arrived: two first texts at once ("Hi", "Stash") cannot both
 * release the held welcome, and a reply never overtakes the welcome. (flushHeld also claims what it sends, so this is a second lock.)
 */
const lanes = new WeakMap<object, Map<string, Promise<void>>>();

/** Runs `work` after whatever this person's lane already holds (one text at a time, in the order they arrived). */
function inLane(store: Store, id: string, work: () => Promise<void>): Promise<void> {
  let lane = lanes.get(store);
  if (!lane) { lane = new Map(); lanes.set(store, lane); }
  const mine = lane;
  const run = (mine.get(id) ?? Promise.resolve()).catch(() => {}).then(work);
  mine.set(id, run);
  const clear = () => { if (mine.get(id) === run) mine.delete(id); };
  run.then(clear, clear);
  return run;
}

/** A message that is only a command (never a caption): "pause", "resume", "undo", "daily off", "daily on" ("help" beside a photo stays one reply). */
export function isCaptionCommand(text: string | undefined): boolean {
  const t = String(text ?? '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(?:pause|resume|undo|daily (?:on|off))$/.test(t);
}

export function receiveInbound(
  deps: Deps,
  send: InboundSender,
  input: InboundInput,
): Promise<void> {
  // Guardrails: every way in (both webhooks, the simulator) passes here; the text is cut once more (promptGuard.ts MAX_INBOUND_CHARS).
  const capped: InboundInput = { ...input, text: capInboundText(input.text) };
  const id = capped.userId ?? (capped.phone ? deps.store.findByPhone(capped.phone)?.profile.userId : undefined);
  if (!id) return handleOne(deps, send, capped);
  // Transport part A (server/dedupe.ts): the same text again moments after the first was answered is dropped; while the first is still
  // being answered it waits for it. The webhooks claim it at their door (claimed); every other way in (the simulator) claims it here.
  const go = (token: string): Promise<void> => {
    const report: TurnReport = { ran: false, failed: false };
    const i: InboundInput = { ...capped, arrival: noteArrival(deps.store, id), report };
    return routeKnown(deps, send, i, id).finally(() => finishedText(deps.store, id, token, report.ran && !report.failed));
  };
  if (capped.claimed) return go(capped.claimed);
  if (capped.noDuplicateCheck) return routeKnown(deps, send, { ...capped, arrival: noteArrival(deps.store, id), report: { ran: false, failed: false } }, id);
  const c = claimText({
    store: deps.store, userId: id, text: capped.text, channel: capped.channel, media: capped.photos?.media,
    ...(capped.replyToRef ? { replyTo: capped.replyToRef.providerId } : {}), now: deps.clock.now(), log: deps.log,
  });
  if (typeof c === 'string') return go(c);
  return Promise.resolve(c).then((t) => (t ? go(t) : undefined));
}

/**
 * Transport part D4: how many texts each person has sent in this process, in arrival order (counted at the door, duplicates not counted).
 * A turn whose text is no longer the newest (another came in, answered or still waiting) sends its answer as an inline reply to its text.
 */
const arrivals = new WeakMap<Store, Map<string, number>>();
function noteArrival(store: Store, id: string): number {
  let m = arrivals.get(store);
  if (!m) { m = new Map(); arrivals.set(store, m); }
  const n = (m.get(id) ?? 0) + 1;
  m.set(id, n);
  return n;
}
function newerArrived(store: Store, id: string, mine: number | undefined): boolean {
  return mine !== undefined && (arrivals.get(store)?.get(id) ?? 0) > mine;
}

/**
 * Small nits (19 Nov 2026): when each person last sent a picture, in this process (ms on the store's clock). Words about a picture
 * ("what's this") are held for a photo only when one came in from them within PHOTO_LIKELY_MS (holdMsFor). In memory only: after a restart
 * nothing is held until they send a picture again, which only means an answer straight away.
 */
const lastPhotoAt = new WeakMap<Store, Map<string, number>>();
function notePhoto(store: Store, id: string, at: number): void {
  let m = lastPhotoAt.get(store);
  if (!m) { m = new Map(); lastPhotoAt.set(store, m); }
  m.set(id, at);
}

/**
 * Part D4: the sender for one inbound turn on iMessage. A message to the person whose text this turn answers goes as an inline reply to that
 * text (LoopMessage reply_to_id) when, at the moment it goes, a newer text from them has come in. Anything else is sent exactly as before:
 * another person, WhatsApp, the simulator, a text with no provider id, and every proactive message (they never use this sender).
 */
/**
 * Responsiveness (1 Dec 2026): a sender whose sends wait for `ready` (the typing bubble, server/routes.ts presence) before they go, so the
 * turn can think while the bubble is being shown. `ready` never rejects and is capped (IMESSAGE_READY_CAP_MS + the hold); absent, the
 * sender is returned as it is.
 */
export function afterReady(send: SendFn, ready: Promise<void> | undefined): SendFn {
  if (!ready) return send;
  const gate = ready.catch(() => {});
  const wrapped = (async (userId, kind, text, opts) => { await gate; return send(userId, kind, text, opts); }) as SendFn;
  if (send.route) wrapped.route = send.route;
  return wrapped;
}

function answerSender(deps: Deps, id: string, i: InboundInput): SendFn {
  if (i.channel !== 'imessage' || !i.providerId) return deps.send;
  const base = deps.send;
  const providerId = i.providerId;
  const wrapped = ((userId, kind, text, opts) => {
    const late = userId === id && !opts?.replyToId && newerArrived(deps.store, id, i.arrival);
    return base(userId, kind, text, late ? { ...(opts ?? {}), replyToId: providerId } : opts);
  }) as SendFn;
  if (base.route) wrapped.route = base.route;
  return wrapped;
}

function routeKnown(deps: Deps, send: InboundSender, i: InboundInput, id: string): Promise<void> {
  if (i.photos && i.photos.media.length > 0) notePhoto(deps.store, id, deps.clock.now().getTime());
  // Live check, 16 Nov: a photo and "pause" sent together came in as ONE message (the word as the photo's caption). A caption is read only
  // for split words and amounts, so "pause" was dropped and the person was never paused. A command word as a caption is its own turn:
  // the picture alone first (no wait: the words are already here), then the command, in order, in the person's lane.
  if (i.photos && i.photos.media.length > 0 && isCaptionCommand(i.text)) {
    // Bugbot on #284: a photo already held for its words goes with this one (one picture-only turn, read before the command), so a
    // "pause" caption never leaves the first photo on its timer, to be dropped unread once paused.
    const held = heldMap(deps.store, false)?.get(id);
    if (held) {
      const photoOnly = runHeld(deps.store, id, held, { ...held.input, text: '', channel: i.channel, photos: mergePhotos([...held.parts, i.photos]) });
      const words = inLane(deps.store, id, () => handleOne(deps, send, { ...i, photos: undefined }));
      return Promise.all([photoOnly, words]).then(() => {});
    }
    const photoOnly = inLane(deps.store, id, () => handleOne(deps, send, { ...i, text: '' }));
    const words = inLane(deps.store, id, () => handleOne(deps, send, { ...i, photos: undefined }));
    return Promise.all([photoOnly, words]).then(() => {});
  }
  // Run 10 follow-up (PHOTO_WAIT_ENABLED=1 only): a split text held for the photo that LoopMessage delivers after it.
  const heldText = heldTexts.get(deps.store)?.get(id);
  if (heldText) return afterHeldText(deps, send, i, id, heldText);
  if (textWaitMs() > 0 && !heldMap(deps.store, false)?.get(id)) {
    const held = holdSplitText(deps, send, i, id);
    if (held) return held;
  }
  // Run 10 task 26.3 (PHOTO_WAIT_ENABLED=1 only; unset, photoWaitMs is 0, nothing is ever held and this is exactly as before).
  const waiting = heldMap(deps.store, false)?.get(id);
  const waitMs = photoWaitMs();
  if (waiting || waitMs > 0) {
    const held = photoWait(deps, send, i, id, waitMs, waiting);
    if (held) return held;
  }
  return inLane(deps.store, id, () => handleOne(deps, send, i));
}

// ---- run 10 task 26.3: the wait after a photo with no words ------------------------------------------------------------------------
//
// Owner, 16 Nov 2026: "maybe a bit of delay so we can see if the user will add context, if not just go through the image". A message that
// is pictures only, from a known person whose pictures would be read (photosRead), is held for PHOTO_WAIT_MS before it goes into the
// person's lane. While it is held, the person's next message:
//  - words only: the timer stops and ONE message is handled, the held pictures with these words as their caption (so every caption path
//    works: a receipt and its split, caption spends, a screenshot and its split);
//  - pictures only: they join the held message (never more than MAX_IMAGES; the rest are counted in the 'too_many' refusal) and the timer
//    starts again, never past PHOTO_WAIT_MAX_MS from the first held picture (two photos of one long receipt read as one);
//  - pictures with words: they join, and the merged message is handled now;
//  - STOP, START, "delete my data" (isOptOutInput): handled alone; the held pictures are dropped unread and never fetched.
// The timer firing handles the held message as a picture-only message, as today. The promise each webhook waits on resolves when the work
// of its message is done (the merged work for the photo's and the text's webhook alike), so the webhook's own cap still applies. The replay
// check and the rate limit run before this (server/routes.ts), as before. Timers come from Deps.timers (tests pass fake ones).
// PRIVACY: what is held is the provider's media list and its loader (as before the wait, inside the lane): the pictures are fetched only
// when the merged message is handled, into memory, never stored or logged. KNOWN LIMIT: a crash during the wait loses the held photo (it was
// never recorded); a clean shutdown handles every held message at once (flushHeldPhotos, an onClose hook in server/index.ts).

/** The wait after a photo with no words, in ms. OWNER QUESTION (section 9 q2; build default 8 seconds). PHOTO_WAIT_MS overrides it. */
export const PHOTO_WAIT_MS = 8_000;
/** PHOTO_WAIT_MS from the environment is clamped to 0..this (0: no wait). */
export const PHOTO_WAIT_LIMIT_MS = 20_000;
/** The longest a held message waits in all, from its first picture, while more pictures keep coming. */
export const PHOTO_WAIT_MAX_MS = 20_000;

type Env = Record<string, string | undefined>;

/** The wait in ms: 0 (no wait) unless PHOTO_WAIT_ENABLED is exactly '1'; then PHOTO_WAIT_MS from the env, clamped, else the default. */
export function photoWaitMs(env: Env = process.env): number {
  if (env.PHOTO_WAIT_ENABLED !== '1') return 0;
  const raw = env.PHOTO_WAIT_MS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return PHOTO_WAIT_MS;
  return Math.min(PHOTO_WAIT_LIMIT_MS, Math.max(0, Number(raw)));
}

const REAL_TIMERS: WaitTimers = { set: (fn, ms) => setTimeout(fn, ms), clear: (h) => clearTimeout(h as ReturnType<typeof setTimeout>), now: () => Date.now() };

interface HeldPhoto {
  deps: Deps;
  send: InboundSender;
  /** The message as it will be handled (the first picture message; its channel follows the latest message). */
  input: InboundInput;
  /** Each held message's pictures, in the order they came. */
  parts: InboundPhotos[];
  /** Each held message's turn report: they all report what the merged turn did (server/dedupe.ts consequence ii). */
  reports: (TurnReport | undefined)[];
  firstAt: number;
  timer: unknown;
  /** Resolves (or rejects) with the work the held message ends up in. */
  settle: (work: Promise<void>) => void;
  done: Promise<void>;
}

/** At most one held photo message per person, per store. */
const heldPhotos = new Map<Store, Map<string, HeldPhoto>>();

function heldMap(store: Store, make: true): Map<string, HeldPhoto>;
function heldMap(store: Store, make: false): Map<string, HeldPhoto> | undefined;
function heldMap(store: Store, make: boolean): Map<string, HeldPhoto> | undefined {
  let m = heldPhotos.get(store);
  if (!m && make) { m = new Map(); heldPhotos.set(store, m); }
  return m;
}

function release(store: Store, id: string, h: HeldPhoto): void {
  const m = heldPhotos.get(store);
  if (m?.get(id) === h) m.delete(id);
  if (m && m.size === 0) heldPhotos.delete(store);
  (h.deps.timers ?? REAL_TIMERS).clear(h.timer);
}

/** The work for a held message (with `extra` merged in, or alone), in the person's lane; the held message's own waiter gets it too. */
function runHeld(store: Store, id: string, h: HeldPhoto, message: InboundInput): Promise<void> {
  release(store, id, h);
  const work = shareReport(inLane(store, id, () => handleOne(h.deps, h.send, message)), message.report, h.reports);
  h.settle(work);
  return work;
}

/**
 * One message while the wait is on. Returns the promise its webhook waits on, or null when the message is not held or merged (it is
 * then handled exactly as before).
 */
function photoWait(deps: Deps, send: InboundSender, i: InboundInput, id: string, waitMs: number, held: HeldPhoto | undefined): Promise<void> | null {
  const store = deps.store;
  const timers = deps.timers ?? REAL_TIMERS;
  const words = String(i.text ?? '').trim() !== '';
  const pictures = !!i.photos && i.photos.media.length > 0;
  if (held) {
    const state = store.get(id);
    // FAIL-SAFE: STOP, START, "delete my data" (or anything once they have stopped) is handled alone; the held pictures are never read.
    if (!state || isOptOutInput(state, i.text)) {
      release(store, id, held);
      const work = inLane(store, id, () => handleOne(deps, send, i));
      held.settle(work);
      return work;
    }
    if (!words && pictures) {
      held.parts.push(i.photos!);
      held.reports.push(i.report);
      held.input = { ...held.input, channel: i.channel };
      timers.clear(held.timer);
      const left = Math.max(0, held.firstAt + PHOTO_WAIT_MAX_MS - timers.now());
      held.timer = timers.set(() => fireHeld(store, id, held), Math.min(waitMs, left));
      return held.done;
    }
    // Words about the picture (a split sentence, or an amount it can be a caption for): one message, handled now.
    if (wordsJoinPhoto(state, i.text, deps.clock.now())) {
      const parts = pictures ? [...held.parts, i.photos!] : held.parts;
      return runHeld(store, id, held, { ...i, photos: mergePhotos(parts) });
    }
    // Any other words ("pause", "daily off", "undo", "yes", "in March" for a kept subject, an answer to a question): the held photo is
    // handled alone first, as a picture-only message (what the base did, as it came first), then this message as its own turn, in order.
    // Review of 4ca96a36: they were read as the photo's caption and dropped (a receipt reads only split words and spend amounts).
    void runHeld(store, id, held, { ...held.input, photos: mergePhotos(held.parts) }).catch(logged(deps));
    return inLane(store, id, () => handleOne(deps, send, i));
  }
  if (waitMs <= 0 || words || !pictures) return null;
  const state = store.get(id);
  // Only a person whose pictures would be read: a stopped or paused person, an ended free week, someone signing up (or with held sign-up
  // messages to release), and BANK_REQUIRED's link step are handled exactly as today.
  if (!state || hasHeld(state) || !photosRead(state, i.text, deps.clock.now())) return null;
  let settle: (work: Promise<void>) => void = () => {};
  const done = new Promise<void>((resolve, reject) => { settle = (work) => { work.then(resolve, reject); }; });
  const h: HeldPhoto = { deps, send, input: i, parts: [i.photos!], reports: [i.report], firstAt: timers.now(), timer: undefined, settle, done };
  h.timer = timers.set(() => fireHeld(store, id, h), waitMs);
  heldMap(store, true).set(id, h);
  return done;
}

/**
 * Do these words belong to the held picture as its caption? Only what the caption paths read (router.ts route, receiptTurn.ts): a split
 * sentence (a receipt or screenshot split, SPLIT_ENABLED=1), or words with an amount (a caption spend named back, a screenshot row, "split
 * the £15.20"). An amount is NOT a caption when it is a correction ("make that £15") or when something is already waiting for an answer
 * before the photo (a flow, an asked question, a split question, a kept subject that just asked when or how much): it answers that.
 * FAIL-SAFE (a user's sentence): when unsure the words are their own turn after the photo, exactly as without the wait; a caption that
 * does not join only costs the photo being read alone, never a text swallowed.
 */
function wordsJoinPhoto(state: NonNullable<ReturnType<Store['get']>>, text: string, now: Date): boolean {
  if (splitOn()) {
    const s = parseSplitWords(text);
    if (s?.kind === 'new' || s?.kind === 'who' || looksLikeSplitRequest(text)) return true;
  }
  if (moneyMentions(text).length === 0) return false;
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  if (parseCorrection(text, today)) return false;
  // Bugbot on #284: only a SPEND sentence with an amount is a caption ("spent £4 on coffee"). A question with a figure ("can I afford a
  // £60 jacket", "is £40 a lot for this") is its own turn after the photo, never swallowed by the photo's reply.
  const rr = parseRules(text, { today });
  if (rr.notSpend || /\?\s*$/.test(text.trim()) || /\bafford\b/i.test(text) || rr.intent.type !== 'log_spend') return false;
  // (Hardening round 3, rig T5 EDGE-10: a set-up question left asked can never take a split text (brain/setupAnswer.ts), so it no longer
  // stops the hold; only the questions that read texts themselves do: a basket's "What did you get?" and a split's "Has Jay paid?".)
  // Hardening round 4 (rig R3-T3 PHOTO-10, R3-T5 EDGE-10): an earlier receipt's "Add this £14.85…?" waiting no longer stops the hold. A
  // split text is never its answer (brain/setupAnswer.ts), and answering at once used that OLDER receipt, then the new photo a few
  // seconds later was read back a second time. Held, the photo that follows within the wait is the split's one bill, asked about once.
  // (No photo: the text is read alone when the wait ends, exactly as before.)
  const flowStops = !!state.flow && state.flow.type !== 'receipt_log';
  if (flowStops || state.splitAsk || state.questions.some((q) => q.status === 'asked' && (q.kind === 'basket' || q.kind === 'split_paid'))) return false;
  if (state.topic && state.topic.asked && topicLive(state.topic, now)) return false;
  return true;
}

/** The wait is over: the held message is handled as a picture-only message, as today. */
function fireHeld(store: Store, id: string, h: HeldPhoto): void {
  if (heldPhotos.get(store)?.get(id) !== h) return;
  void runHeld(store, id, h, { ...h.input, photos: mergePhotos(h.parts) }).catch(logged(h.deps));
}

/**
 * Shutdown (server/index.ts onClose): every held message is handled now, as when its wait ends, and this resolves when they are done.
 * (Nothing is held with PHOTO_WAIT_ENABLED unset.)
 */
export async function flushHeldPhotos(store: Store): Promise<void> {
  const texts = [...(heldTexts.get(store)?.entries() ?? [])].map(([id, h]) => runText(store, id, h));
  const m = heldPhotos.get(store);
  const work = m ? [...m.entries()].map(([id, h]) => runHeld(store, id, h, { ...h.input, photos: mergePhotos(h.parts) })) : [];
  await Promise.allSettled([...texts, ...work]);
}

// ---- run 10 follow-up: words first, photo a few seconds later (live iMessage, 16 Nov 2026) --------------------------------------------
//
// LoopMessage delivers a typed text before the photo sent just ahead of it (the picture uploads slower). "split this with Jay" was then
// answered on its own (about another payment, the coffee logged just before), and the photo ~9 s later was joined to it by 26.4: two
// near-identical replies, the first about the wrong payment. With PHOTO_WAIT_ENABLED=1, a words-only split sentence that points back with
// no amount ("split this with Jay", "split the receipt with Jay", "half this with Jay"), from a person whose pictures would be read, with
// nothing open that it could answer (a flow, an asked question, a split question), is held for PHOTO_TEXT_WAIT_MS:
//  - a picture-only message in that window: ONE message, the picture with those words as its caption (every caption path applies);
//  - no picture: when the timer fires the text is handled alone, exactly as without the wait (26.4 still joins a later photo to it);
//  - any other message: the held text is handled first, then that message, in order;
//  - STOP, START, "delete my data": the held text is dropped (it saved nothing) and that message is handled alone.
// The promise each webhook waits on resolves when the work its message ended up in is done. A clean shutdown handles held texts at once
// (flushHeldPhotos). FAIL-SAFE (a user's sentence): only this one shape is held, never a split with an amount, never an answer.

/** How long a split text that points back waits for its photo, in ms. Owner, 16 Nov: 8 seconds, the same as PHOTO_WAIT_MS (10 s felt too long; 6 s missed a live photo ~9 s behind its words, which 26.4 still joins as a second reply). The typing bubble is up for the whole wait (server/routes.ts presence: a 15 s iMessage bubble re-shown every 12 s until the reply goes). PHOTO_TEXT_WAIT_MS overrides. */
export const PHOTO_TEXT_WAIT_MS = 8_000;
/** PHOTO_TEXT_WAIT_MS from the environment is clamped to 0..this (0: no hold). */
export const PHOTO_TEXT_WAIT_LIMIT_MS = 20_000;

/** The hold in ms: 0 unless PHOTO_WAIT_ENABLED is exactly '1'; then PHOTO_TEXT_WAIT_MS from the env, clamped, else the default. */
export function textWaitMs(env: Env = process.env): number {
  if (env.PHOTO_WAIT_ENABLED !== '1') return 0;
  const raw = env.PHOTO_TEXT_WAIT_MS?.trim();
  if (!raw || !/^\d+$/.test(raw)) return PHOTO_TEXT_WAIT_MS;
  return Math.min(PHOTO_TEXT_WAIT_LIMIT_MS, Math.max(0, Number(raw)));
}

interface HeldText {
  deps: Deps;
  send: InboundSender;
  input: InboundInput;
  timer: unknown;
  settle: (work: Promise<void>) => void;
  done: Promise<void>;
}

/** At most one held split text per person, per store. */
const heldTexts = new Map<Store, Map<string, HeldText>>();

function releaseText(store: Store, id: string, h: HeldText): void {
  const m = heldTexts.get(store);
  if (m?.get(id) === h) m.delete(id);
  if (m && m.size === 0) heldTexts.delete(store);
  (h.deps.timers ?? REAL_TIMERS).clear(h.timer);
}

/**
 * Live findings L11: words about a picture just sent, with no amount and nothing else in them: "how much was this", "what's this",
 * "what did it cost", "log this", "add this receipt", "is this right". Pointing back ("this", "that", "it", "the receipt") is required.
 */
const ABOUT_PHOTO_RE = /^(?:(?:and|so|ok|okay|hey|hi)[,\s]+)?(?:how much (?:was|is|did|does) (?:this|that|it)(?: one| receipt| cost| come to| come to in total)?|how much (?:was|is) (?:the|my) receipt|what(?:'s|s| is| was) (?:this|that)(?: one| receipt| for)?|what did (?:this|that|it) (?:cost|come to)|what(?:'s|s| is) the total(?: on (?:this|that|it))?|(?:log|add|save|scan|read|check) (?:this|that|it|this receipt|that receipt|the receipt)(?: (?:for me|please|pls))?|is (?:this|that) right|(?:here(?:'s|s| is) )?(?:the|my) receipt)[\s?.!]*$/i;

/**
 * Live retest, 19 Nov 2026: how long words about a picture (ABOUT_PHOTO_RE) wait for it, in ms. Neither LoopMessage nor Twilio says a
 * picture is on its way: a LoopMessage text webhook carries no attachment count or link to the photo sent with it (they are two separate
 * webhooks, the words usually first), and on WhatsApp a caption arrives IN the picture's own message (Twilio Body with NumMedia), so
 * nothing is waiting. So the hold is a fixed time, the shortest that still catches the photo: in the live runs the caption came 1 to 2 s
 * before the image, and 4 s is twice the slowest of those. Held only when a photo is likely (PHOTO_LIKELY_MS, below). A split
 * sentence keeps the full PHOTO_TEXT_WAIT_MS (a photo ~9 s behind "split this with Jay" was seen live on 16 Nov). Never longer than
 * PHOTO_TEXT_WAIT_MS (an operator who set that lower gets the lower one).
 */
export const PHOTO_QUESTION_WAIT_MS = 4_000;

/**
 * Small nits (19 Nov 2026, live): "what's this" with no photo still sat in silence for the hold. Neither adapter says a photo is coming
 * (LoopMessage's docs list no attachment field on a text webhook), so the only sign a photo is likely is the person sending pictures
 * just now. Words about a picture are held only when a picture came in from them within this long; otherwise they are answered at once,
 * with the same reply the hold would have given after it ran out. Why this is safe: the live L11 bug (words answered about the PREVIOUS
 * receipt) needs an earlier picture to bind to, and a picture within this window keeps the hold. A first picture whose words arrive
 * ahead of it gets the words answered, then the picture read on its own (as before L11's hold). A split sentence keeps its own hold.
 */
export const PHOTO_LIKELY_MS = 10 * 60_000;

/**
 * Is this a text shape that is held, and for how long: a split sentence pointing back with no amount (textWaitMs), or words about a
 * picture (ABOUT_PHOTO_RE, at most PHOTO_QUESTION_WAIT_MS), from someone whose photo would be read? 0: not held.
 */
function holdMsFor(state: NonNullable<ReturnType<Store['get']>>, i: InboundInput, now: Date, photoAt?: number): number {
  const text = String(i.text ?? '').trim();
  if (!text || (i.photos && i.photos.media.length > 0)) return 0;
  const s = splitOn() ? parseSplitWords(text) : null;
  const splitBack = s?.kind === 'new' && s.ref === 'that' && s.totalMinor === undefined;
  // (Live findings L11, 19 Nov 2026: a receipt photo then "how much was this" 1.5 s later was answered about the PREVIOUS receipt: the
  // words came first and only a split sentence was held. A question or ask about a picture with no amount is held the same way.)
  if (!splitBack && !ABOUT_PHOTO_RE.test(text)) return 0;
  // Something it could be the answer to: never held (it is read now, as without the wait).
  // (Hardening round 3, rig T5 EDGE-10: a set-up question left asked can never take a split text (brain/setupAnswer.ts), so it no longer
  // stops the hold; only the questions that read texts themselves do: a basket's "What did you get?" and a split's "Has Jay paid?".)
  // Hardening round 4 (rig R3-T3 PHOTO-10, R3-T5 EDGE-10): an earlier receipt's "Add this £14.85…?" waiting no longer stops the hold. A
  // split text is never its answer (brain/setupAnswer.ts), and answering at once used that OLDER receipt, then the new photo a few
  // seconds later was read back a second time. Held, the photo that follows within the wait is the split's one bill, asked about once.
  // (No photo: the text is read alone when the wait ends, exactly as before.)
  const flowStops = !!state.flow && state.flow.type !== 'receipt_log';
  if (flowStops || state.splitAsk || state.questions.some((q) => q.status === 'asked' && (q.kind === 'basket' || q.kind === 'split_paid'))) return 0;
  if (hasHeld(state) || !photosRead(state, '', now)) return 0;
  if (splitBack) return textWaitMs();
  const photoLikely = photoAt !== undefined && now.getTime() - photoAt >= 0 && now.getTime() - photoAt <= PHOTO_LIKELY_MS;
  return photoLikely ? Math.min(textWaitMs(), PHOTO_QUESTION_WAIT_MS) : 0;
}

function holdSplitText(deps: Deps, send: InboundSender, i: InboundInput, id: string): Promise<void> | null {
  const state = deps.store.get(id);
  const waitMs = state ? holdMsFor(state, i, deps.clock.now(), lastPhotoAt.get(deps.store)?.get(id)) : 0;
  if (!state || waitMs <= 0) return null;
  const timers = deps.timers ?? REAL_TIMERS;
  let settle: (work: Promise<void>) => void = () => {};
  const done = new Promise<void>((resolve, reject) => { settle = (work) => { work.then(resolve, reject); }; });
  const h: HeldText = { deps, send, input: i, timer: undefined, settle, done };
  h.timer = timers.set(() => {
    if (heldTexts.get(deps.store)?.get(id) !== h) return;
    void runText(deps.store, id, h).catch(logged(deps));
  }, waitMs);
  let m = heldTexts.get(deps.store);
  if (!m) { m = new Map(); heldTexts.set(deps.store, m); }
  m.set(id, h);
  return done;
}

/** The held text on its own, in the lane, exactly as it would have been handled without the hold. */
function runText(store: Store, id: string, h: HeldText): Promise<void> {
  releaseText(store, id, h);
  const work = inLane(store, id, () => handleOne(h.deps, h.send, h.input));
  h.settle(work);
  return work;
}

/** The person's next message while a split text is held. */
function afterHeldText(deps: Deps, send: InboundSender, i: InboundInput, id: string, h: HeldText): Promise<void> {
  const store = deps.store;
  const state = store.get(id);
  const words = String(i.text ?? '').trim() !== '';
  const pictures = !!i.photos && i.photos.media.length > 0;
  // FAIL-SAFE: STOP, START, "delete my data": handled alone; the held split text (it saved nothing) is dropped.
  if (!state || isOptOutInput(state, i.text)) {
    releaseText(store, id, h);
    const work = inLane(store, id, () => handleOne(deps, send, i));
    h.settle(work);
    return work;
  }
  // The photo the words were about: ONE message, the picture with those words as its caption.
  if (pictures && !words) {
    releaseText(store, id, h);
    // (The held text's words were used: it reports what this turn did, so a copy of it that waited is dropped when that was kept.)
    const work = shareReport(inLane(store, id, () => handleOne(deps, send, { ...i, text: h.input.text })), i.report, [h.input.report]);
    h.settle(work);
    return work;
  }
  // Anything else: the held text first, then this message, in order.
  void runText(store, id, h).catch(logged(deps));
  return inLane(store, id, () => handleOne(deps, send, i));
}

/**
 * The pictures of several held messages as one message's: in order, at most MAX_IMAGES in all; a picture past that is refused as
 * 'too_many' (and a message whose pictures all fall past it is never fetched). Each loader runs only when the merged message is read.
 */
export function mergePhotos(parts: readonly InboundPhotos[]): InboundPhotos {
  if (parts.length === 1) return parts[0];
  const media = parts.flatMap((p) => p.media);
  return {
    media,
    loadImages: async () => {
      const out: MediaFetchResult = { images: [], refused: [] };
      let offset = 0;
      for (const p of parts) {
        // Bugbot on #284: the limit counts pictures READ, not attachment positions: a refused file before a good one never uses a slot.
        if (out.images.length >= MAX_IMAGES) {
          p.media.forEach((_m, k) => out.refused.push({ index: offset + k, why: 'too_many' }));
        } else {
          let r: MediaFetchResult;
          try { r = await p.loadImages(); } catch { r = { images: [], refused: p.media.map((_m, index) => ({ index, why: 'failed' as const })) }; }
          const refusedAt = new Set(r.refused.map((x) => x.index));
          const readAt = p.media.map((_m, k) => k).filter((k) => !refusedAt.has(k));
          r.images.forEach((img, n) => {
            const k = readAt[n] ?? n;
            if (out.images.length < MAX_IMAGES) out.images.push(img); else out.refused.push({ index: offset + k, why: 'too_many' });
          });
          for (const x of r.refused) out.refused.push({ index: offset + x.index, why: x.why });
        }
        offset += p.media.length;
      }
      out.refused.sort((a, b) => a.index - b.index);
      return out;
    },
  };
}

/** What became of a holding-mode text handed to the delete step: the person was removed, or they are still there. */
export type HoldingDeleteResult = 'deleted' | 'kept';

/**
 * Waitlist holding mode (WAITLIST_MODE=1): "delete my data", and the answer to its ask, from a number that HAS an account (made before
 * holding mode, or by hand). The brain never reads a text in this mode, so waitlist/holding.ts hands exactly these texts here and only
 * the delete step runs (brain/stop.ts handleDeleteOnly): the ask, DELETE inside the confirm window, the bank link ended, the subscription
 * cancelled, removeUser, the one confirmation. Never a model (llm is null here), never the rest of the brain, no held sign-up flush.
 *
 * The replies go straight to the provider on the app the text came in on, the way the holding reply does: holding mode does not read the
 * allow-lists, and the number has just texted on that app, so it is proven and its WhatsApp window is open. They are recorded in the
 * person's thread like any other message. FAIL-SAFE: only the delete flow's own lines ('optout') are ever sent from here; anything else
 * is recorded and not sent.
 */
export function receiveHoldingDelete(
  deps: Deps,
  o: { env: FounderEnv; fetchImpl?: typeof fetch },
  i: { phone: string; text: string; channel: 'whatsapp' | 'imessage' },
): Promise<HoldingDeleteResult> {
  const first = deps.store.findByPhone(i.phone);
  if (!first) return Promise.resolve('kept');
  const userId = first.profile.userId;
  let result: HoldingDeleteResult = 'kept';
  return inLane(deps.store, userId, async () => {
    const state = deps.store.get(userId);
    if (!state) return; // removed by an earlier text in the lane (a second DELETE): nothing to do
    recordInbound(deps.store, deps.clock, userId, i.text, i.channel);
    const phone = normalisePhone(state.profile.phone);
    const fetchImpl = o.fetchImpl ?? fetch;
    const send = (async (to: string, kind: OutboundKind, text: string): Promise<OutboundMessage> => {
      const message = recordOutbound(deps.store, deps.clock, to, kind, text);
      const none: NonNullable<OutboundMessage['delivery']> = { channel: i.channel, ok: false, status: 'unverified' };
      if (kind !== 'optout') return { ...message, delivery: none };
      const r = i.channel === 'whatsapp'
        ? await (async () => { const cfg = twilioConfig(o.env); return cfg ? sendWhatsApp(cfg, phone, text, fetchImpl) : null; })()
        : await (async () => { const cfg = loopConfig(o.env); return cfg ? sendIMessage(cfg, phone, text, fetchImpl) : null; })();
      const delivery: NonNullable<OutboundMessage['delivery']> = r
        ? { channel: i.channel, ok: r.ok, ...(r.providerId ? { providerId: r.providerId } : {}), ...(r.error ? { error: r.error } : {}), ...(!r.ok && r.refused ? { status: 'refused' as const } : {}) }
        : none;
      deps.log?.(`${i.channel} ${kind} to ${maskUserId(to)}: ${r?.ok ? 'sent' : `not sent${r?.code ? ` (${r.code})` : ''}`}`);
      if (deps.store.get(to)) recordDelivery(deps.store, to, message.id, delivery);
      return { ...message, delivery };
    }) as Deps['send'];
    try {
      if ((await handleDeleteOnly({ ...deps, llm: null, send }, state, i.text)).deleted) result = 'deleted';
    } finally {
      // A person removed during this turn must not be saved back (the same guard as the router's).
      if (result !== 'deleted' && deps.store.get(userId) === state) deps.store.put(state);
    }
  }).then(() => result);
}

/**
 * Hardening A1 (OPS-1, LLM-12): one message, never silent. The brain answers its own errors (router.ts turnFailed); anything that throws
 * around it here (releasing held sign-up messages, loading pictures) is logged by name with the masked user id, and the person gets the
 * one fixed line, once. FAIL-SAFE: this never throws back to the webhook, and an apology that cannot be sent is only logged.
 */
async function handleOne(
  baseDeps: Deps,
  send: InboundSender,
  i: InboundInput,
): Promise<void> {
  // R5-4: the typing bubble's wait, in the lane (its place in the lane was taken at the door). It never rejects (presence.ts).
  // Responsiveness (1 Dec 2026): the turn starts NOW and only its first message waits for the bubble, so the bubble's network calls and
  // its short hold run alongside the thinking instead of before it (was: up to ~4 s of bubble wait, then the whole turn).
  const known = i.userId ? baseDeps.store.get(i.userId) : i.phone ? baseDeps.store.findByPhone(i.phone) : undefined;
  const answer = afterReady(known ? answerSender(baseDeps, known.profile.userId, i) : baseDeps.send, i.ready);
  const deps = { ...baseDeps, send: i.report ? reportingSender(answer, i.report) : answer };
  try {
    await handleOneInner(deps, send, i);
    if (i.report) i.report.ran = true;
  } catch (err) {
    if (i.report) { i.report.ran = true; i.report.failed = true; }
    const who = i.userId ? deps.store.get(i.userId) : i.phone ? deps.store.findByPhone(i.phone) : undefined;
    deps.log?.(`inbound failed (${errorName(err)})${who ? ` for ${maskUserId(who.profile.userId)}` : ''}`);
    if (!who) return;
    try {
      await deps.send(who.profile.userId, 'reply', TURN_FAILED);
    } catch (sendErr) {
      deps.log?.(`inbound failed: the apology could not be sent (${errorName(sendErr)}) for ${maskUserId(who.profile.userId)}`);
    }
  }
}

/**
 * Hardening A2 (LLM-12): the "slow down" line for a person past the inbound limit, in their lane (after the replies already on their way).
 * FAIL-SAFE: nobody with no account, a stopped or paused person, or one removed meanwhile gets nothing; a failed send is only logged.
 */
export function receiveSlowDown(deps: Deps, i: { phone: string }): Promise<void> {
  const first = deps.store.findByPhone(i.phone);
  if (!first) return Promise.resolve();
  const id = first.profile.userId;
  return inLane(deps.store, id, async () => {
    const state = deps.store.get(id);
    if (!state || state.profile.stopped || state.profile.paused) return;
    try {
      await deps.send(id, 'reply', SLOW_DOWN);
    } catch (err) {
      deps.log?.(`slow down line not sent (${errorName(err)}) for ${maskUserId(id)}`);
    }
  });
}

/** A swallowed promise from a held message (its own webhook already has its answer): logged by name, never silent. */
function logged(deps: Deps): (err: unknown) => void {
  return (err) => { deps.log?.(`held inbound failed (${errorName(err)})`); };
}

async function handleOneInner(
  deps: Deps,
  send: InboundSender,
  i: InboundInput,
): Promise<void> {
  const { photos, providerId, replyToRef, claimed: _claimed, noDuplicateCheck: _noDup, arrival: _arrival, report, ready: _ready, ...message } = i;
  const real = message.channel === 'imessage' || message.channel === 'whatsapp';
  const held = real && message.phone ? deps.store.findByPhone(message.phone) : undefined;
  // Transport parts C and D1: the provider's id is kept on the text, and an inline reply is linked to the message it answers (found by its
  // provider id among what the thread still keeps). Recorded here, before the brain, so the brain reads it on the newest inbox message.
  const who = message.userId ? deps.store.get(message.userId) : message.phone ? deps.store.findByPhone(message.phone) : undefined;
  const ref = who && replyToRef ? resolveReplyTo(who, replyToRef) : null;
  const view = who && ref ? replyToView(who, ref) : null;
  // (A LoopMessage thread is kept on the text, found or not, so the next text in it knows the thread has been joined.)
  const thread = replyToRef && !replyToRef.exact ? { root: replyToRef.providerId, ...(replyToRef.threadId ? { id: replyToRef.threadId } : {}) } : undefined;
  const extra = { ...(providerId ? { providerId } : {}), ...(ref ? { replyTo: ref } : {}), ...(thread ? { thread } : {}) };
  const brainExtra = view ? { replyTo: { from: view.from, text: view.text, at: view.at } } : {};
  // STOP and "delete my data" (and everything from someone who has stopped) are never the "first text" that releases held sign-up
  // messages: they go to the brain's first step, which drops the held messages instead (task 5.1).
  if (held && hasHeld(held) && !isOptOutInput(held, message.text)) {
    recordInbound(deps.store, deps.clock, held.profile.userId, message.text, message.channel, extra);
    const released = await send.flushHeld(held.profile.userId);
    if (released > 0) {
      // (The held sign-up messages are this text's answer: they went through the sender's own flush, not deps.send.)
      if (report) report.ran = true;
      return;
    }
    await toBrain(deps, { ...message, ...brainExtra, alreadyRecorded: true }, photos);
    return;
  }
  // R5-1: a reply that did not reach them since their last text (looked at BEFORE this text is recorded).
  const lost = who && real ? lostReplies(who, message.text, deps.clock.now()) : [];
  if (who && (providerId || ref || thread || lost.length > 0)) {
    recordInbound(deps.store, deps.clock, who.profile.userId, message.text, message.channel, extra);
    if (lost.length > 0) await resendLost(deps, send, who.profile.userId, lost);
    await toBrain(deps, { ...message, ...brainExtra, alreadyRecorded: true }, photos);
    return;
  }
  await toBrain(deps, { ...message, ...brainExtra }, photos);
}

// ---- production readiness R5-1: a reply that never reached the person ---------------------------------------------------------------
//
// A reply to the person's own text that the provider did not take (it said no, or never answered, or LoopMessage reported it failed
// later) is marked on the record by its own delivery (ok false, no "not meant to go" status). When they next text within a day it goes
// once more, before the answer to the new text, under one line saying so. Never a message about a payment or an approval link: for those
// one line only, asking them to ask again. Never for a stopped or paused person, or a STOP / START / "delete my data" text.

/** A lost reply is resent only when the person texts again within this long of it. */
export const LOST_REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;
/** At most this many lost replies go again in one resend (the newest ones). */
export const LOST_REPLIES_MAX = 3;

type StoredState = NonNullable<ReturnType<Store['get']>>;

/** The delivery says the provider was asked and the message did not reach them (not one Stash chose not to send). */
function notDelivered(d: OutboundMessage['delivery']): boolean {
  if (!d || d.ok || (d.channel !== 'imessage' && d.channel !== 'whatsapp')) return false;
  return d.status === undefined || d.status === 'refused';
}

/** A message that is about a payment or carries a pay, billing or approval link: never sent twice (R5-1). */
function aboutPayment(text: string): boolean {
  return text.includes(LINK_STAND_IN) || /\/(?:pay|billing)\/[A-Za-z0-9_-]/.test(text) || /\bapprove\b/i.test(text);
}

/**
 * The replies to their texts since their last text (the text being read now is not recorded yet) that did not reach them, under
 * LOST_REPLY_WINDOW_MS old, oldest first. Never a resend line itself (each goes at most once) or the "try that again" apology.
 */
export function lostReplies(state: StoredState, text: string, now: Date): OutboundMessage[] {
  if (state.profile.stopped || state.profile.paused || isOptOutInput(state, text)) return [];
  // (Since their last text: the message was recorded when the person had sent exactly as many texts as now, its inMark. An older save
  // has none and is never resent.)
  const sentIn = threadLength(state).inbox;
  const out = state.outbox.filter((m) => {
    if (m.kind !== 'reply' || m.inMark !== sentIn || !notDelivered(m.delivery)) return false;
    const at = Date.parse(m.at);
    if (!Number.isFinite(at) || now.getTime() - at > LOST_REPLY_WINDOW_MS || at > now.getTime()) return false;
    return !m.text.startsWith(LAST_REPLY_AGAIN) && m.text !== LAST_REPLY_ASK_AGAIN && m.text !== TURN_FAILED;
  });
  return out.slice(-LOST_REPLIES_MAX);
}

/**
 * Sends the lost replies once (or, for a payment, the one ask-again line), before the answer to the new text, through the sender's
 * resendLost: no second copy is recorded, so the brain's "last thing said" marks still hold. The first goes under LAST_REPLY_AGAIN.
 * Never throws.
 */
async function resendLost(deps: Deps, send: InboundSender, userId: string, lost: readonly OutboundMessage[]): Promise<void> {
  if (!send.resendLost) return;
  const payment = lost.some((m) => aboutPayment(m.text));
  countOp('sendRetries');
  deps.log?.(`reply to ${maskUserId(userId)} did not reach them earlier: ${payment ? 'asking them to ask again (a payment message)' : `sending it again (${lost.length})`}`);
  try {
    if (payment) {
      await send.resendLost(userId, lost[lost.length - 1].id, LAST_REPLY_ASK_AGAIN, { markDelivered: false });
      return;
    }
    for (const [k, m] of lost.entries()) await send.resendLost(userId, m.id, k === 0 ? `${LAST_REPLY_AGAIN}\n\n${m.text}` : m.text, { markDelivered: true });
  } catch (err) {
    deps.log?.(`the earlier reply could not be sent again (${errorName(err)}) for ${maskUserId(userId)}`);
  }
}

/**
 * The brain, with the pictures when there are any (task 9.4). Without `photos` this is exactly handleInbound, as before.
 * With them: the pictures are loaded into memory, handed to the brain beside the text, and, for a message with NO text that the
 * brain did not answer, one written line goes back through the normal sender as a reply (never a proactive message):
 *  - every picture refused: what Stash can read (a HEIC, a video, a voice note, a PDF), or that it could not open it;
 *  - read, but no model can read images (no key): MEDIA_NO_MODEL_LINE;
 *  - read and a model can read them: nothing yet (tasks 10.3 and 13.1 act on media/read.ts readImage in the router).
 * FAIL-SAFE: a stopped or paused person, or one removed this turn, gets no line; a message with words is answered by the brain alone
 * (one reply per message, never a second line beside it).
 */
/**
 * Would the brain act on this person's message, so a picture with it is worth fetching? It mirrors the router's early exits (run 7
 * final review, finding 4): no for a stopped person (only STOP / START / HELP get through), a STOP / START / "delete my data" text
 * (brain/stop.ts reads the words alone), a paused person (only RESUME gets through, router.ts route step 1) and one whose free week
 * or paid time has ended with a price to restart with (brain/trial.ts trialReply answers every text with the pay link). An unknown
 * number never gets here (toBrain checks first). PRIVACY: a picture that will not be read is never downloaded.
 */
export function photosRead(state: Parameters<typeof isOptOutInput>[0], text: string, now: Date): boolean {
  const p = state.profile;
  if (p.stopped || isStopText(text) || isDeleteAskText(text)) return false;
  // Paused: only RESUME gets through, except a photo that came just after "pause" (it was sent before it, router.ts photoBeforePause).
  if (p.paused && !photoBeforePause(state, now, true)) return false;
  // Run 8 task 18.1 (BANK_REQUIRED=1 only; unset, always 'linked'): no bank yet, or a broken link past its grace period, gets the link
  // step whatever the message holds (brain/bankRequired.ts), so its pictures are never fetched.
  const standing = bankStanding(state, now).kind;
  if (standing === 'unlinked' || standing === 'locked') return false;
  return !trialEnded(state, now) && !signingUpPhotoOnly(state, text);
}

/** The free week or paid time has ended with a price to restart with: trialReply answers every text with the pay link. */
function trialEnded(state: Parameters<typeof isOptOutInput>[0], now: Date): boolean {
  return trialPhase(state.profile, now) === 'ended' && !!priceForUser(state.profile);
}

/**
 * Still signing up and the message is pictures only: the router answers "I'll read photos once you're set up." without reading them
 * (router.ts routeAll, PHOTO_DURING_SIGNUP_LINE). With words, linking reads the words and the pictures may still be read, as before.
 */
function signingUpPhotoOnly(state: Parameters<typeof isOptOutInput>[0], text: string): boolean {
  return isLinking(state) && String(text ?? '').trim() === '';
}

async function toBrain(deps: Deps, message: Parameters<typeof handleInbound>[1], photos: InboundPhotos | undefined): Promise<void> {
  if (!photos) { await handleInbound(deps, message); return; }
  // The pictures are not even fetched when the brain would not read them (the brain gets the text exactly as before): photosRead.
  const who = message.userId ? deps.store.get(message.userId) : message.phone ? deps.store.findByPhone(message.phone) : undefined;
  if (!who) { await handleInbound(deps, message); return; }
  if (!photosRead(who, message.text, deps.clock.now())) {
    // Not fetched. A picture-only message from someone whose free week ended, or who is still signing up, still gets the reply it got
    // when the pictures were fetched (the pay link; the signing-up line): the router is told pictures came (unreadPhotos).
    const answered = trialEnded(who, deps.clock.now()) || signingUpPhotoOnly(who, message.text);
    await handleInbound(deps, answered ? { ...message, unreadPhotos: true } : message);
    return;
  }
  let loaded: MediaFetchResult;
  try { loaded = await photos.loadImages(); } catch { loaded = { images: [], refused: photos.media.map((_m, index) => ({ index, why: 'failed' as const })) }; }
  if (loaded.refused.length > 0) {
    // A host refusal names the host only (never the path or query, which can carry a token), so a provider's new media host can be added.
    const hosts = [...new Set(loaded.refused.filter((r) => r.why === 'host').map((r) => { try { return new URL(photos.media[r.index]?.url ?? '').hostname; } catch { return '?'; } }))];
    deps.log?.(`media: ${loaded.refused.length} of ${photos.media.length} picture(s) not read (${[...new Set(loaded.refused.map((r) => r.why))].join(', ')})${hosts.length ? ` host=${hosts.join(',')}` : ''}`);
  }
  const input: BrainInbound = { ...message, media: photos.media, images: loaded.images };
  const sent = await handleInbound(deps, input);
  if (message.text.trim() !== '' || sent.length > 0) return;
  const userId = who.profile.userId;
  const state = deps.store.get(userId);
  if (!state || state.profile.stopped || state.profile.paused) return;
  const line = loaded.images.length === 0
    ? (loaded.refused.length > 0 ? refusedLine(loaded.refused.map((r) => r.why)) : MEDIA_FAILED_LINE)
    : !canReadImages(deps.llm) ? MEDIA_NO_MODEL_LINE : null;
  if (line) await deps.send(userId, 'reply', line);
}

// ---- who may come in (task 8.2) ------------------------------------------------------------------------------------------------------

/**
 * What happens to a text from `phone` on a real app, decided BEFORE the replay check, the rate limit and the brain:
 *  - 'brain'          read it as today;
 *  - 'signup_line'    no account: at most one short line a day with the sign-up address, nothing else (no account is made);
 *  - 'waitlist_line'  the beta is on and this is not a founder: at most one short line a day with the waitlist address, nothing else;
 *  - 'ignore'         nothing at all (an empty 200), as an unlisted number is today;
 *  - 'holding'        WAITLIST_MODE=1 (task 8.9): the holding path only (waitlist/holding.ts), for every number, never the brain.
 */
export type InboundDoor = 'brain' | 'signup_line' | 'waitlist_line' | 'ignore' | 'holding';

const E164 = /^\+\d{8,15}$/;

/** The app's allow-list (ALLOWED_WHATSAPP_NUMBERS or ALLOWED_IMESSAGE_NUMBERS; `*` opens it, transport/trust.ts). */
export function appAllowList(env: FounderEnv, app: 'whatsapp' | 'imessage'): AllowList {
  return app === 'imessage' ? imessageAllowList(env) : allowList(env);
}

/** Is the number written in the app's list by hand (not only let in by `*`)? Those are the owner's own picks and skip the beta gate. */
export function listedByHand(list: AllowList, phone: string): boolean {
  return list.indexOf(phone) >= 0;
}

/**
 * May this person in through the OPEN allow-list (`*`) right now? From LAUNCH_DATE on, anyone. While the beta is on (billing/founders.ts
 * betaOpen), only a founder: a paid-waitlist buyer matched EXACTLY by phone (by email only if FOUNDER_MATCH_BY_EMAIL), or someone with
 * `paidAt` only (isFounder).
 * Assumption F: a buyer is let in the moment they sign up or text in; Stash never messages them first.
 * FAIL-SAFE: unsure (no list, a read error keeps the last list, an odd LAUNCH_DATE keeps the beta on) means not a founder unless matched.
 */
export function openDoorLetsIn(env: FounderEnv, now: Date, who: FounderProfile): boolean {
  if (!betaOpen(now, env)) return true;
  return isFounder(who, founderList(env, now.getTime()));
}

/**
 * The door for one inbound text. With the app's list unset or a plain list of numbers this is exactly today's rule (listed: the brain;
 * not listed: ignored). Only `*` adds the two one-line answers, and only a number that is not listed by hand meets the beta gate.
 * A person who has texted STOP is never sent a line (their texts go to the brain only when they are let in, which handles START).
 * FAIL-SAFE: a number that is not a whole E.164 number is ignored; when unsure, nothing is created and nothing is sent.
 */
export function admitInbound(o: { env: FounderEnv; store: Store; now: Date; app: 'whatsapp' | 'imessage'; phone: string; text?: string }): InboundDoor {
  if (!E164.test(o.phone)) return 'ignore';
  // Task 8.9: in waitlist holding mode every whole number gets the same treatment, buyer or not, listed or not (the reply never shows
  // whether a number is on the waitlist). FAIL-SAFE: nothing reaches the brain; holding.ts sends at most one line per number, ever.
  if (waitlistMode(o.env)) return 'holding';
  const list = appAllowList(o.env, o.app);
  if (listedByHand(list, o.phone)) return 'brain';
  if (!list.all) return 'ignore';
  const account = o.store.findByPhone(o.phone);
  if (account) {
    if (allowListAdmits(o.env, list, o.phone, account.profile, o.now)) return 'brain';
    // STOP, START after a STOP, "delete my data" and its confirmation ALWAYS reach the brain from an existing account, let in or not:
    // opting out must never be swallowed (the brain records it; the sender lets only its 'optout' answer through to a number not let in).
    if (o.text !== undefined && isOptOutInput(account, o.text)) return 'brain';
    return account.profile.stopped ? 'ignore' : 'waitlist_line';
  }
  return openDoorLetsIn(o.env, o.now, { phone: o.phone }) ? 'signup_line' : 'waitlist_line';
}

/** A sign-up or waitlist address from env: an absolute http(s) URL, or null (FAIL-SAFE: no address = the line is not sent). */
function pageUrl(raw: string | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch { return null; }
}

/** SIGNUP_PAGE_URL: the public sign-up form (the marketing site). Unset = a number with no account gets no line at all. */
export function signupPageUrl(env: FounderEnv): string | null {
  return pageUrl(env.SIGNUP_PAGE_URL);
}

/**
 * WAITLIST_PAGE_URL, else this server's own /waitlist page under PUBLIC_BASE_URL; null when neither is set. Production readiness R5-6:
 * the own page only while it exists (WAITLIST_CHECKOUT_ENABLED=1); off, no text ever points at it (null: the line is not sent).
 */
export function waitlistPageUrl(env: FounderEnv): string | null {
  const own = env.PUBLIC_BASE_URL?.trim() && waitlistCheckoutOn(env) ? `${env.PUBLIC_BASE_URL.trim().replace(/\/+$/, '')}/waitlist` : undefined;
  return pageUrl(env.WAITLIST_PAGE_URL) ?? pageUrl(own);
}

/**
 * The one line for a door, or null when nothing should go. A user's sentence decides nothing here except one thing, and the safe
 * direction is silence: a STOP or "delete my data" text from someone without access gets no line at all.
 */
export function doorLine(env: FounderEnv, door: InboundDoor, text: string): string | null {
  if (door !== 'signup_line' && door !== 'waitlist_line') return null;
  if (isStopText(text) || isDeleteAskText(text)) return null;
  const url = door === 'signup_line' ? signupPageUrl(env) : waitlistPageUrl(env);
  if (!url) return null;
  if (door === 'signup_line') return payWithStashOn(env) && readPayWith(text) ? `${signUpFirst(url)}\n${PAY_LINK_AFTER_SIGNUP}` : signUpFirst(url);
  return waitlistFirst(url);
}
