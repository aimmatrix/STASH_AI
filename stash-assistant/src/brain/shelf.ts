// Owner test, 21 Nov 2026 (iMessage, 23:32-23:35 UTC 20 Nov): "Got it: Muhammad usman, account ending 4321. Put it on your split pages?"
// was asked, a £1 transfer came in between, and the owner's inline "Yes" to the pay-back question got "That question has closed";
// "Put it in split pages" then got "I'm not sure". Owner: replying to an earlier text should work, coming back later should carry on
// where you left off, and when someone sends a lot at once each question can be answered by replying to it.
//
// The shelf: a question set aside UNANSWERED (another flow took over, or a text of its own let it go) is kept here for SHELF_KEEP_MS
// instead of being thrown away. It is picked back up by:
//  - an inline reply to the very message that asked it (router.ts resumeInline): the answer is read as that question's;
//  - "where were we" / "what was the question" with nothing open (router.ts repeatQuestionTurn);
//  - once, after the flow that silently replaced it is over (router.ts reofferShelved): "Still open from earlier: …".
// SAFE DIRECTION for money: a send-money read-back picked back up is ALWAYS asked again, fresh, before anything happens: an old yes never
// confirms a payment, and bank approval remains the consent. A question that was answered (yes, no, a number, a way out) is never shelved.
// Rules only; nothing here is sent to a model. A send's details stay sealed (bank/vault.ts) on the shelf exactly as in the flow.
import type { FlowState, IsoTime, OutboundMessage, ShelvedFlow, UserState } from '../types';

/** How long a set-aside question can be picked back up. */
export const SHELF_KEEP_MS = 24 * 60 * 60 * 1000;
/** At most this many set-aside questions are kept (the oldest goes first). */
export const SHELF_MAX = 5;

/**
 * Flows that can be set aside and picked back up. Not the set-up questions' free-text answer (questions keep their own ledger), a
 * correction's "What should it be?" (redo: it is about the change just made) or a basket question (its own question ledger). A "did you
 * mean" menu only when another flow replaced it (its words may have been its answer).
 */
const SHELF_TYPES = new Set<FlowState['type']>([
  'payee', 'send_money', 'split', 'goal', 'undo_confirm', 'leftover', 'same_payment', 'shortfall', 'plan_build', 'plan_suggest', 'plan_offer',
  'receipt_log', 'screenshot', 'owe', 'clarify',
]);

/** A flow's tag key, as its asking message carries it (router.ts flowKey). */
export function shelfKey(flow: FlowState): string {
  return flow.type === 'free_text_answer' ? `q:${flow.questionId}` : `flow:${flow.type}`;
}

/** The newest message that asked this very flow (tagged with its key and its own time), or undefined. */
export function askingMessage(state: Pick<UserState, 'outbox'>, flow: FlowState): OutboundMessage | undefined {
  if (!flow.at) return undefined;
  const key = shelfKey(flow);
  for (let i = state.outbox.length - 1; i >= 0; i -= 1) {
    const m = state.outbox[i];
    if (m.asks?.key === key && m.asks.flowAt === flow.at) return m;
  }
  return undefined;
}

/** Can this flow be set aside now, so a reply to its question picks it back up? */
export function shelvable(state: Pick<UserState, 'outbox'>, flow: FlowState | undefined, how: ShelvedFlow['how']): flow is FlowState {
  if (!flow?.at || !SHELF_TYPES.has(flow.type)) return false;
  if (flow.type === 'clarify' && how !== 'replaced') return false;
  return !!askingMessage(state, flow);
}

/** Drops what is too old to pick back up. */
export function pruneShelf(state: Pick<UserState, 'shelf'>, now: Date): void {
  if (!state.shelf) return;
  const kept = state.shelf.filter((e) => now.getTime() - Date.parse(e.at) <= SHELF_KEEP_MS);
  if (kept.length) state.shelf = kept;
  else delete state.shelf;
}

/** Sets a flow aside (once; the same question set aside again only moves to the top). True when it went on the shelf. */
export function shelve(state: Pick<UserState, 'outbox' | 'shelf'>, flow: FlowState | undefined, how: ShelvedFlow['how'], now: Date): boolean {
  if (!shelvable(state, flow, how)) return false;
  pruneShelf(state, now);
  const key = shelfKey(flow);
  const { notCaught: _drop, ...clean } = flow as FlowState & { notCaught?: true };
  const rest = (state.shelf ?? []).filter((e) => !(e.key === key && e.flowAt === flow.at));
  state.shelf = [...rest, { key, flowAt: flow.at!, flow: clean as FlowState, at: now.toISOString(), how }].slice(-SHELF_MAX);
  return true;
}

/** The set-aside question a message asked (by its tag), while it can still be picked back up. */
export function shelvedFor(state: Pick<UserState, 'shelf'>, key: string, flowAt: string, now: Date): ShelvedFlow | undefined {
  return (state.shelf ?? []).find((e) => e.key === key && e.flowAt === flowAt && now.getTime() - Date.parse(e.at) <= SHELF_KEEP_MS);
}

/** The newest set-aside question still kept (and younger than `maxMs`, when given). */
export function newestShelved(state: Pick<UserState, 'shelf'>, now: Date, maxMs = SHELF_KEEP_MS): ShelvedFlow | undefined {
  const list = state.shelf ?? [];
  for (let i = list.length - 1; i >= 0; i -= 1) if (now.getTime() - Date.parse(list[i].at) <= Math.min(maxMs, SHELF_KEEP_MS)) return list[i];
  return undefined;
}

/**
 * Makes `flow` the open flow again on a fresh clock: every message that asked it is re-tagged with the new time (so an inline reply to
 * the original bubble answers it), and `flowAsk` says it was asked as of `outMark` (nothing Stash sent before this turn closes it).
 */
export function reopen(state: UserState, flow: FlowState, at: IsoTime, outMark: number): FlowState {
  const key = shelfKey(flow);
  const was = flow.at;
  const { notCaught: _drop, ...clean } = flow as FlowState & { notCaught?: true };
  const open = { ...clean, at } as FlowState;
  if (was) for (const m of state.outbox) if (m.asks?.key === key && m.asks.flowAt === was) m.asks = { key, flowAt: at };
  state.flow = open;
  state.flowAsk = { type: open.type, flowAt: at, out: outMark };
  return open;
}

/**
 * Picks a set-aside question back up: it comes off the shelf and is the open flow again (reopen). Whatever was open instead is set aside
 * in its place (it is being interrupted now). Returns the flow now open.
 */
export function restoreShelved(state: UserState, entry: ShelvedFlow, now: Date, outMark: number): FlowState {
  state.shelf = (state.shelf ?? []).filter((e) => e !== entry);
  if (!state.shelf.length) delete state.shelf;
  if (state.flow) shelve(state, state.flow, 'replaced', now);
  return reopen(state, entry.flow, now.toISOString(), outMark);
}
