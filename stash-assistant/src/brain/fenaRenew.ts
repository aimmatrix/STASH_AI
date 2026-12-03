// 3 Dec 2026 (owner: "make the 90 day renewal manual"): a Fena link is kept going for another 90 days by the PERSON's own yes, never
// silently. UK rules (the FCA's 90-day reconfirmation for account information) let the person reconfirm with Stash instead of their bank,
// but it must be their choice each time, so nothing here runs on a timer.
//
//   1. RENEW_ASK_DAYS before the end (brain/bankRequired.ts tickOne), the scheduler sends one ask (copy/linking.ts renewAsk) through the
//      existing re-link part: "Your Monzo link with Stash ends on Tue 2 Mar. Reply YES to keep it going for another 90 days."
//   2. Their reply is read here, before the bank gate: a bare yes while that ask is still Stash's LAST message, or "keep it", "keep
//      Monzo", "renew" at any time while the ask is open. Then the provider renews it (bank/fena.ts renew) and the new end is kept.
//   3. If Fena will not renew it (the consent already ended, an outage), the reply gives the re-link link instead: approve at the bank.
//
// Anything else is read as usual. No reply at all: the consent ends on its day, the next sync finds it ended, and the usual re-link
// path (grace days, then the bank's own approval) takes over, exactly as for any bank.
import type { BankSync, Deps, IsoTime, OutboundMessage, UserState } from '../types';
import { banksOf } from '../bank/banks';
import { renewsInPlace } from '../bank/consent';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';
import { maskUserId } from '../log';
import { renewDone, renewFailed, RENEW_ASK_MARK } from '../copy/linking';
import { acceptsOffer } from './offer';
import { reapproving } from './bankRequired';
import { relinkUrl } from './linking';
import { normaliseText } from './rules';

/** "keep it", "keep Monzo linked", "keep my bank going", "renew", "renew it": a clear yes to the renewal at any time (`names`: their banks). */
const keepRe = (names: string[]): RegExp => {
  const banks = names.map((n) => n.toLowerCase().replace(/[^a-z0-9 &'-]/g, '').trim()).filter(Boolean).map((n) => n.replace(/[&'-]/g, '\\$&'));
  const who = ['it', 'them', 'my bank', 'my banks', ...banks.map((b) => `(?:my )?${b}`)].join('|');
  return new RegExp(`^(?:yes,? )?(?:please )?(?:keep (?:${who})|renew(?: (?:${who}))?)(?: linked| going| connected| on)?(?: please| thanks| thank you)?$`);
};

const bankName = (b: BankSync): string => b.institution?.trim() || 'your bank';

/** The banks whose renewal Stash asked for and which a reply could still renew. */
export function renewalsOpen(state: UserState, now: Date): BankSync[] {
  return banksOf(state).filter((b) => renewsInPlace(b.provider) && reapproving(b) && !!b.credential
    && !!b.consentExpiresAt && Date.parse(b.consentExpiresAt) > now.getTime());
}

/** Is this reply a yes to the renewal? A bare yes only while the ask is still Stash's last message. */
export function saysRenew(raw: string, last: OutboundMessage | undefined, names: string[] = []): boolean {
  const t = normaliseText(raw).replace(/[.!]+$/, '');
  if (keepRe(names).test(t)) return true;
  return !!last && last.text.includes(RENEW_ASK_MARK) && acceptsOffer(raw);
}

/**
 * The reply to a renewal yes, or null when this message is not one (or nothing is open). It may write the state: the new end date,
 * and the ask closed (reapproveAskedAt cleared, nothing owed).
 */
export async function fenaRenewTurn(state: UserState, raw: string, ctx: { deps: Deps; userId: string; now: Date; last?: OutboundMessage }): Promise<string | null> {
  if (!raw) return null;
  const open = renewalsOpen(state, ctx.now);
  if (open.length === 0 || !saysRenew(raw, ctx.last, open.map((b) => b.institution ?? ''))) return null;
  const done: BankSync[] = [];
  for (const b of open) {
    const provider = ctx.deps.bank?.providers[b.provider];
    try {
      if (!provider?.renew || !ctx.deps.bank) throw new Error('no renew');
      const r = await provider.renew(ctx.deps.bank.vault.open(b.credential!, ctx.userId));
      const ends = r.consentExpiresAt && Number.isFinite(Date.parse(r.consentExpiresAt)) ? new Date(r.consentExpiresAt)
        : new Date(ctx.now.getTime() + 90 * 86_400_000);
      b.consentExpiresAt = ends.toISOString() as IsoTime;
      delete b.consentEstimated;
      delete b.reapproveAskedAt;
      b.relinkOwed = false;
      done.push(b);
    } catch {
      ctx.deps.log?.(`fena renew for ${maskUserId(ctx.userId)} did not work`);
      return renewFailed(bankName(b), relinkUrl(ctx.deps, state, b));
    }
  }
  const names = [...new Set(done.map(bankName))].join(' and ');
  const first = done.map((b) => b.consentExpiresAt!).sort()[0];
  return renewDone(names, toLocalIsoDay(new Date(first), timeZoneFor(state.profile)));
}
