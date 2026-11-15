// Run 9, task 23.2 (question 190): affiliate links on search results. AFFILIATE_ENABLED=1 only, and only with SKIMLINKS_ID set.
//
// What this does, and where: the find reply (brain/findTurn.ts resultText) is composed, ranked and cut to length exactly as before, from
// the raw product pages. Only then, at the moment it is handed to the sender, each product link in its option lines is swapped for a
// Skimlinks redirect (wrapFindReply). So:
//   - order, price and which options show never depend on it (search/offers.ts compareOffers reads no affiliate field, and nothing
//     here runs before the reply's text is final);
//   - the person's thread (the outbox, the disk, the thread a model reads: context.ts recentTurns, openChat lastSearchResults) keeps the
//     RAW links (transport/outbox.ts maskInThread), as do the price book, the kept finds and every offer (affiliateUrl stays null);
//   - Amazon is never wrapped or tagged (owner, 15 Nov 2026: the Associates account does not allow links in messages). No Amazon switch;
//   - only an https/http product link the find reply itself put there is wrapped. A Split page, a bank link, Stash's own pages and any
//     other link in any other message never come here.
// The ID is the app's public Skimlinks publisher ID. It is never written to a log line (nothing here logs).
//
// FAIL-SAFE: unsure = not wrapped. A switch not exactly '1', an ID that is empty or not plain letters and digits, a link that is not
// http(s), cannot be parsed, is Amazon or is one of Stash's own, or a wrapped reply that would be too long for one message: the raw link
// goes, exactly as with the switch off.

type Env = Record<string, string | undefined>;

/** Ends the first reply of the person's local day that carries a wrapped link (the app's lib/affiliate.ts line, word for word). */
export const AFFILIATE_DISCLOSURE = 'Stash may earn a small commission, at no extra cost to you.';

/** The Skimlinks redirect (the app's lib/affiliate.ts format). */
export const SKIMLINKS_REDIRECT = 'https://go.skimresources.com/';

/**
 * The longest a wrapped find reply may be (characters): one WhatsApp message (Twilio's body limit). Longer, and the raw reply goes
 * instead, so a wrapped link can never cost an option (FIND_LIMIT already holds the raw reply to 900).
 */
export const WRAPPED_REPLY_MAX = 1600;

/** Stash's own sites: never wrapped, whatever brought them here. */
export const STASH_HOSTS: readonly string[] = ['stashai.co.uk', 'astraai.co.uk'];

/** The publisher ID when it is set and plain (letters and digits only), else null. FAIL-SAFE: anything odd = not set. */
export function skimlinksId(env: Env = process.env): string | null {
  const raw = env.SKIMLINKS_ID?.trim() ?? '';
  return /^[A-Za-z0-9]{1,40}$/.test(raw) ? raw : null;
}

/** Wrapping is on only when AFFILIATE_ENABLED is exactly '1' AND a plain SKIMLINKS_ID is set. */
export function affiliateOn(env: Env = process.env): boolean {
  return env.AFFILIATE_ENABLED === '1' && skimlinksId(env) !== null;
}

/**
 * Any Amazon host: amazon.<anything> and its subdomains (www.amazon.co.uk, smile.amazon.com, amazon.de), Amazon's short links
 * (amzn.to, amzn.eu, amzn.asia, a.co) and its image/redirect hosts (*.amazon-adsystem.com, *.media-amazon.com). SAFE DIRECTION: a
 * non-Amazon shop with "amazon" as a whole label is also left raw (only a lost commission).
 */
export function isAmazonHost(host: string): boolean {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (h === 'a.co' || h.endsWith('.a.co')) return true;
  const labels = h.split('.');
  return labels.some((l) => l === 'amazon' || l === 'amzn' || l.startsWith('amazon-') || l.endsWith('-amazon'));
}

function hostOf(base: string | undefined): string | null {
  if (!base) return null;
  try { return new URL(base).hostname.toLowerCase(); } catch { return null; }
}

function ownHost(host: string, baseUrl?: string): boolean {
  const h = host.toLowerCase();
  const own = [...STASH_HOSTS, hostOf(baseUrl)].filter((x): x is string => !!x);
  return own.some((o) => h === o || h.endsWith(`.${o}`));
}

/**
 * The redirect for one product link, or null when it must go raw: the switch off or no ID, not http(s), unreadable, Amazon, already a
 * redirect, or one of Stash's own pages (`baseUrl` is the service's own address).
 */
export function wrapLink(url: string, env: Env = process.env, baseUrl?: string): string | null {
  if (!affiliateOn(env)) return null;
  const id = skimlinksId(env)!;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (isAmazonHost(u.hostname)) return null;
  if (u.hostname.toLowerCase() === new URL(SKIMLINKS_REDIRECT).hostname) return null;
  if (ownHost(u.hostname, baseUrl)) return null;
  return `${SKIMLINKS_REDIRECT}?id=${encodeURIComponent(id)}&url=${encodeURIComponent(url)}`;
}

export interface WrappedReply {
  /** What the person is sent. */
  sent: string;
  /** What the thread keeps: the same words with every raw link (and the disclosure line, when it went). */
  kept: string;
  /** At least one link was wrapped. */
  wrapped: boolean;
  /** The disclosure line was added (the caller records the day). */
  disclosed: boolean;
}

/**
 * A find reply as it goes to the person. `links` are the product links the reply shows (copy/find.ts showableLink of each option): only
 * a whole line ending in " <link>" for one of them is touched, so no other link in the text can be wrapped. `disclosedToday` = the
 * disclosure already went on the person's local day. Pure.
 */
export function wrapFindReply(
  text: string, links: readonly string[], o: { env?: Env; baseUrl?: string; disclosedToday: boolean },
): WrappedReply {
  const env = o.env ?? process.env;
  const raw: WrappedReply = { sent: text, kept: text, wrapped: false, disclosed: false };
  if (!affiliateOn(env) || links.length === 0) return raw;
  const wanted = new Set(links);
  let wrapped = false;
  const lines = text.split('\n').map((line) => {
    const at = line.lastIndexOf(' ');
    const link = at >= 0 ? line.slice(at + 1) : '';
    if (!wanted.has(link)) return line;
    const w = wrapLink(link, env, o.baseUrl);
    if (!w) return line;
    wrapped = true;
    return `${line.slice(0, at + 1)}${w}`;
  });
  if (!wrapped) return raw;
  const disclosed = !o.disclosedToday;
  const tail = disclosed ? `\n${AFFILIATE_DISCLOSURE}` : '';
  const sent = `${lines.join('\n')}${tail}`;
  // FAIL-SAFE: too long for one message -> the raw reply, exactly as with the switch off.
  if (sent.length > WRAPPED_REPLY_MAX) return raw;
  return { sent, kept: `${text}${tail}`, wrapped: true, disclosed };
}
