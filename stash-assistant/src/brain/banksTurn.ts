// Run 9 task 21.1 (R2): the bank commands in the chat. MULTI_BANK_ENABLED=1 only: unset, banksTurn returns null before reading anything,
// so the router behaves exactly as before. The router asks this before the BANK_REQUIRED gate (brain/bankRequired.ts), so a locked-out
// person can still list, add and remove banks (run 9 task 20.3).
//
//   "link another bank" / "add a bank" / "connect my other bank" -> the add-a-bank link page (brain/linking.ts addBankUrl)
//   "my banks"                                                    -> one line per bank: working, or needs reconnecting
//   "remove Monzo" / "disconnect my bank" / "remove bank"         -> "Are you sure? Reply REMOVE to disconnect Monzo."
//        REMOVE, or a plain yes ("yep", "yes do it", "remove it"), within BANK_REMOVE_CONFIRM_MS removes it; a plain no keeps it with one
//        line; anything else ends the request and is read as usual. With several banks and no name: which one (one question).
//        (Owner phone test, 30 Nov 2026: "Yep" to "Are you sure?" silently cancelled and Monzo stayed. A yes to that question is a yes.)
//   Removing: revoked at the provider (best effort), the credential and the record dropped, the payments already stored kept, nothing
//   read again (bank/sync.ts removeBank). The last bank with BANK_REQUIRED=1: Stash says it needs a bank and sends a link.
//
// FAIL-SAFE (a user's sentence): each command is the WHOLE message. "remove <name>" is ours only when <name> is one of their banks (or a
// plain "bank"): "remove the gym budget" names no bank, so it is not read here. Nothing is removed on anything but an in-time REMOVE or
// plain yes, answered to that question (never a yes inline-replying to an older message, never "yes but…").
// Nothing here stores, logs or sends what they wrote.
import type { BankSync, Deps, OutboundKind, UserState } from '../types';
import { balanceOn, bankRequiredOn } from '../features';
import { accountsAsk } from './balanceTurn';
import { BANK_REMOVE_CONFIRM_MS, MAX_BANKS, bankById, bankLabel, banksOf, ensureIds, multiBankOn } from '../bank/banks';
import { removeBank } from '../bank/sync';
import * as bc from '../copy/banks';
import { addBankUrl } from './linking';
import { plain } from './stop';
import { syncBankPause } from '../billing/bankPause';
import { paymentsBackLine } from '../copy/linking';
import { passkeyOn } from '../lock/config';
import { NOTICE_NOT_YOU } from '../copy/security';
import { bankNamedIn } from '../bank/payeeBank';
import { namesInstitution } from '../engine/moves';
import { speechAct } from './speechAct';
import { yesNoOf } from './rules';
import { ADD_BANK as ADD_BANK_HOW } from '../copy/openChat';

export interface BanksTurnResult { reply: string; kind: OutboundKind }

const ADD_RE = /^(?:please )?(?:link|add|connect)(?: (?:another|an other|a|my other|one more|a second|a new|my second|other|my new))? bank(?: account)?(?: please| too| as well)?$/;
/**
 * Owner phone test, 17 Nov 2026: "i want to connect my monzo too", "how do I link another bank", "can I add my barclays". Review fix
 * (17 Nov 2026, finding 3): this sends a live link and retires the last one, so it is read only when the words are plainly about a bank:
 *   - a linking verb, then the word "bank" ("link my bank", "connect my other bank account", "add a new bank");
 *   - a linking verb, then "account" with a word that makes it a bank account ("connect another account", "link my savings account");
 *   - a linking verb, then a real bank's name the code knows ("connect my monzo", "add my halifax": engine/moves.ts INSTITUTIONS,
 *     bank/payeeBank.ts bankNamedIn) and nothing else.
 * Never "link my card", "connect my spotify", "plug in my phone", "i need to connect", "link my partner", "hook up my mates", "link my
 * account" (no word that says bank), and never a figure ("add £20…").
 */
const ASK_LEAD = /^(?:(?:i want to|i wanna|i'?d like to|id like to|can i|can you|could you|how do i|how can i|let me|help me|i need to|please) )+/;
const ADD_TAIL = /(?: (?:too|as well|also|please|pls|now|to stash|to this|to you))+$/;
const ADD_VERB = /^(?:link|connect|hook up|plug in|add)(?: up)? (.+)$/;
const ADD_DET = /^(?:(?:another|an other|one more|a second|a new|my other|my second|my new|other|my|a|an|the) )?/;
const BANK_ACCOUNT_WORD = /^(?:another|an other|one more|a second|a new|my other|my second|my new|other|second|new|current|savings?|saver|joint|business|bank|isa)$/;

function addAsked(t: string): boolean {
  if (/\d/.test(t)) return false;
  const m = ADD_VERB.exec(t.replace(ASK_LEAD, '').replace(ADD_TAIL, '').trim());
  if (!m) return false;
  const det = ADD_DET.exec(m[1])![0].trim();
  const rest = m[1].slice(ADD_DET.exec(m[1])![0].length).trim();
  if (/^(?:(?:[a-z&-]+ ){0,2})?bank(?:s| account| accounts)?$/.test(rest)) return true; // "my bank", "my monzo bank", "another bank account"
  const acct = /^(?:([a-z&-]+(?: [a-z&-]+)?) )?accounts?$/.exec(rest);
  if (acct) {
    const before = [det.replace(/^(?:my|a|an|the)$/, ''), acct[1] ?? ''].join(' ').trim();
    return before !== '' && (BANK_ACCOUNT_WORD.test(before) || before.split(' ').some((w) => BANK_ACCOUNT_WORD.test(w)) || isBankName(acct[1] ?? ''));
  }
  return isBankName(rest);
}

/** A real bank's name and nothing else ("monzo", "first direct", "bank of scotland"). */
function isBankName(s: string): boolean {
  const w = s.trim();
  if (!w || w.split(' ').length > 3) return false;
  if (/\b(?:card|credit card)\b/.test(w)) return false;
  return bankNamedIn(w) !== undefined || (namesInstitution(w) && !/\b(?:card|cards)\b/i.test(w));
}

/** "my banks", "what banks ?", "which banks are connected", "show my banks" (owner phone test, 17 Nov 2026: widened). */
const LIST_RE = /^(?:(?:show|list|see|check)(?: me)?(?: all)?(?: of)? my (?:linked |connected )?banks|my (?:linked |connected )?banks|banks|how many banks(?: (?:have i|do i have|are)(?: got)?(?: linked| connected| added)?)?(?: (?:linked|connected))?|(?:which|what|wat) banks?(?: (?:have i|do i have|are|r|did i|have you got|do you have)(?: got)?(?: linked| connected| added| set up| hooked up)?)?(?: (?:linked|connected))?(?: (?:atm|rn|now|currently|for me))?)$/;
const REMOVE_RE = /^(?:please )?(?:remove|disconnect|unlink)(?: my| the)? (.+?)(?: bank account| bank| account)?(?: please)?$/;
/** A bare LINK from someone who removed their last bank: the add-a-bank page (they have no re-link to send). */
const LINK_RE = /^(?:link|new link|link my bank|link a bank|send (?:it|the link) again|resend)$/;
/** REMOVE itself, or the same said in words ("remove it", "yes remove it", "disconnect monzo" is read below by name). */
const CONFIRM_RE = /^(?:(?:yes|yeah|yep|ok|okay|sure) )?(?:remove|disconnect|unlink)(?: it| (?:the |my )?bank)?(?: please| pls)?$/;
const NO_RE = /^(?:no|nope|nah|cancel|never ?mind|dont|do not|keep it|no thanks|no thank you)$/;
const GENERIC_NAMES = new Set(['bank', 'banks', 'bank account', 'account', 'my bank']);

const words = (s: string): string[] => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);

/** The banks a name could mean: every word of the name is a word of the bank's label ('monzo' is 'Monzo', 'lloyds' is 'Lloyds Bank'). */
function banksNamed(state: UserState, name: string): BankSync[] {
  const want = words(name).filter((w) => w !== 'bank');
  if (want.length === 0) return [];
  return banksOf(state).filter((b) => {
    const have = new Set(words(bankLabel(state, b)));
    return want.every((w) => have.has(w));
  });
}

/** "remove monzo" / "disconnect monzo" said again as the answer: the same bank the question named. */
function sameBankNamed(state: UserState, rec: BankSync, t: string): boolean {
  const m = t.match(REMOVE_RE);
  if (!m) return false;
  const named = banksNamed(state, m[1].trim());
  return named.length === 1 && named[0].id === rec.id;
}

export interface BanksCtx {
  deps: Deps; now: Date;
  /**
   * Run 9 task 21.3 (STOP_BANK_ENABLED=1, from brain/stop.ts): the person has texted STOP. Only REMOVE BANK ("remove Monzo", "remove
   * bank") and the answer to its "Reply REMOVE" are read; anything else is null (a stopped person gets no reply). Removing the last
   * bank then never sends a link.
   */
  stopped?: boolean;
  /**
   * Review finding 5: a bare answer EXACTLY inline-replying to an older Stash message: never the answer to "Reply REMOVE" (the request
   * lets go, as for any other text, and the text is read on).
   */
  answerElsewhere?: boolean;
}

/** The router's hook. Null = not a bank command (always, with the switch unset). It may write the state. */
export async function banksTurn(state: UserState, raw: string, ctx: BanksCtx): Promise<BanksTurnResult | null> {
  if (!multiBankOn()) return null;
  if (state.onboarding && state.onboarding.step !== 'done') return null; // still signing up: the link step is theirs
  const t = plain(raw);
  if (ensureIds(state)) ctx.deps.store.put(state);

  // An open "Reply REMOVE" is answered (or let go) by this very message, whatever it is.
  const ask = state.bankRemoveAsk;
  if (ask) {
    delete state.bankRemoveAsk;
    const at = Date.parse(ask.at);
    const live = Number.isFinite(at) && ctx.now.getTime() - at >= 0 && ctx.now.getTime() - at <= BANK_REMOVE_CONFIRM_MS;
    const rec = bankById(state, ask.id);
    const yesNo = yesNoOf(raw);
    const confirmed = CONFIRM_RE.test(t) || yesNo === 'confirm' || (rec !== undefined && sameBankNamed(state, rec, t));
    if (rec && confirmed && live && !ctx.answerElsewhere) return remove(state, rec, ctx);
    if (rec && (NO_RE.test(t) || yesNo === 'decline') && !ctx.answerElsewhere) return { reply: bc.removeKept(bankLabel(state, rec)), kind: 'reply' };
    // Anything else: the request is over and the text is read as usual (below, then the rest of the router).
  }

  const banks = banksOf(state);
  if (ctx.stopped) return removeAskTurn(state, t, banks, ctx);
  if (ADD_RE.test(t) || addAsked(t) || (LINK_RE.test(t) && banks.length === 0 && state.bankRemovedAt)) {
    if (banks.length >= MAX_BANKS) return { reply: bc.tooMany(MAX_BANKS), kind: 'reply' };
    // Second review (17 Nov 2026): a question is never a command. "can I add another bank?", "how do I link another bank", "add another
    // bank?" get how to do it, and no link (a link retires the last one); "don't add…", "my mate said add a bank", "what if I link…"
    // get the same. A request to Stash ("can you add my barclays", "add another bank") still gets the link.
    const act = speechAct(raw);
    const request = /^(?:please |pls )?(?:can|could|would|will) (?:you|u)\b/.test(t) && !/\?/.test(raw);
    if (act.negated || act.reported || act.hypothetical || (act.question && !request)) return { reply: ADD_BANK_HOW, kind: 'reply' };
    return { reply: bc.addLink(addBankUrl(ctx.deps, state), banks.length === 0), kind: 'link' };
  }
  // (With BALANCE_ENABLED unset there is no accounts answer: "my accounts" gets this list, which names no figure.)
  if (LIST_RE.test(t) || (!balanceOn() && accountsAsk(raw)?.scope === 'all')) {
    return { reply: bc.banksList(banks.map((b) => ({ label: bankLabel(state, b), working: b.status === 'ok', accounts: b.accounts.length })), { accountsAnswer: balanceOn() }), kind: 'reply' };
  }
  return removeAskTurn(state, t, banks, ctx);
}

/** "remove Monzo" / "disconnect my bank" / "remove bank": the one confirmation question (or which bank). Null when it names no bank of theirs. */
function removeAskTurn(state: UserState, t: string, banks: BankSync[], ctx: BanksCtx): BanksTurnResult | null {
  const m = t.match(REMOVE_RE);
  if (m) {
    const name = m[1].trim();
    const generic = GENERIC_NAMES.has(name);
    const named = generic ? banks : banksNamed(state, name);
    if (named.length === 0) return generic ? { reply: bc.banksList([]), kind: 'reply' } : null; // not one of their banks: not ours
    if (named.length > 1) return { reply: bc.removeWhich(named.map((b) => bankLabel(state, b))), kind: 'question' };
    state.bankRemoveAsk = { id: named[0].id!, at: ctx.now.toISOString() };
    return { reply: bc.removeAsk(bankLabel(state, named[0])), kind: 'question' };
  }
  return null;
}

/**
 * Security S6.4 (PASSKEY_ENABLED=1 only): "Not you? Reply NOT ME." as its own line on the removal's own confirmation (which already says
 * which bank was disconnected): the reply to their own REMOVE, never a message of its own. Unset: the reply exactly as before.
 */
const withNotice = (reply: string): string => (passkeyOn() ? `${reply}\n${NOTICE_NOT_YOU}` : reply);

async function remove(state: UserState, rec: BankSync, ctx: BanksCtx): Promise<BanksTurnResult> {
  const label = bankLabel(state, rec);
  const out = await removeBank(ctx.deps, state, rec.id!, ctx.now);
  if (banksOf(state).length === 0 && bankRequiredOn() && !ctx.stopped) {
    return { reply: withNotice(bc.removeDoneNeedBank(label, addBankUrl(ctx.deps, state))), kind: 'link' };
  }
  // Run 9 task 22.1 (BANK_REQUIRED=1 only): removing the broken bank while another works lifts the lock: a bank-lock pause is resumed now.
  const payments = paymentsBackLine(await syncBankPause(ctx.deps, state, ctx.now, { immediate: true }));
  return { reply: withNotice(bc.removeDone(label, { revokeFailed: out?.revoked === 'failed', payments })), kind: 'reply' };
}
