// Sign-up: validates the form, loads a persona's history, and sends the welcome
// message followed by the first question (PLAN.md section 5.2, the demo-bank flow).
import type { Channel, Deps, Profile, UserState } from '../types';
import * as copy from '../copy/messages';
import { alreadySetUp } from '../copy/linking';
import { displayName } from '../copy/format';
import { nextQuestion } from '../engine/questions';
import { isQuietHours, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { getPersona } from '../fixtures/personas';
import { newUserState, normaliseEmail, normalisePhone } from '../store/store';
import { refresh } from './context';
import { peopleQuestion } from './peopleMoney';
import { startBankOnboarding } from './linking';
import { newUserId } from './identity';
import { track } from '../analytics';
import { channelOf } from '../transport';
import { hasTextedFirst, SIGN_UP_KINDS } from '../transport/trust';
import { firstNameOf } from './prompt';
import { markFlowAsked } from './lastThing';

/** personaId for the launch flow: no demo bank, they link a real one in the chat. */
export const BANK_IN_CHAT = 'bank';

/** How many questions the first chat may ask, one per message. */
export const ONBOARDING_QUESTIONS = 3;

export async function onboardUser(
  deps: Deps,
  i: {
    name: string; phone: string; personaId: string; consent: boolean;
    /** Required for the launch flow (personaId 'bank'); optional for demo personas. */
    email?: string;
    /** The app they chose to text Stash on (WhatsApp when left out). */
    channel?: Channel;
    sendToWhatsApp?: boolean;
    sendToIMessage?: boolean;
    /** Kept when the welcome is replayed for someone who has already texted Stash on iMessage (the control panel's replay; never from a form). */
    lastIMessageAt?: string;
    /** The same for WhatsApp. */
    lastInboundAt?: string;
  },
  /**
   * CODE ONLY, never read from a request: the id to give a NEW user. The demo script and the control panel's "Welcome" replay
   * pass one so their id stays the same from run to run; a sign-up from a form always gets a random one.
   */
  o: { userId?: string } = {},
): Promise<{ userId: string; existing?: true }> {
  // THE name rule (copy/format.ts displayName): as typed, except an all-lower-case name gets its capitals. Stored this way, so every text reads the same.
  const name = displayName(i.name ?? '');
  if (name.length === 0) throw new Error('Add the name you would like me to use.');
  if (name.length > 40) throw new Error('Use a shorter name, up to 40 letters.');
  const phone = normalisePhone(String(i.phone ?? ''));
  if (!/^\+\d{8,15}$/.test(phone)) throw new Error('Enter your number with the country code, like +447700900123.');
  const channel: Channel = i.channel ?? 'whatsapp';
  const emailGiven = String(i.email ?? '').trim() !== '';
  const email = normaliseEmail(i.email);
  if (emailGiven && !email) throw new Error('Check your email address, like sam@example.com.');
  // 'bank': the launch flow, where they link a real bank inside the chat (brain/linking.ts).
  const linkInChat = i.personaId === BANK_IN_CHAT;
  const persona = linkInChat ? undefined : getPersona(i.personaId);
  if (!linkInChat && !persona) throw new Error('Pick one of the demo banks to continue.');
  if (i.consent !== true) {
    throw new Error(`Tick the box so I can message you on ${channel === 'imessage' ? 'iMessage' : 'WhatsApp'}.`);
  }
  if (linkInChat && !email) throw new Error('Add your email so I can send your receipts.');

  // A number that already has a Stash is NEVER replaced, reset or re-welcomed by a sign-up form: anyone can type anyone's
  // number. (The old behaviour removed the user and started again, which wiped their trial, payment and bank link.)
  const known = deps.store.findByPhone(phone);
  if (known) return signUpAgain(deps, known, i);
  if (o.userId && deps.store.get(o.userId)) throw new Error('That user id is already in use.');
  const newId = o.userId ?? newUserId();

  if (linkInChat) {
    return startBankOnboarding(deps, {
      name, phone, email: email as string, channel, userId: newId,
      sendToWhatsApp: i.sendToWhatsApp, sendToIMessage: i.sendToIMessage, lastIMessageAt: i.lastIMessageAt, lastInboundAt: i.lastInboundAt,
    });
  }
  if (!persona) throw new Error('Pick one of the demo banks to continue.');

  const { store, clock } = deps;
  const now = clock.now();
  const nowIso = now.toISOString();
  const today = toLocalIsoDay(now, timeZoneFor({ phone }));
  const userId = newId;

  const profile: Profile = {
    userId, name, phone, personaId: persona.id, tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: nowIso, joinedAt: nowIso,
    ...(email ? { email } : {}),
  };
  const state = newUserState(profile, persona.history(today));
  state.flags.sendToWhatsApp = i.sendToWhatsApp ?? false;
  if (i.channel) state.flags.channel = i.channel;
  if (i.sendToIMessage !== undefined) state.flags.sendToIMessage = i.sendToIMessage;
  if (i.lastIMessageAt) state.flags.lastIMessageAt = i.lastIMessageAt;
  if (i.lastInboundAt) state.flags.lastInboundAt = i.lastInboundAt;
  store.put(state);
  track(deps, state, 'signed_up', { flow: 'demo' }, 'signed_up');

  const snap = refresh(state, now);
  const queued = state.questions.filter((q) => q.status === 'queued');
  const total = Math.min(ONBOARDING_QUESTIONS, queued.length);

  await deps.send(userId, 'welcome', copy.welcome({
    name: firstNameOf(name), // (polish run: the first name only, as everywhere Stash addresses them)
    plan: snap.plan,
    allowanceToday: snap.day.allowanceToday,
    usualWeek: snap.usualWeek,
    questionCount: snap.plan.shortfall ? Math.min(ONBOARDING_QUESTIONS, queued.length + 1) : total,
  }));

  // PLAN.md section 2 ("The week"): bills and goals come to more than the money Stash can see, so the week is nothing and the welcome has said so. The
  // one question that matters most is the first: "is there money I'm missing?". One question at a time: the others follow its answer.
  // PEOPLE_MONEY_ENABLED=1 (brain/peopleMoney.ts): the question about the money people send goes first, in place of the shortfall question.
  const people = peopleQuestion(state);
  if (snap.plan.shortfall && !people) {
    await deps.send(userId, 'question', copy.shortfallQuestion());
    state.flow = { type: 'shortfall', at: nowIso };
    markFlowAsked(state); // (fix round 2: asked just now, by the message above)
    state.flags.onboardingQuestionsAsked = 1;
    store.put(state);
    return { userId };
  }
  const first = people ?? nextQuestion(state.questions);
  if (first) {
    await deps.send(userId, 'question', copy.question(first, 1, total));
    first.status = 'asked';
    first.askedAt = nowIso;
    state.flags.onboardingQuestionsAsked = 1;
  }
  store.put(state);
  return { userId };
}

/**
 * OWNER QUESTION (task 8.2 rework): two sign-ups for the same never-texted number that give a different name or email. Either could be the
 * number's owner, so neither is believed: BOTH are cleared, but only on an account with nothing at stake (nothingAtStake below). SAFE DEFAULT: the welcome then greets "Hey there" (no name), and no email is
 * passed to Stripe Checkout (which asks for its own) or to the bank provider. A number that has texted Stash is never touched here.
 */
export const CLEAR_DISPUTED_SIGN_UP = true;

/**
 * Only an account with nothing at stake is cleared: no payment, no subscription, no linked bank. Anyone else keeps the stored name and
 * email exactly as they are (the old rule), because receipts, the CANCEL portal and the bank link rely on them, and a stranger typing the
 * number must not be able to break that. (Their held messages still go only to the number's owner, once it texts.)
 */
function nothingAtStake(state: UserState): boolean {
  return !state.profile.paidAt && !state.profile.subscription && !state.bank;
}

function signUpsDisagree(state: UserState, i: { name?: string; email?: string }): boolean {
  if (!CLEAR_DISPUTED_SIGN_UP || !nothingAtStake(state)) return false;
  const name = displayName(i.name ?? '');
  const email = normaliseEmail(i.email);
  // FAIL-SAFE: a name or email given on one side and not the other, or already cleared, counts as different (unsure = clear).
  return name !== (state.profile.name ?? '') || email !== normaliseEmail(state.profile.email);
}

/** Clears the name and email, and takes the old name out of the sign-up messages still held for the number's first text. */
function forgetNameAndEmail(state: UserState): void {
  const old = state.profile.name ?? '';
  state.profile.name = '';
  delete state.profile.email;
  if (!old) return;
  const greeting = `Hey ${displayName(old)} 👋`;
  for (const m of state.outbox) {
    if (m.delivery?.status === 'held' && SIGN_UP_KINDS.has(m.kind) && m.text.startsWith(greeting)) m.text = `Hey there 👋${m.text.slice(greeting.length)}`;
  }
}

/**
 * A sign-up for a number that already has a Stash. FAIL-SAFE: it cannot be known who typed the number, so
 *  - a person who has texted Stash (a trusted number) keeps everything exactly as it is. Nothing is updated, not even the
 *    consent time or the app. They get ONE short "You're already set up" line, never in their quiet hours, never while
 *    they are paused, and not again within a day (so typing their number cannot make Stash text them over and over);
 *  - an account nobody has texted from yet (pending) takes the new consent time and app choice only (so someone who picked
 *    the wrong app can fix it). Its name, email, bank, trial and the welcome it is waiting to send stay as they were, and
 *    nothing is sent: a number that has not texted first is never messaged.
 * Never a second welcome, never a second trial.
 */
async function signUpAgain(
  deps: Deps, state: UserState,
  i: { name?: string; email?: string; channel?: Channel; sendToWhatsApp?: boolean; sendToIMessage?: boolean },
): Promise<{ userId: string; existing: true }> {
  const { store, clock } = deps;
  const now = clock.now();
  const userId = state.profile.userId;
  if (!hasTextedFirst(state, channelOf(state))) {
    if (signUpsDisagree(state, i)) forgetNameAndEmail(state);
    state.profile.consentAt = now.toISOString();
    if (i.channel) state.flags.channel = i.channel;
    state.flags.sendToWhatsApp = i.sendToWhatsApp ?? false;
    if (i.sendToIMessage !== undefined) state.flags.sendToIMessage = i.sendToIMessage;
    store.put(state);
    return { userId, existing: true };
  }
  const line = alreadySetUp();
  const recently = state.outbox.some((m) => m.text === line && now.getTime() - new Date(m.at).getTime() < 24 * 60 * 60 * 1000);
  if (!state.profile.paused && !isQuietHours(now, timeZoneFor(state.profile)) && !recently) {
    await deps.send(userId, 'reply', line);
    store.put(state);
  }
  return { userId, existing: true };
}
