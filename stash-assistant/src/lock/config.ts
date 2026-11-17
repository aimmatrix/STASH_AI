// Security run S4.1: the passkey switch, its limits and the web address the passkeys are tied to.
//
// Everything in src/lock/ sits behind PASSKEY_ENABLED, which is on only when the value is exactly '1'. FAIL-SAFE: unset, '0', 'true' or
// ' 1' leave it off, and then no /verify route exists and no verify link is made (createVerifyLink returns null).
//
// Owner question D7 (deferred): the final web address. A passkey is tied to the domain it was made on, so the server refuses to ADD one
// on a temporary address (not https, localhost, *.up.railway.app) unless PASSKEY_ALLOW_TEMP_DOMAIN=1 (the demo and the tests).
// FAIL-SAFE: when the address cannot be read, it counts as temporary and nothing is added.

type Env = Record<string, string | undefined>;

const MINUTE = 60 * 1000;
/** A passkey challenge lives this long and is used once. */
export const PASSKEY_CHALLENGE_TTL_MS = 5 * MINUTE;
/** A /verify/<token> link lives this long and is used once. */
export const VERIFY_LINK_TTL_MS = 10 * MINUTE;
/** The most passkeys one person may add. */
export const PASSKEYS_MAX = 5;
/** The most live verify links one person holds at once; a new one past this drops the oldest. */
export const VERIFY_LINKS_MAX = 5;
/** Failed checks on one verify link before it stops working (the person asks Stash for a new one). */
export const VERIFY_MAX_FAILS = 5;
/** COSE algorithms Stash accepts: ES256 (-7) and RS256 (-257). Anything else is refused. */
export const PASSKEY_ALGS: readonly number[] = [-7, -257];
/** The name the phone shows in its passkey list, for the site and for the person: nothing personal. */
export const PASSKEY_DISPLAY_NAME = 'Stash';
/** How long the phone's own sheet may stay open (a hint to the browser). */
export const PASSKEY_PROMPT_TIMEOUT_MS = 2 * MINUTE;

/** Hosts that are never a lasting home for passkeys. */
export const TEMP_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]', '::1'];
/** Host endings that are never a lasting home for passkeys (Railway's generated addresses, anything under localhost). */
export const TEMP_HOST_SUFFIXES: readonly string[] = ['.up.railway.app', '.localhost'];

/** PASSKEY_ENABLED: on only when exactly '1'. */
export function passkeyOn(env: Env = process.env): boolean {
  return env.PASSKEY_ENABLED === '1';
}

/** PASSKEY_ALLOW_TEMP_DOMAIN: exactly '1' lets a passkey be added on a temporary address (the demo and the tests only). */
export function tempDomainAllowed(env: Env = process.env): boolean {
  return env.PASSKEY_ALLOW_TEMP_DOMAIN === '1';
}

/** Who the passkeys belong to: the rp id (a host name) and the one origin pages must come from. */
export interface RelyingParty {
  /** The host of PUBLIC_BASE_URL, or PASSKEY_RP_ID when set. */
  id: string;
  /** The origin of PUBLIC_BASE_URL, exactly (scheme, host and port). */
  origin: string;
}

/** The relying party for this server's base URL, or null when the URL cannot be read (FAIL-SAFE: then nothing can be checked). */
export function relyingParty(baseUrl: string, env: Env = process.env): RelyingParty | null {
  let u: URL;
  try { u = new URL(baseUrl); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const override = env.PASSKEY_RP_ID?.trim().toLowerCase();
  const id = override || u.hostname.toLowerCase();
  if (!id) return null;
  return { id, origin: u.origin };
}

/**
 * Why a passkey may not be ADDED on this address, or null when it may. Checking one that already exists is never refused here: the
 * browser itself only offers a passkey on the domain it was made for.
 */
export function tempDomainProblem(baseUrl: string, env: Env = process.env): 'not_https' | 'temporary_host' | null {
  if (tempDomainAllowed(env)) return null;
  let u: URL;
  try { u = new URL(baseUrl); } catch { return 'not_https'; }
  if (u.protocol !== 'https:') return 'not_https';
  const host = u.hostname.toLowerCase();
  if (TEMP_HOSTS.includes(host) || TEMP_HOST_SUFFIXES.some((s) => host.endsWith(s))) return 'temporary_host';
  return null;
}
