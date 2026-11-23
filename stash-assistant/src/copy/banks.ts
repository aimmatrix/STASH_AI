// Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the words for more than one bank. One or two short plain sentences each, one question at most.
// Run 9 task 21.2 (CONSENT_WARN_ENABLED=1) and 21.3 (STOP_BANK_ENABLED=1): the estimated re-approval ask and the STOP / START bank lines.
import type { IsoDay } from '../types';
import { day, listBlock } from './format';

/** "link another bank": the add-a-bank link page. With no bank linked yet (first, or after removing the last) it is not "another". */
export function addLink(url: string, first = false): string {
  return first
    ? `Here's your link to connect your bank. It takes a minute:\n${url}`
    : `Here's your link to add another bank. It takes a minute:\n${url}`;
}

/** The person already has MAX_BANKS banks. */
export function tooMany(max: number): string {
  return `You can link up to ${max} banks. Reply "remove" and a bank's name to make room for another.`;
}

/** A new bank was added beside the others. */
export function bankAdded(label: string): string {
  return `${label} is linked too. I'll read it alongside your other bank from now on.`;
}

/** The same bank was linked again: the new connection replaced the old one. */
export function bankReplaced(label: string): string {
  return `${label} was already linked, so I've swapped in the new connection.`;
}

/**
 * "my banks": one line per bank with how many accounts it reads and its state. Owner phone test, 17 Nov 2026 ("• MOCK: working" said
 * nothing useful): the accounts are counted, and with balances on, the last line points at "my accounts" for each one's balance.
 */
export function banksList(rows: { label: string; working: boolean; accounts?: number }[], o: { accountsAnswer?: boolean } = {}): string {
  if (rows.length === 0) return 'You have no bank linked right now. Reply "add a bank" to link one.';
  const count = (n?: number): string => (n === undefined ? '' : n === 1 ? '1 account, ' : `${n} accounts, `);
  const lines = rows.map((r) => `${r.label}: ${count(r.accounts)}${r.working ? 'working' : 'needs reconnecting'}`);
  // (Polish run, rig A row 5: the shared list layout, a blank line after the heading like every other list.)
  // R8-13 (23 Nov 2026): a bank that needs reconnecting says how (router.ts relinkRequest answers "reconnect").
  const closing = [rows.some((r) => !r.working) && RECONNECT_LINE, o.accountsAnswer && 'Text "my accounts" to see each balance.'].filter(Boolean).join('\n');
  return listBlock('Your banks:', lines, closing || null);
}

/** R8-13: the closing line of the bank list when a bank needs reconnecting. */
export const RECONNECT_LINE = 'Text "reconnect" and I\'ll send a new link.';

/** "remove Monzo": the one confirmation question. */
export function removeAsk(label: string): string {
  return `Are you sure? Reply REMOVE to disconnect ${label}.`;
}

/** "remove bank" with several banks and no name: which one. */
export function removeWhich(labels: string[]): string {
  const opts = labels.map((l) => `"remove ${l}"`);
  const list = opts.length === 2 ? `${opts[0]} or ${opts[1]}` : `${opts.slice(0, -1).join(', ')} or ${opts[opts.length - 1]}`;
  return `Which bank should I disconnect? Reply ${list}.`;
}

/** Removed. The payments already stored stay. */
export function removeDone(label: string, o: { revokeFailed: boolean; payments?: string | null }): string {
  const tail = o.revokeFailed ? " I couldn't reach the bank, so please remove Stash in your banking app too." : ' Your past payments stay.';
  // Run 9 task 22.1: removing the broken bank lifted the lock, and a bank-lock pause ended (copy/linking.ts paymentsBackLine).
  return `Done, ${label} is disconnected.${tail}${o.payments ? `\n${o.payments}` : ''}`;
}

/** Removed the last bank with BANK_REQUIRED=1: Stash needs a bank, and here is a link. */
export function removeDoneNeedBank(label: string, url: string): string {
  return `${label} is disconnected. Stash needs a bank to work, so link one here when you're ready:\n${url}`;
}

/** A plain no to "Reply REMOVE". */
export function removeKept(label: string): string {
  return `OK, ${label} stays connected.`;
}

/**
 * Run 9 task 21.2 (CONSENT_WARN_ENABLED=1 only): the re-approval ask when the end date is an estimate (linkedAt + CONSENT_DAYS, the
 * provider gave none). The same words as copy/linking.ts reapproveAsk, with "around" the day.
 */
export function reapproveAskAround(url: string, endDay: IsoDay): string {
  return `Your bank needs you to approve Stash again around ${day(endDay)}, or I'll stop seeing your spending. It takes a minute:\n${url}`;
}

/** Run 9 task 21.3 (STOP_BANK_ENABLED=1 only): the line the STOP confirmation gains when a bank is linked. */
export function stopBankLine(): string {
  return 'Your bank is still connected, but I won\'t read it while you\'re stopped. Reply REMOVE BANK to disconnect it, or DELETE MY DATA to erase everything.';
}

/** Run 9 task 21.3 (STOP_BANK_ENABLED=1 with MULTI_BANK_ENABLED unset, so there is no REMOVE BANK): the STOP confirmation's bank line. */
export function stopBankLineNoRemove(): string {
  return 'Your bank is still connected, but I won\'t read it while you\'re stopped. Reply DELETE MY DATA to erase everything.';
}

/**
 * Run 9 task 21.3 (STOP_BANK_ENABLED=1 only): START after STOPPED_DISCONNECT_DAYS, when every bank was disconnected. One line and the
 * link, added to the START confirmation.
 */
export function startRelinkLine(url: string): string {
  return `Your bank was disconnected while you were stopped. Link it again here when you're ready:\n${url}`;
}
