// Fix round 3 (18 Nov 2026): the consent harness of test/ahrPolishFix3*.spec.ts, built from the round-3 reviewer's sequences. Every step
// of a sequence is what really happens to a person: their text, Stash's own nudge (straight through deps.send), the real 08:30 reminder
// slot, a turn whose reply fails to send (the turn rolls back and the fixed apology goes), an inline reply to one of Stash's bubbles, a
// model's reply ending in a question, a duplicate nudge the provider dropped, and minutes passing.
import { person } from './understandPerson';
import { world, DETAILS, type World } from './sendWorld';
import { fireDue } from '../../src/scheduler/scheduler';
import { londonAt } from '../../src/clock';
import { FakeLlm } from '../../src/brain/llm';
import { recordInbound } from '../../src/transport/outbox';
import { handleInbound } from '../../src/brain/router';
import type { UserState } from '../../src/types';

export type Step = string | { nudge: string } | { reminder: true } | { min: number } | { fail: string } | { inlineTo: string; text: string }
  | { dup: string } | { setupQ: true };
export const NUDGE = { nudge: 'Heads up: your Holiday pot is at £50.' };
export const REMIND = { reminder: true } as const;
export const MODEL_Q = 'is it normal to spend this much on food?';
export const MODEL_REPLY = 'Food is often the biggest spend for people. Want a tip for bringing it down?';
export const TWO = ['Italy holiday', 'Holiday'];

export interface Played { replies: string[]; s: UserState; was: UserState }

export const cash = (s: UserState) => s.txns.filter((t) => t.id.startsWith('cash_'));
export const notes = (s: UserState) => (s.memories ?? []).filter((m) => m.status === 'active').length;
export const bike = (s: UserState) => s.goals.some((g) => g.name === 'Bike' && g.status === 'active');
export const activeGoals = (s: UserState) => s.goals.filter((g) => g.status === 'active').length;
export const saved = (s: UserState) => s.goals.reduce((n, g) => n + g.saved, 0);
export const splits = (s: UserState) => (s.splits ?? []).length;

/**
 * What the person has done that changed something since `from` (a fresh person: two goals, £50 in each, no spends, no splits). Every
 * flow's action shows up here: a split or owe saved, a spend logged or removed, a goal started, cancelled or topped up, notes forgotten.
 */
export function changed(from: UserState, to: UserState): string[] {
  const out: string[] = [];
  if (splits(to) !== splits(from)) out.push(`splits ${splits(from)}->${splits(to)}`);
  if (cash(to).length !== cash(from).length) out.push(`cash ${cash(from).length}->${cash(to).length}`);
  if (activeGoals(to) !== activeGoals(from)) out.push(`goals ${activeGoals(from)}->${activeGoals(to)}`);
  if (saved(to) !== saved(from)) out.push(`saved ${saved(from)}->${saved(to)}`);
  if (notes(to) !== notes(from)) out.push(`notes ${notes(from)}->${notes(to)}`);
  return out;
}

/** Plays the steps for one person (two goals, daily reminders on, 08:20 London, so the 08:30 reminder slot is ten minutes off). */
export async function play(steps: Step[]): Promise<Played> {
  const llm = new FakeLlm({ classify: null, reply: null, structured: null });
  const p = await person({ goals: TWO, llm });
  const st = p.s();
  st.profile.dailyReminders = true;
  p.store.put(st);
  p.clock.set(londonAt('2026-11-11', '08:20').toISOString());
  let failNext = 0;
  const send = p.deps.send;
  p.deps.send = async (...a) => { if (failNext > 0) { failNext -= 1; throw new Error('provider down'); } return send(...a); };
  const replies: string[] = [];
  let was = structuredClone(p.s());
  for (const s of steps) {
    if (typeof s === 'string') {
      was = structuredClone(p.s());
      if (s === MODEL_Q) llm.script.reply = MODEL_REPLY as never;
      replies.push((await p.say(s)).join('\n'));
      llm.script.reply = null as never;
      p.step();
      continue;
    }
    if ('min' in s) { p.clock.advanceMinutes(s.min); continue; }
    if ('nudge' in s) { await p.deps.send(p.userId, 'bill_heads_up', s.nudge); continue; }
    if ('dup' in s) {
      // A nudge the provider reported as a duplicate (never shown twice): it was still sent after the question.
      const m = await p.deps.send(p.userId, 'bill_heads_up', s.dup);
      const live = p.s();
      const kept = live.outbox.find((x) => x.id === m.id);
      if (kept) kept.delivery = { ...(kept.delivery ?? {}), status: 'duplicate' } as never;
      p.store.put(live);
      continue;
    }
    if ('setupQ' in s) {
      // (Fix round 4: a set-up question queued again, so the next reminder asks it: a question newer than any flow open now.)
      const live = p.s();
      const q = live.questions[0];
      if (q) { q.status = 'queued'; delete q.answeredAt; delete q.answer; }
      p.store.put(live);
      continue;
    }
    if ('fail' in s) { failNext = 1; replies.push((await p.say(s.fail)).join('\n')); failNext = 0; p.step(); continue; }
    if ('inlineTo' in s) {
      was = structuredClone(p.s());
      const m = [...p.s().outbox].reverse().find((x) => x.text.includes(s.inlineTo));
      if (!m) throw new Error(`no bubble with "${s.inlineTo}"`);
      recordInbound(p.store, p.clock, p.userId, s.text, 'imessage', { replyTo: { from: 'stash', id: m.id, at: m.at } });
      replies.push((await handleInbound(p.deps, { userId: p.userId, text: s.text, channel: 'imessage', alreadyRecorded: true })).map((x) => x.text).join('\n'));
      p.step();
      continue;
    }
    await fireDue(p.deps, p.userId, londonAt('2026-11-11', '08:30'));
  }
  return { replies, s: p.s(), was };
}

/** What the steps after `setup` (the flow being asked) changed: compared with the same person straight after `setup`. */
export async function actionsAfter(setup: Step[], rest: Step[]): Promise<{ acted: string[]; out: Played }> {
  const before = await play(setup);
  const out = await play([...setup, ...rest]);
  return { acted: changed(before.s, out.s), out };
}

export type SendStep = string | 'NUDGE' | { fail: string } | { inlineTo: string; text: string };

/** The send-money world: "send £20 to Jay for dinner", the details, then the steps. Payments made = Plaid payment calls. */
export async function playSend(steps: SendStep[]): Promise<{ replies: string[]; payments: number; w: World }> {
  const w = await world();
  let failNext = 0;
  const send = w.deps.send;
  w.deps.send = async (...a) => { if (failNext > 0) { failNext -= 1; throw new Error('provider down'); } return send(...a); };
  const replies: string[] = [];
  await w.say('send £20 to Jay for dinner');
  await w.say(DETAILS);
  for (const s of steps) {
    if (s === 'NUDGE') { await w.deps.send(w.userId, 'bill_heads_up', 'Heads up: rent goes out tomorrow.'); continue; }
    if (typeof s === 'string') { replies.push(await w.say(s)); continue; }
    if ('fail' in s) { failNext = 1; replies.push(await w.say(s.fail)); failNext = 0; continue; }
    const m = [...w.s().outbox].reverse().find((x) => x.text.includes(s.inlineTo));
    if (!m) throw new Error(`no bubble with "${s.inlineTo}"`);
    recordInbound(w.deps.store, w.deps.clock, w.userId, s.text, 'imessage', { replyTo: { from: 'stash', id: m.id, at: m.at } });
    replies.push((await handleInbound(w.deps, { userId: w.userId, text: s.text, channel: 'imessage', alreadyRecorded: true })).map((x) => x.text).join('\n'));
  }
  await w.flush();
  return { replies, payments: w.paths('/payment_initiation/payment').length, w };
}

export const SPLIT = 'split £30 dinner with Jay';
export const GOAL = 'save £500 for a bike by march';
export const MENU = "couldn't resist £8 on sweets at tesco";
export const UNDO: Step[] = ['spent £12 on lunch', { min: 40 }, 'what can I spend today?', 'undo'];
export const FORGET: Step[] = ['remember that rent is 850', 'forget everything'];
export const OWE = 'Sam owes me £20';
export const CANCEL_PICK = 'cancel my goal';
export const TOPUP_PICK = 'put £100 in savings';
