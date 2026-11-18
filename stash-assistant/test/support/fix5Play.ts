// Fix round 5 (18 Nov 2026): the round-5 harness (the YR4 reviewer's, test/support/consentPlay.ts plus hours, bank payments, extra goals
// and private mode). Every step is what really happens to a person: their text, Stash's own nudge, the real 08:30 reminder slot, an
// inline reply to one of Stash's bubbles, a set-up question queued again, a bank payment arriving, and time passing.
import { vi } from 'vitest';
import { person } from './understandPerson';
import { fireDue } from '../../src/scheduler/scheduler';
import { londonAt, toLocalIsoDay } from '../../src/clock';
import { timeZoneFor } from '../../src/bank/countries';
import { FakeLlm } from '../../src/brain/llm';
import { recordInbound } from '../../src/transport/outbox';
import { handleInbound } from '../../src/brain/router';
import type { Txn, UserState } from '../../src/types';

export const TWO_GOALS = ['Italy holiday', 'Holiday'];
export type Step = string | { nudge: string } | { reminder: true } | { min: number } | { hours: number } | { inlineTo: string; text: string }
  | { setupQ: true } | { bank: [number, string, string?] } | { priv: true } | { goals: string[] };
export const NUDGE = { nudge: 'Heads up: your Holiday pot is at £50.' };
export const REMIND = { reminder: true } as const;

/** The person's own logs, "<pence>:<DESCRIPTION>", oldest first. */
export const cashOf = (s: UserState) => s.txns.filter((t) => t.id.startsWith('cash_')).map((t) => `${-t.amount}:${t.description}`);
export const goalsOf = (s: UserState) => s.goals.filter((g) => g.status === 'active').map((g) => `${g.name}=${g.saved}`);
export const G0 = ['Italy holiday=5000', 'Holiday=5000'];

export interface Run { replies: string[]; s: UserState }

/** Plays the steps for one person (two goals, £50 in each; daily reminders on; 08:20 London on Wed 11 Nov 2026). */
export async function run(steps: Step[]): Promise<Run> {
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const p = await person({ goals: TWO_GOALS, llm });
  const st = p.s();
  st.profile.dailyReminders = true;
  p.store.put(st);
  p.clock.set(londonAt('2026-11-11', '08:20').toISOString());
  const replies: string[] = [];
  for (const s of steps) {
    if (typeof s === 'string') { replies.push((await p.say(s)).join('\n')); p.step(); continue; }
    if ('min' in s) { p.clock.advanceMinutes(s.min); continue; }
    if ('hours' in s) { p.clock.advanceMinutes(s.hours * 60); continue; }
    if ('nudge' in s) { await p.deps.send(p.userId, 'bill_heads_up', s.nudge); continue; }
    if ('goals' in s) {
      const l = p.s();
      l.goals = l.goals.concat(s.goals.map((n, i) => ({ id: `gx${i}`, name: n, target: 50000, saved: 5000, weeklyContribution: 1500, status: 'active', createdAt: '2026-11-01T00:00:00Z' }) as never));
      p.store.put(l);
      continue;
    }
    if ('priv' in s) {
      vi.stubEnv('PASSKEY_ENABLED', '1');
      const l = p.s();
      l.lock = { ...(l.lock ?? {}), privateSince: p.clock.now().toISOString() } as never;
      p.store.put(l);
      continue;
    }
    if ('bank' in s) {
      const l = p.s();
      const today = toLocalIsoDay(p.clock.now(), timeZoneFor(l.profile));
      const [amt, what, id] = s.bank;
      l.txns.push({ id: id ?? `tl_${what.toLowerCase().replace(/\W/g, '')}`, date: today, amount: -amt, description: what.toUpperCase(), counterparty: what, type: 'card', category: 'Food' } as Txn);
      p.store.put(l);
      continue;
    }
    if ('setupQ' in s) {
      const l = p.s();
      const q = l.questions[0];
      if (q) { q.status = 'queued'; delete q.answeredAt; delete q.answer; }
      p.store.put(l);
      continue;
    }
    if ('inlineTo' in s) {
      const m = [...p.s().outbox].reverse().find((x) => x.text.includes(s.inlineTo));
      if (!m) throw new Error(`no bubble with "${s.inlineTo}"`);
      recordInbound(p.store, p.clock, p.userId, s.text, 'imessage', { replyTo: { from: 'stash', id: m.id, at: m.at } });
      replies.push((await handleInbound(p.deps, { userId: p.userId, text: s.text, channel: 'imessage', alreadyRecorded: true })).map((x) => x.text).join('\n'));
      p.step();
      continue;
    }
    const now = p.clock.now();
    await fireDue(p.deps, p.userId, new Date(Math.max(now.getTime(), londonAt('2026-11-11', '08:30').getTime())));
  }
  return { replies, s: p.s() };
}
