// One inbound text through Stash's memory (brain/memory.ts), for the router and the scheduler.
// Every text is read for things worth remembering; Stash only REPLIES about memory when the text
// was about it (forget, "what do you remember", or just telling Stash about a plan). Anything
// else carries on to the normal routing, with the memory saved quietly.
import type { IsoDay, KnowledgeItem, Snapshot, UserState } from '../types';
import { addDays, formatDayMonth, localParts } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { normaliseText } from './rules';
import * as copy from '../copy/memory';
import { activeMemories, asksWhatIRemember, captureMemories, captureNote, noteRequest, eventRoom, forgetRequest, isNeverMind, type Captured, type EventRoom, type MemoryItem, type NoteScreens } from './memory';
import * as styleCopy from '../copy/style';
import * as stsCopy from '../copy/safeToSpend';
import { outingCap, outingPlan } from './safeToSpend';
import { privateModeOn } from '../lock/privateMode';
import { safeToSpendOn } from '../features';
import * as replyCopy from '../copy/replies';
import { forgetStyle, styleLines, styleOf } from './replyStyle';
import { looksLikePromptAttack } from './promptGuard';
import { hasBankDetails } from './prompt';
import { hasCardNumber, looksLikeSecret } from './secretTurn';

/**
 * The screens a note passes (memory.ts captureNote): the same secret and attack screens every other text passes. Review fix 2: no name
 * screen; a note is a pinned message of theirs and reaches a model masked exactly as a turn is (context.ts memoryLinesForPrompt).
 */
export function noteScreens(): NoteScreens {
  return {
    attack: looksLikePromptAttack,
    details: (t) => hasBankDetails(t) || hasCardNumber(t) || looksLikeSecret(t),
  };
}
import * as knowledgeCopy from '../copy/knowledge';
import {
  askForgetAll, captureKnowledge, forgetAllNow, forgetAllScope, forgetKnowledgeRequest, isForgetEverything, knowledgeLinesShown, payeeLineShown,
  readKnowledge, type KnowledgeFind, type KnowledgeRead,
} from './knowledge';

/** The evening-before text goes at 18:00 London; after that a plan for tomorrow gets its figures straight away. */
export const EVE_HOUR = 18;

/** What Stash keeps for anyone, for "what do you know about me" with nothing noted: their name, goals, bank payments and bills. */
export function keptBasics(state: UserState): string[] {
  const name = styleOf(state).callMe ?? state.profile.name.trim().split(/\s+/)[0];
  const goals = state.goals.filter((g) => g.status === 'active' || g.status === 'paused').map((g) => g.name);
  const bankTxns = state.txns.filter((t) => t.type !== 'cash_manual');
  const first = bankTxns.reduce<string | null>((m, t) => (!m || t.date < m ? t.date : m), null);
  const logged = state.txns.length - bankTxns.length;
  return [
    ...(name ? [`Your name: ${name}`] : []),
    ...(first ? [`Your bank payments, from ${formatDayMonth(first as IsoDay)} ${first.slice(0, 4)}, and the bills and pay I spot in them`] : []),
    ...(logged > 0 ? [`${logged === 1 ? 'One spend' : `${logged} spends`} you logged with me`] : []),
    ...(goals.length > 0 ? [`Your goal${goals.length === 1 ? '' : 's'}: ${goals.join(', ')}`] : []),
  ];
}

export function memoriesOf(state: UserState): MemoryItem[] {
  if (!Array.isArray(state.memories)) state.memories = [];
  return state.memories;
}

/**
 * The event day's money, or 'outside' when that day is not in this week's plan (the Sunday
 * review handles a Monday plan from next week's figures). Only today and tomorrow are priced:
 * further ahead the week can still change, so Stash waits for the evening before.
 */
export function roomForDay(snap: Snapshot, eventDay: IsoDay): EventRoom | null | 'outside' {
  const { plan, day } = snap;
  if (eventDay < day.date || eventDay > plan.weekEnd) return 'outside';
  if (eventDay === day.date) return eventRoom(plan.available - day.spentBeforeToday, day.daysLeftIncludingToday);
  if (eventDay === addDays(day.date, 1)) {
    return eventRoom(plan.available - day.spentBeforeToday - day.spentToday, day.daysLeftIncludingToday - 1);
  }
  return 'outside';
}

/**
 * Rules intents a plain plan statement may override: 'going out friday' trips the bills and
 * smalltalk matchers on the word 'out', but it is not a question about either.
 */
const OVERRIDABLE = new Set(['upcoming_bills', 'week_status', 'spend_today', 'smalltalk', 'help', 'explain', 'unknown']);

/**
 * Reads the text into memory. Returns a reply when the text was about memory itself, else null
 * (routing carries on). With a flow waiting for an answer, or a sure rules intent that is a real
 * request (a spend, a goal), a plan in the text is remembered without its own reply.
 */
export function memoryTurn(
  state: UserState, raw: string,
  o: {
    snap: Snapshot; now: Date; flowActive: boolean; rulesSure: boolean; intent: string;
    /** Task 9.3: also read and answer about knowledge (brain/knowledge.ts). The router passes knowledgeOn(); unset = exactly as before. */
    knowledge?: boolean;
  },
): string | null {
  const memories = memoriesOf(state);
  const today = o.snap.today;
  // With a flow waiting for an answer ("forget it" to a goal amount), the flow reads the text. (A
  // "did you mean" menu is not that: it only offers picks, so "forget the drinks" still works.) A
  // forget that matches nothing saved is not for memory either: routing carries on.
  if (!o.flowActive || (state.flow?.type === 'clarify' && namesATarget(raw))) {
    // A bare "forget it" is "never mind": nothing is deleted (with a flow open, the gate above keeps it for the flow).
    if (isNeverMind(raw)) return copy.neverMind();
    // Run 8, question 122 (knowledge on only): "forget everything" asks first, with what will go; the router reads the yes. With
    // nothing saved at all it carries on exactly as before (nothing to forget, so no question).
    if (o.knowledge && isForgetEverything(raw)) {
      const ask = forgetAllAsk(state, today);
      if (ask) { askForgetAll(state, o.now); return ask; }
    }
    const kept = [...memories];
    const forgot = forgetRequest(memories, raw, o.now);
    scrubForgotten(state, kept.filter((m) => !memories.includes(m)), today, o.now);
    if (o.knowledge) {
      // "forget my Clubcard", "forget Tesco", "forget my bank details", and "forget everything" across memories and knowledge.
      const known = forgetKnowledgeRequest(state, raw, o.now);
      scrubKnowledgeTaught(state, known?.items ?? []);
      if (forgot !== null || known !== null) {
        dropForgotten(state);
        if (isForgetEverything(raw)) dropClosedOwes(state);
        return knowledgeCopy.knowledgeForgotten({
          removed: (forgot ?? 0) + (known?.items.length ?? 0), namedPayee: known?.namedPayee ?? false, payeeRemoved: known?.payee ?? false,
        });
      }
    } else if (forgot !== null) {
      if (isForgetEverything(raw)) { dropClosedOwes(state); forgetStyle(state); }
      return copy.forgotten(forgot);
    } else if (isForgetEverything(raw) && forgetStyle(state)) {
      return copy.forgotten(1); // quality push: only how they like replies was kept, and it goes
    }
    // Hardening round 6 X item 3: "forget everything" and nothing above was saved. Answered here, by rule and truthfully, never by a
    // model. Closed owe notes (paid or cancelled) still go, as with every "forget everything"; then it says it forgot them.
    if (isForgetEverything(raw)) {
      const closed = (state.owes ?? []).filter((r) => r.status !== 'open').length;
      if (closed > 0) { dropClosedOwes(state); return knowledgeCopy.FORGET_ALL_DONE; }
      return copy.NOTHING_TO_FORGET;
    }
  }
  if (asksWhatIRemember(raw)) {
    // Quality push: how they like replies is its own short list (brain/replyStyle.ts).
    const style = styleLines(styleOf(state), { forChat: true });
    const payee = o.knowledge ? payeeLineShown(state.payee) : null;
    const parts = [
      ...copy.rememberedParts(activeMemories(memories, today), today),
      ...(o.knowledge ? knowledgeLinesShown(state) : []),
      ...(payee ? [payee.charAt(0).toUpperCase() + payee.slice(1)] : []),
    ];
    // (Terra test, 20 Nov 2026: "what do you know about me" got "Nothing yet." from an account with a bank's payments, goals and a name.
    // With nothing noted, what Stash does keep is said: no figure, no bank's name, nothing private mode locks.)
    if (parts.length === 0 && style.length === 0) return copy.keptBasics(keptBasics(state));
    if (!o.knowledge) return copy.remembered(activeMemories(memories, today), today, style);
    return knowledgeCopy.rememberedAll(parts, style);
  }
  // Quality push: "remember that I get paid on the 25th" is kept in their own words (memory.ts captureNote). While a flow waits for its
  // answer the text is that answer (as for plans below), so it is not read as a note.
  if (!(o.flowActive && state.flow?.type !== 'clarify')) {
    const note = captureNote(memories, raw, o.now, noteScreens());
    if (note) return 'saved' in note ? styleCopy.noteSaved(note.saved.label) : styleCopy.noteRefused(note.refused);
  }

  // FAIL-SAFE (a user's sentence): while a flow is waiting for its answer ("What's it for?"), the text IS that answer, so nothing
  // in it is saved as a plan or a fact ("party on saturday" names the goal; it is not a Saturday plan). A call-off still applies
  // ("not going out friday anymore" must stop the evening text even while a goal flow is open for days). A "did you mean" menu is
  // not an answer (it only offers picks), so a new sentence is still read in full.
  const answeringAFlow = o.flowActive && state.flow?.type !== 'clarify';
  const got: Captured = captureMemories(memories, raw, today, o.now, { cancelOnly: answeringAFlow });
  // Task 9.3: loyalty cards, usual shops, "stop asking about", household. FAIL-SAFE (a user's sentence): while a flow or a question
  // is waiting, the text is most likely its answer, so only a "stop asking about ..." is kept. Saving never ends the turn on its own:
  // "got a clubcard, spent £12 at tesco" saves the card quietly and the spend is read as usual.
  const known: KnowledgeRead | null = o.knowledge
    ? captureKnowledge(state, raw, o.now, { answeringSomething: o.flowActive || state.questions.some((q) => q.status === 'asked') })
    : null;
  if (o.flowActive) return null;
  const mayAnswer = !o.rulesSure || OVERRIDABLE.has(o.intent);
  if (got.cancelled.length > 0) return mayAnswer ? copy.eventOff() : null;
  // The text only told Stash something it keeps: one short line. Anything else in it (a spend, a question) and routing carries on.
  // Run 7 tester, defect 5: a text that is only "stop asking about Tesco" is never the answer to the waiting question (the rules read
  // any sentence as one while it waits); the stop was saved above and has closed the question it covers, so it is said back.
  // (Run 8, question 121: "you can ask about Tesco again" is an instruction about asking too, never an answer.)
  const stopsOnly = !!known && known.only && known.finds.every((f) => f.kind === 'no_ask' || f.kind === 'ask_again');
  if (known && known.only && (mayAnswer || (stopsOnly && o.intent === 'answer'))) return knowledgeCopy.knowledgeNoted(known.finds);
  const ev = got.saved.find((m) => m.kind === 'event' && m.day);
  if (!ev || !ev.day || !got.eventOnly || !mayAnswer) return null;

  const tomorrow = addDays(today, 1);
  const lateForEve = ev.day === tomorrow && localParts(o.now, timeZoneFor(state.profile)).hour >= EVE_HOUR;
  if (ev.day === today || lateForEve) {
    ev.nudgedAt = o.now.toISOString();
    const room = roomForDay(o.snap, ev.day);
    if (room === 'outside') return copy.eventReviewLine({ label: ev.label, room: null });
    // Owner, 3 Dec 2026 (SAFE_TO_SPEND_ENABLED=1 only; unset, or nothing to work a figure from: the reply as before): what a day out
    // like this usually costs them, and what to aim for so the rest of the week still works (brain/safeToSpend.ts outingPlan).
    // Never more than the money they hold (the balance cap). In private mode a figure worked from the balance is not said here.
    const cap = safeToSpendOn() ? outingCap(state, o.snap) : undefined;
    const outing = safeToSpendOn() && !(cap !== undefined && privateModeOn(state)) ? outingPlan(o.snap, ev.day, ev.label, { cap }) : null;
    if (outing) return stsCopy.outingNow({ label: ev.label, plan: outing, lead: ev.day === today ? 'today' : 'tomorrow' });
    return copy.eventNow({ label: ev.label, room, lead: ev.day === today ? 'today' : 'tomorrow' });
  }
  ev.promised = true; // the reply says "I'll text you ...": that text is owed
  return copy.eventNoted({ label: ev.label, day: ev.day, today });
}

/** The "forget everything" ask, or null when there is nothing to forget (no plans or facts, no knowledge, no baskets, no payee). */
function forgetAllAsk(state: UserState, today: IsoDay): string | null {
  const memories = memoriesOf(state);
  const scope = forgetAllScope(state);
  const remembered = [...copy.rememberedParts(activeMemories(memories, today), today), ...styleLines(styleOf(state), { forChat: true })];
  // Plans that are past their day are not listed by "what do you remember" but still go: they are named as old plans.
  if (remembered.length === 0 && memories.some((m) => m.status === 'active')) remembered.push('old plans');
  if (remembered.length === 0 && scope.knowledge.length === 0 && scope.basketCount === 0 && !scope.payee) return null;
  return knowledgeCopy.forgetAllAsk({ remembered, scope });
}

/**
 * Run 8, question 122: the exact yes to "Reply yes to forget all of it." (the router checks the yes and its time). Every plan and fact,
 * everything Stash knows but a "stop asking about", the saved baskets and the bank details or pay link for splits go.
 */
export function forgetEverythingNow(state: UserState, now: Date): string {
  forgetRequest(memoriesOf(state), 'forget everything', now);
  forgetAllNow(state, now);
  dropForgotten(state);
  dropClosedOwes(state);
  forgetStyle(state); // quality push: how they like replies goes too
  return knowledgeCopy.FORGET_ALL_DONE;
}

// ---- Run 9 task 24.1: "forget" deletes, it does not hide (privacy policy section 5) -------------------------------------------
//
// Always on (a privacy fix): with every switch unset there is no knowledge and no owe note, so nothing here changes anything.

/**
 * Deletes every knowledge item marked forgotten (knowledge.ts marks them; this takes them out of the record), apart from two kinds
 * that hold an instruction, not something about the person:
 *  - a no_ask item: a forgotten one is the marker of "you can ask about Tesco again" (knowledge.ts reopenAsk), which shouldAsk reads;
 *  - a usual_basket item: a forgotten one stays as a bare marker (shop key only, its items wiped) so the forgotten basket is never
 *    worked out again from the same receipts (basketAsk.ts usualItems). FAIL-SAFE: a marker costs a basket line not offered; without
 *    it the basket the person asked Stash to forget would come back.
 */
export function dropForgotten(state: UserState): void {
  const list = state.knowledge;
  if (!Array.isArray(list)) return;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const k = list[i];
    if (k.status !== 'forgotten' || k.kind === 'no_ask') continue;
    if (k.kind === 'usual_basket') { k.value = ''; continue; }
    list.splice(i, 1);
  }
}

/**
 * "Forget everything" (the yes, or the one-step forget with knowledge off) deletes every CLOSED owe note (paid or cancelled), with the
 * friend's name on it. Open notes stay: they are live reminders the person set, and the ask never named them. An undo of an older owe
 * change then finds no record and says so (oweTurn.ts undoOwe returns null).
 */
export function dropClosedOwes(state: UserState): void {
  const list = state.owes;
  if (!Array.isArray(list)) return;
  for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].status !== 'open') list.splice(i, 1);
  // The undo history held a copy of each deleted note (its friend's name too). The entry stays in place, so a bare "undo" never
  // reaches past it to an older change, but it is emptied and marked done: nothing of the note is left and nothing is put back.
  const kept = new Set(list.map((r) => r.id));
  for (const u of state.undo ?? []) {
    if (u.change.kind !== 'owe' || kept.has(u.change.oweId)) continue;
    u.change.name = '';
    u.change.before = null;
    u.undone = true;
  }
}

/**
 * Production readiness (R3-3): a forgotten note is gone from the conversation a model reads too. The person's message that made it
 * ("remember that my sister's wedding costs me £400") and Stash's message that said it back ("Got it, I'll remember: ...", or a "what do
 * you remember" list naming it) keep their place in the thread but lose their words (copy.FORGOTTEN_PLACEHOLDER), as payee details do.
 */
function scrubForgotten(state: UserState, gone: MemoryItem[], today: IsoDay, now: Date): void {
  if (gone.length === 0) return;
  const keys = new Set(gone.map((m) => m.key));
  const labels = gone.map((m) => m.label.toLowerCase()).filter((l) => l.length >= 3);
  const made = (text: string): boolean => {
    const what = noteRequest(text);
    if (what !== null && keys.has(`note:${normaliseText(what)}`)) return true;
    const got = captureMemories([], text, today, now);
    return got.saved.some((m) => keys.has(m.key));
  };
  for (const msg of state.inbox) {
    if (msg.text === replyCopy.FORGOTTEN_PLACEHOLDER || !made(msg.text)) continue;
    msg.text = replyCopy.FORGOTTEN_PLACEHOLDER;
    const said = state.outbox.find((x) => x.at >= msg.at && Date.parse(x.at) - Date.parse(msg.at) <= 120_000 && x.text.startsWith("Got it, I'll remember"));
    if (said) said.text = replyCopy.FORGOTTEN_PLACEHOLDER;
  }
  for (const x of state.outbox) if (labels.some((l) => x.text.toLowerCase().includes(l))) x.text = replyCopy.FORGOTTEN_PLACEHOLDER;
}

/**
 * Builder F (R3-3 for knowledge, as scrubForgotten does for notes): a forgotten loyalty card, usual shop or household leaves the thread a
 * model reads too. Each inbox message that taught it becomes FORGOTTEN_PLACEHOLDER, and so does Stash's "Got it, ..." line for it sent
 * within 2 minutes after. Turn count unchanged.
 */
function scrubKnowledgeTaught(state: UserState, gone: readonly KnowledgeItem[]): void {
  if (gone.length === 0) return;
  const keys = new Set(gone.map((k) => `${k.kind}:${k.key}`));
  const keyOf = (f: KnowledgeFind): string | null =>
    f.kind === 'loyalty' ? `loyalty:${f.scheme}` : f.kind === 'usual_shop' ? `usual_shop:${f.shopKey}` : f.kind === 'household' ? 'household:household' : null;
  for (const msg of state.inbox) {
    if (msg.text === replyCopy.FORGOTTEN_PLACEHOLDER) continue;
    const finds = readKnowledge(msg.text).finds;
    if (!finds.some((f) => { const k = keyOf(f); return k !== null && keys.has(k); })) continue;
    msg.text = replyCopy.FORGOTTEN_PLACEHOLDER;
    const noted = knowledgeCopy.knowledgeNoted(finds);
    const said = state.outbox.find((x) => x.at >= msg.at && Date.parse(x.at) - Date.parse(msg.at) <= 120_000 && x.text === noted);
    if (said) said.text = replyCopy.FORGOTTEN_PLACEHOLDER;
  }
}

/**
 * Would this text change or ask about memory (a plan, a fact, a call-off, forget, "what do you
 * remember")? Checked on a copy, so nothing is saved. The router uses it to answer a waiting
 * yes/no question before the memory part of "yes, going out friday".
 */
export function touchesMemory(state: UserState, raw: string, today: IsoDay, now: Date): boolean {
  const copyOf: MemoryItem[] = structuredClone(memoriesOf(state));
  if (forgetRequest(copyOf, raw, now) !== null || asksWhatIRemember(raw) || noteRequest(raw) !== null) return true;
  const got = captureMemories(copyOf, raw, today, now);
  return got.saved.length > 0 || got.cancelled.length > 0;
}

/** "forget the drinks" / "forget everything": a named target. A bare "forget it" / "forget that" is not. */
function namesATarget(raw: string): boolean {
  const m = normaliseText(raw).match(/^(?:please |pls |can you |could you )?(?:forget|don'?t remember|delete|stop remembering)\s+(.*)$/);
  if (!m) return false;
  if (/\b(?:everything|all|all of it)\b/.test(m[1])) return true;
  return m[1].replace(/\b(?:about|the|my|that|it|this|please|pls)\b/g, ' ').trim() !== '';
}
