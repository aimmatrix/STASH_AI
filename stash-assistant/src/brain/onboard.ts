// Sign-up: validates the form, loads a persona's history, and sends the welcome
// message followed by the first question (PLAN.md section 1, steps 2 to 4).
import type { Channel, Deps, Profile } from '../types';
import * as copy from '../copy/messages';
import { nextQuestion } from '../engine/questions';
import { toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { getPersona } from '../fixtures/personas';
import { newUserState, normaliseEmail, normalisePhone } from '../store/store';
import { refresh } from './context';
import { startBankOnboarding } from './linking';

/** personaId for the launch flow: no demo bank, they link a real one in the chat. */
export const BANK_IN_CHAT = 'bank';

/** 'u_' + the digits of the normalised number, so the same phone is always the same user. */
export function userIdForPhone(phone: string): string {
  return `u_${normalisePhone(phone).replace(/\D/g, '')}`;
}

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
    /** Kept when the welcome is replayed for someone who has already texted Stash on iMessage. */
    lastIMessageAt?: string;
  },
): Promise<{ userId: string }> {
  const name = (i.name ?? '').trim().replace(/\s+/g, ' ');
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
  if (linkInChat) {
    if (!email) throw new Error('Add your email so I can send your receipts.');
    return startBankOnboarding(deps, {
      name, phone, email, channel, userId: userIdForPhone(phone),
      sendToWhatsApp: i.sendToWhatsApp, sendToIMessage: i.sendToIMessage, lastIMessageAt: i.lastIMessageAt,
    });
  }
  if (!persona) throw new Error('Pick one of the demo banks to continue.');

  const { store, clock } = deps;
  const now = clock.now();
  const nowIso = now.toISOString();
  const today = toLocalIsoDay(now, timeZoneFor({ phone }));
  const userId = userIdForPhone(phone);

  // Signing up again with the same number starts fresh.
  if (store.get(userId)) store.remove(userId);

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
  store.put(state);

  const snap = refresh(state, now);
  const queued = state.questions.filter((q) => q.status === 'queued');
  const total = Math.min(ONBOARDING_QUESTIONS, queued.length);

  await deps.send(userId, 'welcome', copy.welcome({
    name,
    plan: snap.plan,
    allowanceToday: snap.day.allowanceToday,
    incomes: snap.analysis.incomes,
    obligations: snap.analysis.obligations,
    spending: snap.analysis.spending,
    usualWeek: snap.usualWeek,
    questionCount: total,
  }));

  const first = nextQuestion(state.questions);
  if (first) {
    await deps.send(userId, 'question', copy.question(first, 1, total));
    first.status = 'asked';
    first.askedAt = nowIso;
    state.flags.onboardingQuestionsAsked = 1;
  }
  store.put(state);
  return { userId };
}
