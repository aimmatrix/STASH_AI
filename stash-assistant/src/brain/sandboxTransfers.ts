// Plaid SANDBOX test payments from the chat (owner, 16 Nov 2026: "test transferring to own account and others using iMessage").
// PLAID_SANDBOX_TOOLS=1 only, and never with PLAID_ENV=production: unset, sandboxTransfersTurn returns false before reading anything.
//
// Texting "sandbox transfers" adds six payments dated today to each Plaid bank the person linked with Plaid's dynamic test user
// (username user_transactions_dynamic at Royal Bank of Plaid), through Plaid's /sandbox/transactions/create, then asks Plaid to
// refresh and reads the bank again quietly in the background until they land (about a minute). The six cover what a transfer can be:
//   to their own account at the same bank and back, to another person, from another person, a top-up of their own account at a bank
//   that is not linked, and one card purchase to compare against.
// Then "what did I spend today" shows how Stash read each one. Nothing here moves money: it is Plaid's sandbox, the money is made up.
// A bank linked with any other sandbox user (user_good) cannot take custom payments: Plaid refuses, and the reply says how to relink.
import type { Deps, IsoDay, UserState } from '../types';
import { plaidConfig } from '../bank/plaid';
import { banksOf, bankLabel } from '../bank/banks';
import { syncBank } from '../bank/sync';
import { errorBody, fetchJson, type Fetch } from '../bank/types';
import { toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { errorName, maskUserId } from '../log';

const SANDBOX = 'https://sandbox.plaid.com';
const ASK = /^(?:sandbox|test) (?:transfers?|payments?)$/;

/** On only with PLAID_SANDBOX_TOOLS=1 and Plaid keys, and never against Plaid's production. */
export function sandboxToolsOn(env: Record<string, string | undefined> = process.env): boolean {
  const cfg = plaidConfig(env);
  return env.PLAID_SANDBOX_TOOLS === '1' && !!cfg && !cfg.production;
}

/**
 * The six test payments for one bank (Plaid: a positive amount is money OUT). `own` is another of the person's own account names.
 * Open item C1 (ACCOUNT_MASK_ENABLED=1 and the bank linked with masks): a seventh, £15 to an 8-digit account number ending with one of
 * their own accounts' last digits ("FASTER PAYMENT TO 87651111"), which Stash should read as their own move, not spending.
 */
export function sandboxPayments(today: IsoDay, own: string, mask?: string): { amount: number; description: string }[] {
  return [
    { amount: 50, description: `TRANSFER TO ${own}` },
    { amount: -50, description: `TRANSFER FROM ${own}` },
    { amount: 25, description: 'FASTER PAYMENT TO JAMIE SMITH' },
    { amount: -30, description: 'FASTER PAYMENT FROM ALEX JONES' },
    { amount: 40, description: 'MONZO TOPUP OWN ACCOUNT' },
    { amount: 12.5, description: 'TESCO STORES 3492' },
    ...(mask ? [{ amount: 15, description: `FASTER PAYMENT TO ${'87650000'.slice(0, 8 - mask.length)}${mask}` }] : []),
  ].map((p) => ({ ...p, date_transacted: today, date_posted: today, iso_currency_code: 'GBP' }));
}

export interface SandboxTurnOptions {
  deps: Deps;
  userId: string;
  now: Date;
  say: (text: string) => Promise<void>;
  env?: Record<string, string | undefined>;
  fetch?: Fetch;
  /** Waits between the background reads (tests pass a fast one). */
  sleep?: (ms: number) => Promise<void>;
  /** Tests await the background reads instead of racing them. */
  onBackground?: (p: Promise<void>) => void;
}

export async function sandboxTransfersTurn(state: UserState, raw: string, o: SandboxTurnOptions): Promise<boolean> {
  const env = o.env ?? process.env;
  if (!sandboxToolsOn(env)) return false;
  if (!ASK.test(raw.trim().toLowerCase())) return false;
  const cfg = plaidConfig(env)!;
  const vault = o.deps.bank?.vault;
  const plaidBanks = banksOf(state).filter((b) => b.provider === 'plaid' && b.credential);
  if (!vault || plaidBanks.length === 0) {
    await o.say('There\'s no Plaid test bank linked. Text "add a bank", pick Royal Bank of Plaid and sign in as user_transactions_dynamic (any password), then try again.');
    return true;
  }
  const f = o.fetch ?? fetch;
  const post = <T>(path: string, body: Record<string, unknown>) => fetchJson<T>(f, `${SANDBOX}${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'PLAID-CLIENT-ID': cfg.clientId, 'PLAID-SECRET': cfg.secret }, body: JSON.stringify(body),
  });
  const today = toLocalIsoDay(o.now, timeZoneFor(state.profile));
  const added: string[] = [];
  let masked = false;
  const refused: string[] = [];
  for (const b of plaidBanks) {
    const name = bankLabel(state, b);
    try {
      const access = vault.open(b.credential!, state.profile.userId);
      const own = b.ownNames.find((n) => /sav|isa/i.test(n)) ?? b.ownNames.find((n) => !b.accounts.some((a) => a.name === n && !/CREDIT|CARD/i.test(a.type))) ?? 'Savings';
      const mask = b.ownMasks?.[b.ownMasks.length - 1];
      if (mask) masked = true;
      await post('/sandbox/transactions/create', { access_token: access, transactions: sandboxPayments(today, own, mask) });
      await post('/transactions/refresh', { access_token: access }).catch(() => undefined);
      added.push(name);
    } catch (err) {
      const code = String((errorBody(err) as { error_code?: string } | null)?.error_code ?? errorName(err));
      o.deps.log?.(`sandbox transfers ${maskUserId(state.profile.userId)}: ${code.slice(0, 64)}`);
      refused.push(name);
    }
  }
  if (added.length === 0) {
    await o.say('Plaid wouldn\'t add test payments to that bank. It only takes them for a bank linked as user_transactions_dynamic: text "add a bank", pick Royal Bank of Plaid and sign in with that username.');
    return true;
  }
  await o.say(`Added ${masked ? 7 : 6} test payments dated today to ${added.join(' and ')}: £50 to your own account and back, £25 to Jamie Smith, £30 from Alex Jones, a £40 Monzo top-up${masked ? ', £15 to your own account by its number' : ''} and £12.50 at Tesco. They'll land in about a minute, then ask me "what did I spend today".${refused.length ? ` (${refused.join(' and ')} can't take test payments.)` : ''}`);

  // Read the bank again quietly until Plaid has them (it takes a few seconds to a minute); a failed read just tries again.
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const work = (async () => {
    for (let i = 0; i < 8; i++) {
      await sleep(10_000);
      const out = await syncBank(o.deps, o.userId, new Date(o.deps.clock.now().getTime()), { reason: 'daily', silent: true }).catch(() => null);
      if (out && out.added > 0) return;
    }
  })().catch((err) => o.deps.log?.(`sandbox transfers read failed (${errorName(err)})`));
  o.onBackground?.(work);
  return true;
}
