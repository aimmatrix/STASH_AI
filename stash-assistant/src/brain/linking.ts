// Linking a real bank inside the chat (the launch flow):
//
//   website sign-up -> intro (what Stash does) -> country (from the phone number, correctable)
//   -> link -> the bank approves -> "approved" notification -> reading
//   -> (REQUESTS_ENABLED=1) the payment profile: the bank's own account offered, or the details asked for
//   -> digest + "saving for something?" -> (goal) -> weekly budget
//   -> subscriptions with dates + "reminders?" -> first clarifying question -> done
//   (CORE_THREE_ENABLED=1, owner decision 23 Nov 2026: after the bank is read (and the payment profile) ONE first-look message, the last
//   month and the week together, and sign-up is done: no goal question, no subscriptions list, and the first clarifying question waits in
//   the queue for a later message; a short week asks "Is there money I'm missing?" inside that message. sendCoreFirstLook.)
//
// Each step waits for their reply, so it reads as a conversation, never a burst: at most TWO messages from Stash in a row before
// they can reply, each at most two short sentences (test/onboardingTrim.spec.ts holds the measure).
// Every figure comes from the engine; copy/linking.ts holds the words.
import type { BankSync, Channel, CountryCode, Deps, IsoDay, Obligation, OutboundKind, Pence, Profile, SendOptions, Txn, UserState } from '../types';
import { yesNoWords } from './replyRead';
import * as copy from '../copy/messages';
import * as lc from '../copy/linking';
import { longDay } from '../copy/billing';
import { founderIntro } from '../billing/founders';
import { bankStateFrom, credentialDropped } from '../bank/state';
import { banksOf, multiBankOn, newBankId } from '../bank/banks';
import { mergeFetched } from '../bank/sync';
import { COUNTRIES, parseCountryReply, signupCountry, syncTimeZone, timeZoneFor } from '../bank/countries';
import type { LinkedBank } from '../bank/types';
import { categoriseWithLibrary } from '../engine/categoryLibrary';
import { nextQuestion } from '../engine/questions';
import { occurrencesBetween } from '../engine/week';
import { addDays, toLocalIsoDay } from '../clock';
import { withCurrency } from '../money';
import { newUserState, normalisePhone } from '../store/store';
import { refresh } from './context';
import { peopleQuestion, peopleQuestionAsked } from './peopleMoney';
import { optionLines, singleQuestionMark } from '../copy/format';
import { maskUserId } from '../log';
import { track } from '../analytics';
import { revokeLinked, stillThere } from './stop';
import { bankRequiredRelinkText, reapproving } from './bankRequired';
import {
  BILLING_TOKEN_TTL_MS, LINK_TTL_MS, PAY_TOKEN_MIN_LIFE_MS, PAY_TOKEN_TTL_MS, RELINK_MIN_LIFE_MS, RELINK_TTL_MS, cleanToken, newToken, tokenLive, tokenNeedsRenewal,
} from './identity';
import { amountOf, cleanGoalName, normaliseText, parseRules } from './rules';
import { homeQuestionFor } from './homeTurn';
import { firstNameOf } from './prompt';
import { markFlowAsked } from './lastThing';
import { signupPayeeAsk } from './payeeTurn';
import { startTrialAtLink } from './trial';
import { coreThreeOn, goalPlanOn, notifyPrefsOn, safeToSpendOn } from '../features';
import { invite as goalInvite } from '../copy/goalPlan';
import { CHOOSE_AT_SIGNUP } from '../copy/notify';
import * as stsCopy from '../copy/safeToSpend';
import { comingUp, nextPay, weekByBalance, weekSoFar } from './safeToSpend';

/** How many clarifying questions the first chat may ask, one per answer (same as onboard.ts). */
const FIRST_QUESTIONS = 3;
export { LINK_TTL_MS, newToken };

/** `o.threadMask` (round 6 X item 8): words the person gets that the thread keeps masked, carried by this one message. */
export type Say = (kind: OutboundKind, text: string, o?: Pick<SendOptions, 'threadMask'>) => Promise<void>;

function base(deps: Deps): string {
  return (deps.baseUrl ?? 'http://localhost:4400').replace(/\/+$/, '');
}

export function linkUrl(deps: Deps, token: string): string {
  return `${base(deps)}/link/${token}`;
}

/**
 * The pay link for a text. The token it carries always has at least PAY_TOKEN_MIN_LIFE_MS left: when the one on the user is
 * missing, expired or nearly so, a new one is made (the old page stops working) and saved. The page itself refuses an expired one.
 */
export function payUrl(deps: Deps, state: UserState): string {
  return `${base(deps)}/pay/${liveToken(deps, state)}`;
}

/**
 * The link in a billing text (task 5.2): /billing/<token> opens a fresh Stripe portal session when it is tapped (server/linkRoutes.ts).
 * Hardening D1 (SRV-1): it has its own token, never the pay token: a new one each time this is called (the older link stops working),
 * good for BILLING_TOKEN_TTL_MS and used once. After that the page says to text BILLING, which answers with a portal link of its own.
 */
export function billingUrl(deps: Deps, state: UserState): string {
  const p = state.profile;
  p.billingToken = newToken();
  p.billingTokenAt = deps.clock.now().toISOString();
  if (deps.store.get(p.userId) === state) deps.store.put(state);
  return `${base(deps)}/billing/${p.billingToken}`;
}

/** Hardening D1 (SRV-1): the user whose billing-portal link this is: an exact match on a billing token made in the last BILLING_TOKEN_TTL_MS. */
export function findByBillingToken(deps: Deps, token: string): UserState | undefined {
  const t = cleanToken(token);
  if (!t) return undefined;
  const now = deps.clock.now();
  return deps.store.list().find((u) => u.profile.billingToken === t && tokenLive(u.profile.billingTokenAt, BILLING_TOKEN_TTL_MS, now));
}

function liveToken(deps: Deps, state: UserState): string {
  const now = deps.clock.now();
  const p = state.profile;
  if (!p.payToken || tokenNeedsRenewal(p.payTokenAt, PAY_TOKEN_TTL_MS, PAY_TOKEN_MIN_LIFE_MS, now)) {
    p.payToken = newToken();
    p.payTokenAt = now.toISOString();
    if (deps.store.get(p.userId) === state) deps.store.put(state);
  }
  return p.payToken;
}

/** The user whose bank-link page this is: an exact match on a token that has not expired (LINK_TTL_MS). */
export function findByLinkToken(deps: Deps, token: string): UserState | undefined {
  const t = cleanToken(token);
  if (!t) return undefined;
  const now = deps.clock.now();
  return deps.store.list().find((u) => u.onboarding?.linkToken === t && tokenLive(u.onboarding.linkTokenAt, LINK_TTL_MS, now));
}

/** Has this user's link page gone stale (so a text from them should get a new one)? */
export function linkExpired(state: UserState, now: Date): boolean {
  const ob = state.onboarding;
  return !ob || !tokenLive(ob.linkTokenAt, LINK_TTL_MS, now);
}

/**
 * The link in the one re-link text (/link/<token>): valid until it is used or RELINK_TTL_MS passes. Making the text
 * replaces a token that is expired or nearly so, so the link in it always works.
 */
export function relinkUrl(deps: Deps, state: UserState, bank: BankSync | undefined = state.bank): string {
  if (bank) {
    const now = deps.clock.now();
    if (!bank.relinkToken || tokenNeedsRenewal(bank.relinkTokenAt, RELINK_TTL_MS, RELINK_MIN_LIFE_MS, now)) {
      bank.relinkToken = newToken();
      bank.relinkTokenAt = now.toISOString();
      bank.relinkMeta = undefined;
    }
  }
  return linkUrl(deps, bank?.relinkToken ?? '');
}

/** The one re-link text: the bank link ended, or (linked before live sync existed) link once more. */
export function relinkMessage(deps: Deps, state: UserState, bank: BankSync | undefined = state.bank): string {
  const url = relinkUrl(deps, state, bank);
  // Run 8 task 18.1 (BANK_REQUIRED=1 only; unset, null and the text is as before): the grace line, the locked line, or the re-approval ask.
  const required = bankRequiredRelinkText(state, deps.clock.now(), url, process.env, bank);
  if (required) return required;
  return bank?.relinkReason === 'upgrade' ? lc.relinkUpgrade(url) : lc.relinkAsk(url);
}

/**
 * Run 9 task 21.1: the bank record a re-link link belongs to. With MULTI_BANK_ENABLED unset that is state.bank (as before); with it, any
 * of their banks whose consent ended (or whose re-approval was asked) and whose live token this is.
 */
export function bankByRelinkToken(state: UserState, token: string, now: Date): BankSync | undefined {
  const t = cleanToken(token);
  if (!t) return undefined;
  const candidates = multiBankOn() ? banksOf(state) : state.bank ? [state.bank] : [];
  return candidates.find((b) => (b.status === 'needs_relink' || reapproving(b)) && b.relinkToken === t && tokenLive(b.relinkTokenAt, RELINK_TTL_MS, now));
}

/**
 * Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the "add a bank" link page (/link/<token>). A fresh token every time it is asked for
 * (the older page stops working), valid for LINK_TTL_MS and used once (server/linkRoutes.ts claims it before the bank is asked).
 */
export function addBankUrl(deps: Deps, state: UserState): string {
  state.addBank = { token: newToken(), at: deps.clock.now().toISOString() };
  return linkUrl(deps, state.addBank.token);
}

/** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the user whose "add a bank" page this is (an exact match, not expired). */
export function findByAddToken(deps: Deps, token: string): UserState | undefined {
  if (!multiBankOn()) return undefined;
  const t = cleanToken(token);
  if (!t) return undefined;
  const now = deps.clock.now();
  return deps.store.list().find((u) => u.addBank?.token === t && tokenLive(u.addBank.at, LINK_TTL_MS, now));
}

/** The user whose bank consent ended and whose re-link link this is (an exact match, not expired). */
export function findByRelinkToken(deps: Deps, token: string): UserState | undefined {
  const t = cleanToken(token);
  if (!t) return undefined;
  const now = deps.clock.now();
  // Run 8 task 18.1: with BANK_REQUIRED=1 also a re-approval asked before the provider's end date, on a link that still works.
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): any of their banks (bankByRelinkToken); unset, state.bank as before.
  if (multiBankOn()) return deps.store.list().find((u) => bankByRelinkToken(u, t, now) !== undefined);
  return deps.store.list().find((u) => (u.bank?.status === 'needs_relink' || reapproving(u.bank)) && u.bank!.relinkToken === t && tokenLive(u.bank!.relinkTokenAt, RELINK_TTL_MS, now));
}

/**
 * The user behind a pay token: an exact match. The pay PAGE needs a token that has not expired; the Stripe webhook (already
 * signed by Stripe) passes `anyAge`, because a customer who opened the page in time may finish paying after it.
 */
export function findByPayToken(deps: Deps, token: string, o: { anyAge?: boolean } = {}): UserState | undefined {
  const t = cleanToken(token);
  if (!t) return undefined;
  const now = deps.clock.now();
  return deps.store.list().find((u) => u.profile.payToken === t && (o.anyAge === true || tokenLive(u.profile.payTokenAt, PAY_TOKEN_TTL_MS, now)));
}

/**
 * Who a signed Stripe subscription event is for. Stripe has vouched for it, so the token's age does not matter; a token that was
 * replaced since the Checkout session was opened falls back to the user id Stash put in the session's client_reference_id.
 */
export function findPayer(deps: Deps, token: string, userId?: string): UserState | undefined {
  return findByPayToken(deps, token, { anyAge: true }) ?? (userId ? deps.store.get(userId) : undefined);
}

/** True while the user is still linking (the rest of Stash waits until they're done). */
export function isLinking(state: UserState): boolean {
  return !!state.onboarding && state.onboarding.step !== 'done';
}

function freshToken(state: UserState, now: Date): string {
  const ob = state.onboarding!;
  ob.linkToken = newToken();
  ob.linkTokenAt = now.toISOString();
  ob.linkMeta = undefined;
  return ob.linkToken;
}

function setCountry(state: UserState, country: CountryCode): void {
  state.profile.country = country;
  state.profile.currency = COUNTRIES[country].currency;
  syncTimeZone(state.profile);
  state.onboarding!.country = country;
}

// ---------------------------------------------------------------------------
// Sign-up: intro + link (or the country question)
// ---------------------------------------------------------------------------

export async function startBankOnboarding(
  deps: Deps,
  i: {
    name: string; phone: string; email: string; channel?: Channel;
    sendToWhatsApp?: boolean; sendToIMessage?: boolean; lastIMessageAt?: string; lastInboundAt?: string;
    userId: string;
  },
): Promise<{ userId: string }> {
  const { store, clock } = deps;
  const now = clock.now();
  const nowIso = now.toISOString();
  const phone = normalisePhone(i.phone);
  const country = signupCountry(phone);

  // A number that already has an account never reaches here (onboardUser answers a known number first), and this never
  // removes anyone: the id is new, so there is nothing to replace.
  if (store.get(i.userId)) throw new Error('That user id is already in use.');
  const profile: Profile = {
    userId: i.userId, name: i.name, phone, email: i.email, personaId: 'bank', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: nowIso, joinedAt: nowIso,
    trialEndsAt: new Date(now.getTime() + lc.trialDays() * 86_400_000).toISOString(),
    payToken: newToken(),
    payTokenAt: nowIso,
  };
  const state = newUserState(profile, []);
  state.flags.sendToWhatsApp = i.sendToWhatsApp ?? false;
  if (i.channel) state.flags.channel = i.channel;
  if (i.sendToIMessage !== undefined) state.flags.sendToIMessage = i.sendToIMessage;
  if (i.lastIMessageAt) state.flags.lastIMessageAt = i.lastIMessageAt;
  if (i.lastInboundAt) state.flags.lastInboundAt = i.lastInboundAt;
  state.onboarding = { step: country ? 'link' : 'country', linkToken: newToken(), linkTokenAt: nowIso, linkAttempts: 0 };
  if (country) setCountry(state, country);
  store.put(state);
  track(deps, state, 'signed_up', { flow: 'bank' }, 'signed_up');

  await withCurrency(profile.currency, async () => {
    // A founder is free for months, not 7 days: their first message says so (no date in the beta). Everyone else: the free-week line.
    const founder = founderIntro(profile);
    await deps.send(i.userId, 'intro', lc.intro(firstNameOf(profile.name), founder ? { until: founder.endDay ? longDay(founder.endDay) : null } : undefined, { country }));
    if (country) await deps.send(i.userId, 'link', lc.linkAsk(country, linkUrl(deps, state.onboarding!.linkToken), true));
    else await deps.send(i.userId, 'link', lc.askCountry());
  });
  store.put(state);
  return { userId: i.userId };
}

// ---------------------------------------------------------------------------
// Replies while linking
// ---------------------------------------------------------------------------

const SKIP = /^(?:skip|no|nope|nah|not really|not right now|not now|nothing|none|no thanks|maybe later|later|not yet|n)$/;
const YES = /^(?:yes|y|yeah|yep|yup|sure|ok|okay|please|yes please|go on|1)$/;
const NO = /^(?:no|n|nope|nah|no thanks|no thank you|not now|2)$/;
/** Hardening C9 (UX-16): the reminders question also takes these as a no. */
const REMIND_LATER = /^(?:skip|skip it|later|maybe later|not now|not yet|not right now|stop asking|no reminders|none)$/;
/** Hardening C9 (UX-2): help at the link step. */
const LINK_HELP_RE = /^(?:help|info|what is this|whats this|what's this|what is stash|how does this work|how does it work|what do i do|what now|menu|\?)$/;
/** Hardening C9 (UX-2): safety at the link step ("is this safe", "is it secure", "can you take my money"). */
const LINK_SAFE_RE = /\b(?:safe|secure|security|scam|trust|legit|take my money|move my money|steal|see my password|my password|my login)\b/;
/** Hardening C9: how long reading the bank may take before the reply says it is slow. */
export const READING_SLOW_MS = 2 * 60 * 1000;
/** Production readiness (R7-2): past this the reading job is taken as dead (it takes seconds) and its missing part is sent instead. */
export const READING_STUCK_MS = 10 * 60 * 1000;

export interface LinkingHooks {
  say: Say;
  /** Starts the router's goal flow with what they told us. */
  startGoal(seed: { name?: string; target?: Pence; targetDate?: IsoDay }): Promise<void>;
}

/**
 * What a text at the link step is about, by rule (no model: nothing is known about them yet and nothing they write is kept). Null: none
 * of these, so the plain nudge. Order matters: trouble with the link first (it gets a new one), then a claim it is done, then the
 * questions people ask before they trust a bank link, then any question about their money.
 */
export type LinkStepKind = 'trouble' | 'done' | 'no_rush' | 'why' | 'banks' | 'how' | 'question' | 'hello';
const LINK_TROUBLE_RE = /\b(?:(?:doesn'?t|does not|didn'?t|did not|isn'?t|is not|not|won'?t|wont|will not|can'?t|cant|cannot|couldn'?t) (?:work|working|open|opening|load|loading|go through|find)|not there|broken|error|failed|fails|expired|stuck|crash(?:ed|es)?|blank page|nothing happens|went wrong|timed out)\b/;
const LINK_DONE_RE = /^(?:(?:ok |okay |all )?done|(?:i(?:'ve| have)? |just |i just )?(?:linked|connected|added|approved|did|done)(?: it| that| my bank| the bank)?(?: now| already)?|it'?s (?:linked|connected|done)|sorted|finished)$/;
const LINK_NO_RUSH_RE = /\b(?:don'?t want|do not want|dont wanna|not comfortable|no thanks|no thank you|rather not|not sure about|do i have to|have to link|must i|without (?:a |my |linking ))\b/;
/** Putting it off, in a short text only ("maybe later", "i'll do it tomorrow"): in a longer one "tomorrow" is part of a question. */
const LINK_LATER_RE = /\b(?:later|not now|not yet|maybe|another time|tomorrow|tonight|busy|in a bit|in a minute|soon)\b/;
const LINK_WHY_RE = /\b(?:why|what for|what (?:do|will|can|would) you (?:see|do|need|use|read|know)|what(?:'s| is| does) (?:this|stash|it)(?: for| do)?|who are you|what are you|what can you do)\b/;
const LINK_BANKS_RE = /\b(?:(?:which|what) banks?|my bank|bank with|banks? (?:do|does|are|is)|support|work with|monzo|barclays|hsbc|lloyds|natwest|nat west|santander|starling|revolut|halifax|nationwide|tsb|chase|first direct|metro|co-?op(?:erative)?|rbs|virgin money|wise|tide)\b/;
const LINK_HOW_RE = /\b(?:how (?:do|can|to|does|long)|what (?:do i|should i|now|next)|where(?:'s| is) (?:the|my) link|which link|what link)\b/;
const LINK_HELLO_RE = /^(?:hi+|hey+|hello+|hiya|heya|yo|sup|morning|good (?:morning|afternoon|evening)|salam|salaam|assalamu? alaikum|hi stash|hey stash|hello stash|hi there|hello there|hey there|start)$/;
const LINK_QUESTION_RE = /\b(?:subscriptions?|subs|balance|spend|spent|spending|afford|bills?|budget|request|split|owe|owes|money|save|saving|savings|how much|left|week|month|today|account|income|salary|wages|recap|due|coming out|going out|direct debits?|rent|payday|transactions?)\b/;
export function linkStepAnswer(norm: string): LinkStepKind | null {
  const t = norm.replace(/[?!.]+$/, '').trim();
  if (!t) return null;
  if (LINK_TROUBLE_RE.test(t)) return 'trouble';
  if (LINK_DONE_RE.test(t)) return 'done';
  if (LINK_NO_RUSH_RE.test(t) || (t.split(' ').length <= 6 && LINK_LATER_RE.test(t) && !/^(?:what|whats|what's|when|how|who|which|is|are|do|does|can|will)\b/.test(t))) return 'no_rush';
  if (LINK_HOW_RE.test(t) && /\b(?:link|bank|connect|start|do i|should i|now|next|long)\b/.test(t)) return 'how';
  if (LINK_WHY_RE.test(t)) return 'why';
  if (LINK_BANKS_RE.test(t)) return 'banks';
  if (LINK_HELLO_RE.test(t)) return 'hello';
  // A send ("send £20 to jay") is left to the plain nudge: whether Stash can send at all depends on their bank, not known yet.
  if (!/^(?:send|pay|transfer)\b/.test(t) && LINK_QUESTION_RE.test(t)) return 'question';
  return null;
}
const LINK_STEP_WORDS: Record<Exclude<LinkStepKind, 'trouble' | 'hello'>, string> = {
  done: lc.LINK_NOT_SEEN, no_rush: lc.LINK_NO_RUSH, why: lc.LINK_WHY, banks: lc.LINK_BANKS, how: lc.LINK_HOW, question: lc.LINK_QUESTION,
};
/** After this many Stash messages since the link itself, "the link above" is a scroll away: the link goes again with the answer. */
const LINK_ABOVE_MAX = 2;
/** How many messages Stash has sent since the last one that carried the bank link. */
function repliesSinceLink(state: UserState): number {
  let n = 0;
  for (let i = state.outbox.length - 1; i >= 0; i--) {
    if (state.outbox[i].text.includes('/link/')) return n;
    n++;
  }
  return n;
}

/** Handles a reply during linking. False = not for this step (the router takes it). */
export async function linkingReply(deps: Deps, state: UserState, raw: string, now: Date, h: LinkingHooks): Promise<boolean> {
  const ob = state.onboarding;
  if (!ob || ob.step === 'done' || ob.step === 'goal_flow') return false;
  const norm = normaliseText(raw);

  switch (ob.step) {
    case 'country': {
      const picked = parseCountryReply(raw);
      // Production readiness (R7-10): an answer that is none of the choices (another country) is told once that only these countries
      // work for now, with how to answer or leave; after that the plain question again.
      if (!picked) {
        const told = state.outbox.some((m) => m.text === lc.countryNotYet());
        await h.say('link', told ? lc.askCountry() : lc.countryNotYet());
        return true;
      }
      setCountry(state, picked);
      ob.step = 'link';
      const url = linkUrl(deps, freshToken(state, now));
      await withCurrency(state.profile.currency, () => h.say('link', lc.linkAsk(picked, url, false)));
      return true;
    }
    case 'link': {
      const picked = parseCountryReply(raw);
      if (picked && picked !== ob.country) {
        setCountry(state, picked);
        await withCurrency(state.profile.currency, () => h.say('link', lc.linkSwitched(picked, linkUrl(deps, freshToken(state, now)))));
        return true;
      }
      // LINK_TTL_MS is real: once the link has expired, ANY text from them gets a new one (the old page refuses).
      if (linkExpired(state, now) || /^(?:link|new link|send (?:it|the link) again|resend|again)$/.test(norm)) {
        await h.say('link', lc.linkAsk(ob.country ?? 'GB', linkUrl(deps, freshToken(state, now)), false));
        return true;
      }
      // Hardening C9 (UX-2): help and safety get a straight answer here, not the same nudge every time.
      if (norm && LINK_HELP_RE.test(norm.replace(/[?!.]+$/, '').trim() || '?')) { await h.say('reply', lc.LINK_HELP); return true; }
      if (LINK_SAFE_RE.test(norm)) { await h.say('reply', lc.LINK_SAFE); return true; }
      // 3 Dec 2026: what they asked gets its own answer (linkStepAnswer), then the next step: "the link above", or the link itself
      // once other messages sit between it and them. The SAME link (never a new token here: they may be half way through it at
      // their bank); only "it doesn't work" makes a new one, as LINK does.
      const kind = linkStepAnswer(norm);
      if (kind === 'trouble') { await h.say('link', lc.linkTrouble(linkUrl(deps, freshToken(state, now)))); return true; }
      const body = kind === 'hello' ? lc.linkHello(firstNameOf(state.profile.name)) : kind ? LINK_STEP_WORDS[kind] : null;
      const far = repliesSinceLink(state) >= LINK_ABOVE_MAX && !!ob.linkToken;
      if (!body && !far) { await h.say('reply', lc.linkNudge()); return true; }
      const tail = far ? lc.linkTailAgain(linkUrl(deps, ob.linkToken!)) : lc.LINK_TAIL_ABOVE;
      await h.say(far ? 'link' : 'reply', body ? `${body}\n\n${tail}` : tail);
      return true;
    }
    case 'reading': {
      // Hardening C9 (UX-2): reading that is taking long says so, once it has been READING_SLOW_MS.
      const since = ob.linkedAt ? now.getTime() - Date.parse(ob.linkedAt) : 0;
      // Production readiness (R7-2): past READING_STUCK_MS the job that reads the bank has died (a restart, a throw): the bank is linked,
      // so the part it never sent (the payment profile, or the first look) is sent now, never the same nudge for ever.
      if (since > READING_STUCK_MS) { await withCurrency(state.profile.currency, () => finishReading(state, now, h.say, deps)); return true; }
      await h.say('reply', since > READING_SLOW_MS ? lc.READING_SLOW : lc.readingNudge());
      return true;
    }
    case 'goal': {
      if (SKIP.test(norm)) {
        // No separate "no problem" text: the budget follows at once, and a turn is never more than two messages (test/onboardingTrim.spec.ts).
        await continueAfterGoal(deps, state, now, h.say);
        return true;
      }
      // Hardening C9 (UX-3): only goal-like text starts a goal ("£400 for a holiday", "a new car", "save for Italy"). A question, help, a
      // command or a spend is answered as itself (the router), and the goal question is offered again after it (router.ts routeAll).
      const today = toLocalIsoDay(now, timeZoneFor(state.profile));
      if (!goalLike(raw, today)) return false;
      ob.step = 'goal_flow';
      // "£400 for a holiday by March" reads as a goal once it starts with "save".
      let rr = parseRules(raw, { today });
      if (rr.intent.type !== 'set_goal') rr = parseRules(`save ${raw}`, { today });
      if (rr.intent.type === 'set_goal') {
        await h.startGoal({ name: rr.intent.name, target: rr.intent.target, targetDate: rr.intent.targetDate });
      } else {
        const name = cleanGoalName(raw);
        await h.startGoal({ name: name || undefined, target: amountOf(raw) ?? undefined });
      }
      return true;
    }
    case 'reminders': {
      // (Merge M6, MR3a finding 10: read by the one reader on the raw text, replyRead.ts yesNoWords: "yes 👎", "yes.." are asked again.)
      const yn = yesNoWords(raw, norm.replace(/[.!]+$/, ''), YES, NO);
      if (yn === 'yes') {
        state.flags.subReminders = true;
        await h.say('reply', lc.remindersOn());
      } else if (yn === 'no' || (yn === null && REMIND_LATER.test(norm.replace(/[.!]+$/, '')))) {
        state.flags.subReminders = false;
        await h.say('reply', lc.remindersOff());
      } else {
        await h.say('reply', lc.remindersAgain());
        return true;
      }
      await finishOnboarding(state, now, h.say);
      return true;
    }
  }
  return false;
}

/**
 * Hardening C9 (UX-3): text that can be a goal at the sign-up goal question: a goal sentence the rules read, an amount (not a spend), or a
 * short name (four words at most) that is not a question, a greeting, help or a command.
 */
export function goalLike(raw: string, today: IsoDay): boolean {
  const t = normaliseText(raw).replace(/[.!]+$/, '').trim();
  if (!t || t.includes('?') || /\b(?:spent|bought|paid)\b/.test(t)) return false;
  if (/^(?:hi|hiya|hello|hey|thanks|thank you|cheers|ok|okay|yes|yeah|help|menu|info|what|whats|how|why|when|where|who|which|can|could|should|is|are|do|does|did|will|stop|cancel|undo|delete|remove|show|tell|split|send|pay|link|pause|resume)\b/.test(t)) return false;
  const rr = parseRules(raw, { today });
  if (rr.intent.type === 'set_goal') return true;
  if (rr.confidence >= 0.85 && rr.intent.type !== 'unknown' && rr.intent.type !== 'answer' && rr.intent.type !== 'log_spend') return false; // help, status, pause...
  // ("£400 for a holiday by March" reads as a goal once it starts with "save", as the step always read it.)
  if (amountOf(raw) !== null) return parseRules(`save ${raw}`, { today }).intent.type === 'set_goal' || rr.intent.type !== 'log_spend';
  return t.split(' ').length <= 4;
}

/** "reminders on/off" at any time after linking. */
export async function reminderToggle(state: UserState, raw: string, say: Say): Promise<boolean> {
  const norm = normaliseText(raw);
  const on = /^(?:(?:sub(?:scription)?s? )?reminders? on|remind me|turn (?:on )?reminders(?: on)?)$/.test(norm);
  // Hardening round 3 (rig T4 LEAVE-T5): "stop the reminders", "turn off my reminders", "no more reminders please" too.
  const off = /^(?:please )?(?:(?:sub(?:scription)?s? )?reminders? off|(?:stop|cancel|end|disable|turn off|switch off|mute) (?:the |my |all |all the |all my |these |those |your )?(?:sub(?:scription)? )?reminders?(?: off)?|no more (?:sub(?:scription)? )?reminders?|turn (?:the |my )?reminders off|(?:stop|quit) (?:sending|texting) (?:me )?(?:the |my )?reminders?)(?: please| pls| thanks)?$/.test(norm);
  if (!on && !off) return false;
  state.flags.subReminders = on;
  await say('reply', on ? lc.remindersOn() : lc.remindersOff());
  return true;
}

/** After the goal (set or skipped): the weekly budget, then subscriptions and the reminder question. */
export async function continueAfterGoal(deps: Deps, state: UserState, now: Date, say: Say): Promise<void> {
  const ob = state.onboarding;
  if (!ob) return;
  // A goal started in this chat and then called off (the router leaves no text of its own for it while linking): the budget says so.
  const goalDropped = ob.step === 'goal_flow' && !state.goals.some((g) => g.status === 'active');
  await withCurrency(state.profile.currency, async () => {
    const snap = refresh(state, now);
    await say('budget', lc.budget({ plan: snap.plan, allowanceToday: snap.day.allowanceToday, goals: state.goals, goalDropped }));
    track(deps, state, 'first_budget_sent', {}, 'first_budget_sent'); // once per person: a later budget is not their first
    const subs = lc.subscriptions(snap.analysis, snap.today);
    if (subs) {
      ob.step = 'reminders';
      await say('subscriptions', subs);
    } else {
      await finishOnboarding(state, now, say);
    }
  });
}

/**
 * Done linking: the first clarifying question (if any). The "each Sunday... text me anytime" text that used to go first is part of the
 * intro now, so a turn that ends here is the reminder answer plus this question: two messages, never three.
 */
async function finishOnboarding(state: UserState, now: Date, say: Say): Promise<void> {
  state.onboarding!.step = 'done';
  const queued = state.questions.filter((q) => q.status === 'queued');
  const total = Math.min(FIRST_QUESTIONS, queued.length);
  // PLAN.md section 2 ("The week"): the budget message has just said the week is nothing because bills and goals come to more than Stash can see:
  // "is there money I'm missing?" is the first question (one at a time; the others follow its answer).
  const short = !!refresh(state, now).plan.shortfall;
  // PEOPLE_MONEY_ENABLED=1: the question about the money people send goes first, in place of the shortfall question.
  const people = peopleQuestion(state);
  if (short && !people) {
    await say('question', copy.shortfallQuestion());
    state.flow = { type: 'shortfall', at: now.toISOString() };
    markFlowAsked(state); // (fix round 2: asked just now, by the message above)
    state.flags.onboardingQuestionsAsked = 1;
    return;
  }
  const first = people ?? nextQuestion(state.questions);
  if (first) {
    await say('question', copy.question(first, 1, total));
    first.status = 'asked';
    first.askedAt = now.toISOString();
    state.flags.onboardingQuestionsAsked = 1;
    return;
  }
  // Owner request, 17 Nov 2026 (HOME_COUNTRY_ENABLED=1 and SEARCH_ENABLED=1 only; otherwise null and the turn ends as before): with no
  // other question in this turn, the one question about where they live takes the free slot (still two messages at most: the answer
  // or budget before it, then this). Asked once ever; otherwise it rides the first search result (brain/findTurn.ts).
  const home = homeQuestionFor(state, now);
  if (home) await say('question', home);
}

// ---------------------------------------------------------------------------
// The bank came back
// ---------------------------------------------------------------------------

/**
 * The provider sent the user back with their bank linked: the approval
 * notification, then (after categorising) the digest and the goal question.
 */
export async function completeLink(deps: Deps, state: UserState, linked: LinkedBank, o: { personaId?: string } = {}): Promise<void> {
  const ob = state.onboarding;
  if (!ob) return;
  // A link that was already used (or is being finished) can never attach a second bank: only a user still at the link step takes one.
  if (ob.step !== 'link' && ob.step !== 'country') return;
  const now = deps.clock.now();
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const userId = state.profile.userId;
  // Deleted (or replaced) while the bank page was open, or they texted STOP (task 5.1): nothing is attached, saved or sent, and the consent
  // the bank just gave is ended at the provider (best effort). `state` is the record read before the bank was asked; saving it would
  // bring a deleted person back with their email and a sealed bank credential. After a STOP they link again from the chat after START.
  // FAIL-SAFE: a bank joined to someone who is gone or opted out is worse than one more link.
  if (!stillThere(deps, state) || state.profile.stopped) {
    await revokeLinked(deps, linked, userId);
    return;
  }
  const say: Say = async (kind, text, o) => { await deps.send(userId, kind, text, o); };
  // A real bank (not the demo): keep what the daily sync needs, with the credential sealed (bank/state.ts).
  const bank = bankStateFrom(linked, { vault: deps.bank?.vault, userId, today, now, log: deps.log });
  // Production readiness (R6-2, second lock): the bank gave a key that could not be stored. Such a link could never be read again or
  // ended, so it is ended at the bank now, nothing of it is kept (the person is still at the link step), and one line brings a fresh link.
  if (credentialDropped(linked, bank)) {
    await revokeLinked(deps, linked, userId);
    await say('link', lc.linkNotKept(linkUrl(deps, freshToken(state, now))));
    deps.store.put(state);
    return;
  }
  const cashCurrency = state.profile.currency;

  state.profile.currency = linked.currency;
  syncTimeZone(state.profile);
  if (o.personaId) state.profile.personaId = o.personaId;
  ob.step = 'reading';
  ob.provider = linked.provider;
  ob.institution = linked.institution;
  ob.accounts = linked.accounts.length;
  ob.linkedAt = now.toISOString();
  startTrialAtLink(state, now); // production readiness (R7-3): the 7 free days run from the link when that is later
  ob.linkToken = newToken(); // the used link can't be replayed
  ob.linkMeta = undefined;
  // The bank's history replaces anything else, but cash logs they made stay (linkedHistory: merged as the sync does).
  const { txns, cash } = linkedHistory(state.txns, linked.txns.filter((t) => t.date <= today), {
    mergeCash: cashCurrency === linked.currency, today,
  });
  state.txns = [...txns, ...cash];
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only; unset, the record is exactly as before): the record's id, the bank's name and the link time.
  if (bank && multiBankOn()) Object.assign(bank, { id: newBankId(), institution: linked.institution, linkedAt: now.toISOString() });
  if (bank) state.bank = bank;
  else delete state.bank;
  deps.store.put(state);
  track(deps, state, 'bank_linked', { provider: linked.provider }, 'bank_linked'); // after the guards above: only the first link of a person who is still here

  await withCurrency(linked.currency, async () => {
    await say('bank_linked', lc.bankLinked({ institution: linked.institution, accounts: linked.accounts.length }));
    if (!stillThere(deps, state)) return; // deleted while that went out: stop here (handled below)

    if (deps.library) {
      const res = await categoriseWithLibrary(txns, {
        library: deps.library, llm: deps.llm, country: state.profile.country ?? 'GB', now, rules: state.rules,
      });
      state.txns = [...res.txns, ...cash];
      deps.log?.(`categorise ${maskUserId(userId)}: rules ${res.stats.fromRules}, library ${res.stats.fromLibrary}, ai ${res.stats.fromAi}, unknown ${res.stats.unresolved}, ai calls ${res.stats.aiCalls}`);
    }
    if (!stillThere(deps, state)) return;
    // Production readiness (R7-2): already finished by a text from them (or the tick's sweep) while this was slow: nothing twice.
    if (ob.step !== 'reading') return;
    await finishReading(state, now, say, deps);
  });
  // Deleted at any point while the bank was being read: nothing is saved back, and the bank is told to let go.
  if (!stillThere(deps, state)) { await revokeLinked(deps, linked, userId); return; }
  deps.store.put(state);
}

/**
 * The first link: the bank's history, plus the cash logs already in the store (they are never wiped). A cash log is merged
 * into an imported payment of the same amount within MANUAL_MERGE_WINDOW_DAYS when exactly one pairing is possible (the
 * sync's own rule, bank/sync.ts mergeFetched); with two candidates both are kept. With no cash
 * logs the history is exactly what the bank sent. In another currency the logs are kept but never merged.
 */
export function linkedHistory(
  existing: readonly Txn[], imported: Txn[], o: { mergeCash: boolean; today: IsoDay },
): { txns: Txn[]; cash: Txn[] } {
  const logs = existing.filter((t) => t.type === 'cash_manual');
  if (logs.length === 0) return { txns: imported, cash: [] };
  const m = mergeFetched(logs, imported, { pendingComplete: false, mergeCash: o.mergeCash, today: o.today });
  return { txns: m.added, cash: m.kept };
}

/**
 * The step after the bank is read: (REQUESTS_ENABLED=1) the payment profile first, so the payment link works from day one (its answer,
 * router.ts afterSignupPayee, brings the digest); otherwise the first look. Production readiness (R7-2): also the way out of a 'reading'
 * step whose job died (linkingReply, finishStuckReading).
 */
async function finishReading(state: UserState, now: Date, say: Say, deps?: Deps): Promise<void> {
  const ob = state.onboarding!;
  // Owner, 21 Nov 2026 (REQUESTS_ENABLED=1 only; otherwise null and the digest follows as before).
  const profile = signupPayeeAsk(state, now);
  if (profile) {
    ob.step = 'payee';
    await say('question', profile.text, profile.threadMask ? { threadMask: profile.threadMask } : undefined);
    // New-user review (3 Dec 2026): `now` is when the bank read BEGAN, so this question (sent seconds later, after the read) looked
    // like "something sent since it was asked" and a new person's first "yes" got "I'd sent you something else since". Asked just now.
    markFlowAsked(state);
    return;
  }
  await sendFirstLook(state, now, say, deps);
}

/**
 * Production readiness (R7-2), from the scheduler's tick (and so straight after a restart): everyone left in 'reading' for over
 * READING_STUCK_MS gets the part the dead job never sent, unprompted. A stopped person is left (nothing goes to them). Never throws.
 */
export async function finishStuckReading(deps: Deps, now: Date): Promise<void> {
  for (const { profile } of deps.store.list()) {
    const state = deps.store.get(profile.userId);
    const ob = state?.onboarding;
    if (!state || !ob || ob.step !== 'reading' || !ob.linkedAt || state.profile.stopped) continue;
    if (now.getTime() - Date.parse(ob.linkedAt) <= READING_STUCK_MS) continue;
    try {
      const say: Say = async (kind, text, o) => { await deps.send(profile.userId, kind, text, o); };
      await withCurrency(state.profile.currency, () => finishReading(state, now, say, deps));
      if (stillThere(deps, state)) deps.store.put(state);
    } catch (err) {
      deps.log?.(`reading for ${maskUserId(profile.userId)} not finished (${err instanceof Error ? err.name : 'error'})`);
    }
  }
}

/** The first look at their money (the digest, ending with the goal question): the step after the bank is read (and the payment profile). */
async function sendFirstLook(state: UserState, now: Date, say: Say, deps?: Deps): Promise<void> {
  if (coreThreeOn()) return sendCoreFirstLook(state, now, say, deps);
  const ob = state.onboarding!;
  const snap = refresh(state, now);
  ob.step = 'goal';
  // Hardening C9 (UX-4): the week's figure rides on the digest, before the goal question.
  const weekly = snap.plan.shortfall || snap.plan.budget <= 0 ? undefined : snap.plan.available;
  await say('digest', lc.digest({ ...lc.digestFigures(snap.analysis, snap.today), ...(weekly !== undefined ? { weekly } : {}) }));
}

/**
 * CORE_THREE_ENABLED=1 (owner decision, 23 Nov 2026): the first look and the week in ONE message (copy/linking.ts firstLook), and sign-up
 * is done. The turn is then two messages (bank_linked and this; or the payment profile's answer and this), never three:
 *   - no goal question (a goal typed later is the ordinary goal flow), and no week bullet in the digest (the budget part says the week);
 *   - no subscriptions list; the reminder question is the message's last line when there is a subscription to remind about and nothing
 *     else is asked (owner, 24 Nov 2026; coreReminderAnswer below reads the answer; "reminders on" works any time);
 *   - the first clarifying question stays queued: it rides a later message as every queued question does (scheduler.ts withQuestion,
 *     events.ts), and once answered the first-chat questions follow one by one as before (router.ts askNextDuringOnboarding);
 *   - a short week (plan.shortfall, the rule finishOnboarding uses) ends the message with "Is there money I'm missing? 1 Yes 2 No...", the
 *     'shortfall' flow is opened on it, and it counts as the first question (as finishOnboarding counts it). Not while another flow is
 *     open (a goal typed at the payment-profile step): that flow's question was the last thing asked, so the budget keeps its own last line.
 */
async function sendCoreFirstLook(state: UserState, now: Date, say: Say, deps?: Deps): Promise<void> {
  const snap = refresh(state, now);
  const short = !!snap.plan.shortfall || snap.plan.budget <= 0;
  // PEOPLE_MONEY_ENABLED=1 (brain/peopleMoney.ts): a week at nothing while people send them money ends on THAT question (a yes sets the
  // week at once), never on "Is there money I'm missing?". Unset, or with no such money, `people` is undefined and nothing changes.
  const people = short && !state.flow && !state.questions.some((q) => q.status === 'asked') ? peopleQuestion(state) : undefined;
  const askText = people ? `${singleQuestionMark(people.prompt)}\n${optionLines(people)}` : undefined;
  const ask = !people && !!snap.plan.shortfall && !state.flow;
  // Owner, 24 Nov 2026 (the subscription reminder stays, under "know where you stand"): the reminder question ends the message when
  // there is a subscription to remind about, it was never answered, and nothing else is being asked (a short week's question, an open
  // flow). The step is 'done' all the same, so someone who never answers still gets their Sunday recap (scheduler.ts isLinking).
  const remind = !ask && !people && !state.flow && state.flags.subReminders === undefined && !snap.plan.shortfall && snap.plan.budget > 0
    && lc.upcomingSubscriptions(snap.analysis, snap.today).length > 0;
  state.onboarding!.step = 'done';
  // Owner, 3 Dec 2026 (SAFE_TO_SPEND_ENABLED=1 only; unset, the message is exactly as before): the first look is the week so far, the
  // next pay, what is coming out, the week's amount with roughly a day's, and one tip (copy/safeToSpend.ts firstLook). A short week
  // keeps its own budget part and question, word for word.
  const text = safeToSpendOn()
    ? stsCopy.firstLook({
      soFar: weekSoFar(snap.analysis, snap.today), pay: nextPay(snap.analysis, snap.today), upcoming: comingUp(snap.analysis, snap.today),
      today: snap.today, plan: snap.plan, allowanceToday: snap.day.allowanceToday, goals: state.goals, capped: weekByBalance(state, snap),
      ...(short ? { shortText: lc.budget({ plan: snap.plan, allowanceToday: snap.day.allowanceToday, goals: state.goals, ask, ...(askText ? { askText } : {}) }) } : {}),
      send: lc.coreFeatureSet(state.profile.country ?? null).send,
      ...(remind ? { ask: lc.REMINDER_ASK } : {}),
      ...(notifyPrefsOn() ? { choose: CHOOSE_AT_SIGNUP } : {}), // NOTIFY_PREFS_ENABLED=1 only: they choose what Stash texts them
      // GOAL_PLAN_ENABLED=1 only: someone with no goal is told how to start one (never on a short week: nothing to put aside).
      ...(goalPlanOn() && !short && !state.goals.some((g) => g.status === 'active' || g.status === 'paused') ? { invite: goalInvite() } : {}),
    })
    : lc.firstLook(lc.digestFigures(snap.analysis, snap.today), lc.budget({ plan: snap.plan, allowanceToday: snap.day.allowanceToday, goals: state.goals, ask, remind, ...(askText ? { askText } : {}) }));
  await say('digest', text);
  if (deps) track(deps, state, 'first_budget_sent', {}, 'first_budget_sent'); // (as continueAfterGoal: the first budget this person got)
  if (ask) shortfallAsked(state, now);
  if (people) { peopleQuestionAsked(state, people, now); state.flags.onboardingQuestionsAsked = 1; }
}

/**
 * CORE_THREE_ENABLED=1 (owner, 24 Nov 2026): the answer to the first look's reminder question (copy/linking.ts REMINDER_ASK). Read only
 * while that question is the LAST thing Stash said and it has no answer yet, so a "yes" to anything sent since is never taken for it.
 * Yes or no: the switch is set and the usual line goes; sign-up stays done and the first clarifying question stays queued. Any other
 * text is answered as itself (false) and the question is not asked again ("reminders on" works any time, reminderToggle above).
 */
export async function coreReminderAnswer(state: UserState, raw: string, say: Say): Promise<boolean> {
  if (state.flags.subReminders !== undefined || state.flow) return false;
  const last = state.outbox[state.outbox.length - 1];
  if (!last || !last.text.endsWith(lc.REMINDER_ASK)) return false;
  const norm = normaliseText(raw).replace(/[.!]+$/, '');
  const yn = yesNoWords(raw, norm, YES, NO);
  if (yn === 'yes') {
    state.flags.subReminders = true;
    await say('reply', lc.remindersOn());
    return true;
  }
  if (yn === 'no' || (yn === null && REMIND_LATER.test(norm))) {
    state.flags.subReminders = false;
    await say('reply', lc.remindersOff());
    return true;
  }
  return false;
}

/** The shortfall question went out (in the message just sent): its flow is open, and it is the first of the first chat's questions. */
function shortfallAsked(state: UserState, now: Date): void {
  state.flow = { type: 'shortfall', at: now.toISOString() };
  markFlowAsked(state);
  state.flags.onboardingQuestionsAsked = 1;
}

/**
 * CORE_THREE_ENABLED=1, for a person who was at the goal question (step 'goal') when the switch went on: a text that was not a goal has
 * been answered as itself (router.ts). The goal question is never offered again; the sign-up ends the core way instead: one budget message
 * (with the shortfall question when the week is short and nothing else is open), step 'done', the first clarifying question left queued.
 * `room`: false when the turn already sent two messages or asked something; then nothing is sent and the step stays 'goal' (a "skip", a
 * goal or the next text that leaves room moves them on), so the two-message rule holds and nothing is lost.
 */
export async function coreGoalLetGo(deps: Deps, state: UserState, now: Date, say: Say, room: boolean): Promise<void> {
  if (!room || state.onboarding?.step !== 'goal') return;
  await withCurrency(state.profile.currency, async () => {
    const snap = refresh(state, now);
    const ask = !!snap.plan.shortfall && !state.flow;
    state.onboarding!.step = 'done';
    await say('budget', lc.budget({ plan: snap.plan, allowanceToday: snap.day.allowanceToday, goals: state.goals, ask }));
    track(deps, state, 'first_budget_sent', {}, 'first_budget_sent');
    if (ask) shortfallAsked(state, now);
  });
}

/**
 * Owner, 21 Nov 2026: after a text at sign-up's payment-profile step (router.ts). While the payee flow is still open (the name or a
 * read-back is being asked) nothing more happens. Once it is closed (saved, skipped, given up, or let go by a text about something else,
 * which router.ts answers first) the first look follows: sign-up never stalls on it.
 */
export async function afterSignupPayee(state: UserState, now: Date, say: Say, deps?: Deps): Promise<void> {
  if (state.onboarding?.step !== 'payee' || state.flow?.type === 'payee') return;
  await withCurrency(state.profile.currency, () => sendFirstLook(state, now, say, deps));
}

/** The link didn't work: say why in plain words and send a fresh one. */
export async function failLink(deps: Deps, state: UserState, reason: string): Promise<void> {
  const ob = state.onboarding;
  if (!ob) return;
  const now = deps.clock.now();
  ob.linkAttempts += 1;
  ob.step = ob.country ? 'link' : 'country';
  const url = linkUrl(deps, freshToken(state, now));
  await deps.send(state.profile.userId, 'link', lc.linkFailed(reason, url));
  deps.store.put(state);
}

/** Subscriptions coming out tomorrow that haven't had their reminder yet (for the day-before reminder). */
export function dueTomorrow(state: UserState, today: IsoDay, obligations: Obligation[]): { key: string; label: string; amount: Pence }[] {
  const tomorrow = addDays(today, 1);
  const sent = new Set(state.flags.subRemindersSent ?? []);
  const out: { key: string; label: string; amount: Pence }[] = [];
  for (const o of obligations) {
    if (o.kind !== 'subscription' || o.status === 'excluded') continue;
    if (occurrencesBetween(o, tomorrow, tomorrow).length === 0) continue;
    const key = `${o.id}:${tomorrow}`;
    if (!sent.has(key)) out.push({ key, label: o.label, amount: o.amount });
  }
  return out;
}
