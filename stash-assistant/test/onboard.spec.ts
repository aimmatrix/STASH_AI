import { describe, expect, it } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { checkMessage } from '../src/copy/format';
import { onboardUser } from '../src/brain/onboard';
import type { Deps, OutboundMessage } from '../src/types';

function setup(startIso: string) {
  const store = createStore();
  const clock = createClock(startIso);
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock) };
  return { store, clock, deps };
}

const sam = { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true };

function clean(messages: OutboundMessage[]) {
  for (const m of messages) {
    expect(checkMessage(m.text, m.kind), m.text).toEqual([]);
    expect((m.text.match(/\?/g) ?? []).length, m.text).toBeLessThanOrEqual(1);
  }
}

// Replaces the old `userIdForPhone` test ("u_ plus the digits, however the number is written"): task 3.2 made ids random.
describe('user ids', () => {
  it('are never built from the number, however it is written, and the number still finds the user', async () => {
    for (const phone of ['+44 7700 900123', '07700 900123', 'whatsapp:+447700900123']) {
      const { store, deps } = setup('2026-11-09T09:00:00Z');
      const { userId } = await onboardUser(deps, { ...sam, phone });
      expect(userId).toMatch(/^u_[A-Za-z0-9_-]{22}$/);
      expect(userId).not.toContain('7700900123');
      expect(store.findByPhone(phone)?.profile.userId).toBe(userId);
    }
  });
});

describe('onboardUser: Sam on Monday 9 Nov 2026, 09:00 London', () => {
  it('sends the welcome, then the first question as its own message', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    const { userId } = await onboardUser(deps, sam);
    expect(userId).toMatch(/^u_[A-Za-z0-9_-]{22}$/); // random, never built from the number (test/identity.spec.ts)

    const state = store.require(userId);
    expect(state.outbox.map((m) => m.kind)).toEqual(['welcome', 'question']);
    const [welcome, question] = state.outbox;
    expect(welcome.text).toContain('£230');
    expect(welcome.text).toContain('a day');
    expect(welcome.text).toContain('Hey Sam');
    expect(welcome.text.length).toBeLessThanOrEqual(1000);
    expect(question.text).toContain('(1 of 2)');
    expect(question.text).toContain('J SMITH');
    clean(state.outbox);

    expect(state.flags.onboardingQuestionsAsked).toBe(1);
    expect(state.questions.filter((q) => q.status === 'asked')).toHaveLength(1);
    expect(state.questions.filter((q) => q.status === 'queued')).toHaveLength(1);
    expect(state.plan?.budget).toBe(23000);
    expect(state.plan?.prorated).toBe(false);
    expect(state.profile).toMatchObject({ name: 'Sam', phone: '+447700900123', personaId: 'sam', paused: false, dailyReminders: false });
    expect(state.profile.joinedAt).toBe('2026-11-09T09:00:00.000Z');
    expect(state.profile.consentAt).toBe(state.profile.joinedAt);
    expect(state.txns.length).toBeGreaterThan(100);
    expect(state.flags.sendToWhatsApp).toBe(false);
  });

  it('says the J SMITH money is not counted yet, and why a question follows', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    const { userId } = await onboardUser(deps, sam);
    expect(store.require(userId).outbox[0].text).toContain("I haven't counted the £200 from");
  });

  it('honours sendToWhatsApp', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    const { userId } = await onboardUser(deps, { ...sam, sendToWhatsApp: true });
    expect(store.require(userId).flags.sendToWhatsApp).toBe(true);
  });

  it('a different persona gets its own first question', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    const { userId } = await onboardUser(deps, { ...sam, personaId: 'priya', phone: '+447700900124' });
    const state = store.require(userId);
    expect(state.outbox[1].text).toContain('changes a lot');
    clean(state.outbox);
  });

  it('every persona welcomes within the limits, one question message after', async () => {
    for (const [i, personaId] of (['sam', 'priya', 'jay', 'alex'] as const).entries()) {
      const { store, deps } = setup('2026-11-09T09:00:00Z');
      const { userId } = await onboardUser(deps, { ...sam, personaId, phone: `+44770090012${i}` });
      const state = store.require(userId);
      expect(state.outbox.map((m) => m.kind)).toEqual(['welcome', 'question']);
      clean(state.outbox);
    }
  });
});

describe('onboardUser: joining mid-week', () => {
  it('joined on a Wednesday: the first week is prorated', async () => {
    const { store, deps } = setup('2026-11-11T10:00:00Z');
    const { userId } = await onboardUser(deps, sam);
    const state = store.require(userId);
    expect(state.plan?.prorated).toBe(true);
    expect(state.plan?.countFrom).toBe('2026-11-11');
    expect(state.plan?.budget).toBe(23000);
    expect(state.plan?.available).toBe(16400); // floor to the pound of £230 x 5/7
    const welcome = state.outbox[0].text;
    expect(welcome).toContain('£164');
    expect(welcome).toContain('for the rest of this week');
    expect(welcome).toContain('a day');
    expect(welcome).not.toContain('£230 to spend');
    clean(state.outbox);
  });
});

describe('onboardUser: validation and replacing', () => {
  it('rejects bad input with a message a person can act on', async () => {
    const { deps } = setup('2026-11-09T09:00:00Z');
    await expect(onboardUser(deps, { ...sam, name: '  ' })).rejects.toThrow('name');
    await expect(onboardUser(deps, { ...sam, name: 'x'.repeat(41) })).rejects.toThrow('shorter');
    await expect(onboardUser(deps, { ...sam, phone: '12' })).rejects.toThrow('country code');
    await expect(onboardUser(deps, { ...sam, phone: 'not a number' })).rejects.toThrow('country code');
    await expect(onboardUser(deps, { ...sam, personaId: 'nobody' })).rejects.toThrow('demo bank');
    await expect(onboardUser(deps, { ...sam, consent: false })).rejects.toThrow('Tick the box');
  });

  it('a rejected sign-up leaves nothing behind', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    await expect(onboardUser(deps, { ...sam, consent: false })).rejects.toThrow();
    expect(store.list()).toHaveLength(0);
  });

  it('accepts a UK local number', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    const { userId } = await onboardUser(deps, { ...sam, phone: '07700 900123' });
    expect(store.require(userId).profile.phone).toBe('+447700900123');
  });

  // Task 3.2 changed this. It used to read "the same phone again replaces the old user" (name, streak and welcome all started again),
  // which let anyone who typed a number wipe that person's trial, payment and bank link. Now a known number is left exactly as it is.
  it('the same phone again leaves the old user as it was (no new name, no reset, no second welcome)', async () => {
    const { store, deps } = setup('2026-11-09T09:00:00Z');
    const first = await onboardUser(deps, sam);
    store.require(first.userId).flags.streak = 4;
    const second = await onboardUser(deps, { ...sam, name: 'Samantha', personaId: 'alex' });
    expect(second.userId).toBe(first.userId);
    expect(store.list()).toHaveLength(1);
    const state = store.require(second.userId);
    // Task 8.2 rework: this number has not texted yet and the two sign-ups disagree on the name, so neither is believed (CLEAR_DISPUTED_SIGN_UP):
    // the name is cleared, never replaced by the second one. Nothing else changes.
    expect(state.profile.name).toBe('');
    expect(state.profile.name).not.toBe('Samantha');
    expect(state.profile.personaId).toBe('sam');
    expect(state.flags.streak).toBe(4);
    expect(state.outbox.map((m) => m.kind)).toEqual(['welcome', 'question']);
  });
});
