// Run 9 task 21.3 (R3): STOP keeps the bank, but stops reading it. STOP_BANK_ENABLED=1 only (stopBankOn): unset (or '0', 'true', ' 1',
// anything but exactly '1') nothing here is called on a path that reads or writes, and STOP behaves exactly as before (a stopped
// person's bank is still read at the 13:00 feed, and nothing is ever disconnected for being stopped).
//
// With the switch on:
//  - While stopped, no bank read at all: the scheduler's 13:00 feed skips a stopped person (scheduler.ts fireSlot), and a stopped person's
//    texts never reach the router's on-demand read (brain/stop.ts answers them).
//  - Stopped for STOPPED_DISCONNECT_DAYS: every bank is revoked at the provider (best effort, bank/banks.ts revokeRecord) and its
//    credential dropped, silently (disconnectStopped). The record stays as a shell (status 'needs_relink', no credential, no token, its
//    accounts kept so a later link lands its history once) and every payment already stored stays.
//  - START (brain/stop.ts): banks still connected are read for the missed days, silently (old days, as any sync lands them: bank/sync.ts);
//    banks disconnected by the 30 days get a fresh re-link token and START's confirmation asks them to link again (one line and the link).
// Tokens are never logged: this file logs a masked user id and a provider, nothing else.
import type { BankSync, Deps, UserState } from '../types';
import { diffDays, toLocalIsoDay } from '../clock';
import { maskUserId } from '../log';
import { timeZoneFor } from './countries';
import { banksOf, revokeRecord } from './banks';

type Env = Record<string, string | undefined>;

/** A person stopped for this many days has every bank disconnected (revoked, credential dropped), silently. Confirmed by the owner. */
export const STOPPED_DISCONNECT_DAYS = 30;

/** True only when STOP_BANK_ENABLED is exactly '1'. */
export function stopBankOn(env: Env = process.env): boolean {
  return env.STOP_BANK_ENABLED === '1';
}

/** Is reading this person's bank off because they texted STOP? (Switch on and stopped.) */
export function stoppedNoRead(state: UserState, env: Env = process.env): boolean {
  return stopBankOn(env) && !!state.profile.stopped;
}

/** Has the person been stopped for STOPPED_DISCONNECT_DAYS (local days from the STOP)? */
export function stoppedLong(state: UserState, now: Date): boolean {
  const at = state.profile.stoppedAt;
  if (!state.profile.stopped || !at || !Number.isFinite(Date.parse(at))) return false;
  const tz = timeZoneFor(state.profile);
  return diffDays(toLocalIsoDay(new Date(at), tz), toLocalIsoDay(now, tz)) >= STOPPED_DISCONNECT_DAYS;
}

/**
 * The scheduler's daily hook for a stopped person (switch on): after STOPPED_DISCONNECT_DAYS every bank still holding a credential is
 * revoked at the provider and the credential dropped. Silent: nothing is sent. True when the state changed (the caller saves it).
 */
export async function disconnectStopped(deps: Deps, state: UserState, now: Date, env: Env = process.env): Promise<boolean> {
  if (!stoppedNoRead(state, env) || !stoppedLong(state, now)) return false;
  let changed = false;
  for (const bank of banksOf(state)) {
    if (bank.stoppedDisconnectedAt) continue;
    if (bank.credential) await revokeRecord(deps, state.profile.userId, bank);
    dropConnection(bank, now);
    changed = true;
    deps.log?.(`bank ${maskUserId(state.profile.userId)} (${bank.provider}): stopped for ${STOPPED_DISCONNECT_DAYS} days; disconnected`);
  }
  return changed;
}

/** The record without its connection: no credential, nothing owed, nothing pending at the provider. Accounts and names stay. */
function dropConnection(bank: BankSync, now: Date): void {
  delete bank.credential;
  delete bank.payeeOffer;
  bank.status = 'needs_relink';
  bank.relinkOwed = false;
  for (const k of ['relinkToken', 'relinkTokenAt', 'relinkMeta', 'relinkSentAt', 'relinkReason', 'graceFrom', 'accountsGoneSince',
    'consentExpiresAt', 'consentEstimated', 'reapproveAskedAt'] as const) delete bank[k];
  bank.stoppedDisconnectedAt = now.toISOString();
}

/** The banks the 30 days disconnected (START asks them to link again). */
export function disconnectedByStop(state: UserState): BankSync[] {
  return banksOf(state).filter((b) => !!b.stoppedDisconnectedAt);
}

/** Banks still connected and readable (START reads their missed days). */
export function readableBanks(state: UserState): BankSync[] {
  return banksOf(state).filter((b) => b.status === 'ok' && !!b.credential);
}
