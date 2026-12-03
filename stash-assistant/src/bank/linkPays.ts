// Whether the next bank this person links could pay (3 Dec 2026, Fena for every UK link). Sending money needs a Plaid-linked bank
// (brain/sendMoneyTurn.ts canSend); Fena and Lunch Flow only read. When the link Stash would send goes through one of those, offering
// "add a bank" to send money would loop: they link, and still cannot send. Mirrors bank/index.ts providerForUser.
import { ukLinksCanPay } from './countries';
import { fenaConfig, fenaPhoneAllows } from './fena';
import { lunchFlowAllows, lunchFlowConfig } from './lunchflow';

export function nextLinkCanPay(phone: string | undefined, env: Record<string, string | undefined> = process.env): boolean {
  const fena = fenaConfig(env);
  if (fena && fenaPhoneAllows(fena, phone)) return false;
  const lf = lunchFlowConfig(env);
  if (lf && lf.phones.length > 0 && lunchFlowAllows(lf, phone)) return false;
  return ukLinksCanPay(env);
}
