// Production readiness (23 Nov 2026), R8-10: the morning "Has Max paid the £30 for dinner?" nudge takes a bare yes or no for 24 hours (the
// same window "Is this from Max?" already had), as long as Stash has asked nothing since. Written fresh here; the gated run7-e2e N2 case
// quotes a help line that no longer exists.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from '../src/store/store';
import { createClock, londonAt } from '../src/clock';
import { createRecordingSender } from '../src/transport/outbox';
import { handleInbound } from '../src/brain/router';
import { refresh } from '../src/brain/context';
import { settleSplits, CHECK_ANSWER_MS } from '../src/brain/splitPaid';
import { decodeSplitAsk } from '../src/engine/splitMatch';
import { newSplitToken } from '../src/split/token';
import { signUp } from './support/signUp';
import type { Deps, Question, SplitBill } from '../src/types';

afterEach(() => vi.unstubAllEnvs());
const MON = '2026-11-09';

async function world() {
  vi.stubEnv('SPLIT_ENABLED', '1');
  const store = createStore();
  const clock = createClock('2026-11-09T09:00:00Z');
  const deps: Deps = { store, clock, llm: null, send: createRecordingSender(store, clock), baseUrl: 'https://stash.example' };
  const { userId } = await signUp(deps, { name: 'Sam', phone: '+447700900123', personaId: 'sam', consent: true });
  const st = store.require(userId);
  for (const q of st.questions) q.status = 'answered';
  st.flags.onboardingQuestionsAsked = 3;
  st.profile.trialEndsAt = '2027-06-01T12:00:00.000Z';
  clock.set(londonAt(MON, '12:00').toISOString());
  const at = clock.now().toISOString();
  const sp: SplitBill = {
    id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 6000, ownShareMinor: 3000,
    people: [{ name: 'Max', owedMinor: 3000, status: 'open', ref: 'STASH-MM11' }],
    token: newSplitToken(), tokenAt: at, createdDay: MON, createdAt: at, spendTxnId: 'din_1',
  };
  st.txns.push({ id: 'din_1', date: MON, amount: -6000, description: 'DISHOOM LONDON', type: 'card', category: 'Food' });
  st.splits = [sp];
  refresh(st, clock.now());
  store.put(st);
  const s = () => store.require(userId);
  const say = async (text: string) => (await handleInbound(deps, { userId, text, channel: 'simulator' })).map((m) => m.text);
  const person = () => s().splits![0].people[0];
  /** The morning nudge, asked at 08:30 on Friday as the scheduler would. */
  const nudge = async (): Promise<Question> => {
    clock.set(londonAt('2026-11-13', '08:30').toISOString());
    const cur = s();
    settleSplits(cur, clock.now());
    const q = cur.questions.find((x) => x.kind === 'split_paid' && (x.status === 'queued' || x.status === 'asked'))!;
    q.status = 'asked';
    q.askedAt = clock.now().toISOString();
    store.put(cur);
    await deps.send(userId, 'question', q.prompt);
    return q;
  };
  return { clock, deps, userId, s, say, person, nudge };
}

describe('R8-10: a bare reply to the morning split nudge', () => {
  it('"yes" at lunchtime marks Max paid', async () => {
    const w = await world();
    const q = await w.nudge();
    expect(decodeSplitAsk(q.subjectId)?.t).toBe('nudge');
    expect(q.prompt).toMatch(/^Has Max paid the £30 for dinner\?/);
    w.clock.set(londonAt('2026-11-13', '13:00').toISOString());
    const out = await w.say('yes');
    expect(w.person().status).toBe('paid');
    expect(out.join('\n')).not.toMatch(/not sure what you mean|Okay 👍|timed out/);
  });

  it('"no" in the evening is read as the answer too (Max still owes)', async () => {
    const w = await world();
    await w.nudge();
    w.clock.set(londonAt('2026-11-13', '19:00').toISOString());
    const out = await w.say('no');
    expect(w.person().status).toBe('open');
    expect(out.join('\n')).not.toMatch(/Okay 👍|timed out/);
  });

  it('not after 24 hours, and not once Stash has asked something else', async () => {
    const late = await world();
    await late.nudge();
    late.clock.set(new Date(late.clock.now().getTime() + CHECK_ANSWER_MS + 60_000).toISOString());
    await late.say('yes');
    expect(late.person().status).toBe('open');

    const other = await world();
    await other.nudge();
    other.clock.set(londonAt('2026-11-13', '10:00').toISOString());
    await other.deps.send(other.userId, 'question', 'How much is your rent?');
    other.clock.set(londonAt('2026-11-13', '10:05').toISOString());
    await other.say('yes');
    expect(other.person().status).toBe('open');
  });
});
