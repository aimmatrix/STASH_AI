// What the store keeps about a user's live bank link (BankSync, types.ts), made from a finished link.
// Kept apart from sync.ts and brain/linking.ts so both can use it without importing each other.
import type { BankSync, IsoDay, UserState } from '../types';
import { newToken } from '../brain/identity';
import { maskUserId, safeText } from '../log';
import { VaultError, type Vault } from './vault';
import type { LinkedBank } from './types';

/**
 * The sync state for a freshly linked bank, or null for the demo bank (its feed is the scheduler's persona replay).
 * The credential is sealed here and the clear value goes no further. Without a vault, or with no key outside the
 * simulator, no credential is stored: the link still works (it read their history), but nothing syncs afterwards.
 */
export function bankStateFrom(
  linked: LinkedBank, o: { vault?: Vault; userId: string; today: IsoDay; now: Date; log?: (line: string) => void },
): BankSync | null {
  if (linked.provider === 'demo') return null;
  let credential: string | undefined;
  if (linked.credential && o.vault) {
    try {
      credential = o.vault.seal(linked.credential, o.userId);
    } catch (err) {
      o.log?.(`bank link ${maskUserId(o.userId)} (${linked.provider}): ${err instanceof VaultError ? safeText(err.message) : 'the credential was not stored'}; live sync is off for this user`);
    }
  }
  return {
    provider: linked.provider,
    ...(credential ? { credential } : {}),
    // Mono's account id IS the credential (it is the key to the account's data), so it is kept only sealed above.
    accounts: linked.accounts.filter((a) => a.used).map((a) => ({ id: linked.provider === 'mono' ? 'mono' : a.id, type: a.type, name: a.name, ...(a.issuer ? { issuer: a.issuer } : {}) })),
    ownNames: linked.ownNames ?? [],
    status: 'ok',
    lastSyncDay: o.today,
    lastSyncAt: o.now.toISOString(),
  };
}

/**
 * A user who linked a real bank before live sync existed: their onboarding names the provider, but no credential was kept,
 * so their spending stopped at the link. They are owed ONE re-link text (through the daily rule, like a consent that ended),
 * and linking again (bank/sync.ts completeRelink) starts a working sync. True when the state was changed. Demo banks are left alone.
 */
export function adoptEarlyLink(state: UserState, now: Date): boolean {
  const ob = state.onboarding;
  if (state.bank || !ob?.linkedAt || (ob.provider !== 'truelayer' && ob.provider !== 'mono')) return false;
  state.bank = {
    provider: ob.provider, accounts: [], ownNames: [], status: 'needs_relink',
    relinkToken: newToken(), relinkTokenAt: now.toISOString(), relinkOwed: true, relinkReason: 'upgrade',
  };
  return true;
}
