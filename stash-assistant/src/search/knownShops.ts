// Hardening round 6 X item 5 (review LLM-9): the search checks prove a price is on an https page and the name fits the host; they do
// not prove the shop is real. A shop that is on none of the retailer lists below is still shown, but its line says to check it first.
//
// The lists are the hand-picked retailer lists already in search/: the retailer allow-list the search is scoped to (parallel.ts
// RETAILER_DOMAINS), and the well-known retailers sorted by how their pages read (offers.ts READ_BLOCKED_HOSTS, SLOW_READ_HOSTS,
// FAST_READ_HOSTS: Amazon, Argos, eBay, Tesco...). Matched on the host and any subdomain. FAIL-SAFE: a link that cannot be read is not known.
import { RETAILER_DOMAINS } from './parallel';
import { FAST_READ_HOSTS, READ_BLOCKED_HOSTS, SLOW_READ_HOSTS } from './offers';

function knownHosts(): Set<string> {
  return new Set([...Object.values(RETAILER_DOMAINS).flat(), ...READ_BLOCKED_HOSTS, ...SLOW_READ_HOSTS, ...FAST_READ_HOSTS]);
}

/** Is this product link on a known retailer (www. and other subdomains count)? */
export function isKnownShop(url: string): boolean {
  let host: string;
  try { host = new URL(url).hostname.toLowerCase().replace(/\.$/, ''); } catch { return false; }
  for (const k of knownHosts()) if (host === k || host.endsWith(`.${k}`)) return true;
  return false;
}
