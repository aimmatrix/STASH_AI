// Security run S5.3: the headers on every HTML page the server returns, from this one helper.
//
// Always on (brief section 2, rule 2: headers are one of the named exceptions). They change no page body and nothing in out/.
//
// Every page gets: Cache-Control no-store, X-Robots-Tag noindex/nofollow, X-Content-Type-Options nosniff, a Referrer-Policy, a
// Content-Security-Policy that allows only what that page loads (and frame-ancestors 'none', base-uri 'none'), X-Frame-Options DENY,
// Cross-Origin-Opener-Policy same-origin, a Permissions-Policy that grants nothing (4 Dec 2026), and
// Strict-Transport-Security when PUBLIC_BASE_URL is https.
//
// Which set (verified 16 Nov, S5.3):
//   split pages   /s/... and /r/, /p/ (requests): our own script and styles, plus the Google Fonts (theme.ts). Referrer no-referrer (hardening round 3, rig T2 SECPAGE-4): the token in
//                                 the path never leaves in a Referer, not even to our own origin. Its "I've paid" POST then says Origin:
//                                 null, which splitRoutes.ts accepts only with Sec-Fetch-Site: same-origin.
//   verify page   /verify/...     our own script, its one inline style by hash, the Google Fonts (theme.ts), same-origin fetch. Referrer no-referrer
//   link pages    /link, /pay, /billing (server/linkRoutes.ts): no script at all, its one inline style by hash, the Google Fonts (theme.ts),
//                                 forms to this origin only.
//                                 Referrer no-referrer. VERIFIED: the link page does NOT load Plaid Link's script. Plaid is opened with
//                                 `hosted_link` (bank/plaid.ts start): /link/<token> answers a 302 to Plaid's own hosted page, so no Plaid
//                                 origin belongs in our CSP. (TrueLayer and Mono are redirects too.)
//   send back     /send/back      the link-page set plus the Google Fonts stylesheet and files (stashai.co.uk look, owner 24 Nov); no forms
//   waitlist page /waitlist      our own module scripts and the one inline import map by hash; its inline style by hash; Google Fonts and
//                                 Fontshare stylesheets and font files (the only outside things it loads). Referrer 'same-origin' (no token)
//   admin pages   / and /chat     (SIMULATOR=1 only) our own scripts and styles, the event stream. Referrer 'same-origin'
//   anything else that is HTML    (the admin sign-in page, a page added later and not listed here): NO script at all, inline styles only.
//                                 Referrer no-referrer. FAIL-SAFE: an HTML page nobody listed gets the strictest set that still shows it.
import { createHash } from 'node:crypto';

type Env = Record<string, string | undefined>;
export type Headers = Record<string, string>;

/** HSTS when the public address is https: one year. (No includeSubDomains / preload: the owner's other sites are not ours to bind.) */
export const HSTS_VALUE = 'max-age=31536000';
/**
 * Owner question (S5.3): the waitlist page is the public landing page. The brief puts noindex on every page, the waitlist included.
 * Default: true (noindex, as the brief says). Set to false to let search engines list the waitlist page; every other page stays noindex.
 */
export const WAITLIST_NOINDEX = true;

/** The outside origins the waitlist page loads (web/waitlist.html, verified 16 Nov): stylesheets and the font files they name. */
export const WAITLIST_STYLE_ORIGINS = ['https://fonts.googleapis.com', 'https://api.fontshare.com'] as const;
export const WAITLIST_FONT_ORIGINS = ['https://fonts.gstatic.com', 'https://api.fontshare.com', 'https://cdn.fontshare.com'] as const;

/**
 * The stashai.co.uk look (server/theme.ts, owner 24 Nov 2026): the link, pay, billing, Face ID, dead-link and request pages load the
 * Google Fonts stylesheet and its font files. Nothing else from outside.
 */
export const THEME_STYLE_ORIGINS = ['https://fonts.googleapis.com'] as const;
export const THEME_FONT_ORIGINS = ['https://fonts.gstatic.com'] as const;

/** True when PUBLIC_BASE_URL (or the base URL given) is https. */
export function hstsOn(baseUrl: string | undefined): boolean {
  return /^https:\/\//i.test(baseUrl?.trim() ?? '');
}

/** The CSP hash source of an inline block: `'sha256-<base64>'` over the exact text between its tags. */
export function hashSource(text: string): string {
  return `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;
}

/**
 * The hashes of a TRUSTED page's inline blocks (a file we ship, or a constant): every <script> with no src (an import map included) and
 * every <style>. Never call this on a page that carries anyone's input: a hash made from the response itself would allow injected code.
 */
export function inlineHashes(html: string): { scripts: string[]; styles: string[] } {
  const scripts: string[] = [];
  const styles: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    scripts.push(hashSource(m[2]));
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)) styles.push(hashSource(m[1]));
  return { scripts: [...new Set(scripts)], styles: [...new Set(styles)] };
}

/** A CSP from its directives, in the order given. Empty directives are left out. */
export function cspOf(directives: [name: string, sources: readonly string[]][]): string {
  return directives.filter(([, s]) => s.length > 0).map(([n, s]) => `${n} ${s.join(' ')}`).join('; ');
}

interface PageSet {
  baseUrl?: string;
  referrer: 'no-referrer' | 'same-origin';
  csp: string;
  noindex?: boolean;
}

/**
 * Security review, 4 Dec 2026 (second pass): what a page may ask the phone for. Nothing: no camera, microphone, place, motion sensors,
 * USB or the browser's payment sheet. Face ID (the passkey page) is not named here, so it keeps the browser's default (this origin only).
 */
export const PERMISSIONS_POLICY = 'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()';

/** The one place the set is put together. */
function headersOf(o: PageSet): Headers {
  const h: Headers = {
    'Cache-Control': 'no-store',
    'Referrer-Policy': o.referrer,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': o.csp,
    // Second pass, 4 Dec 2026: an old browser that does not read frame-ancestors still refuses to frame the page; a window that opened
    // one of our pages (or one we open) cannot reach it; and the page can ask the phone for nothing (PERMISSIONS_POLICY).
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': PERMISSIONS_POLICY,
  };
  if (o.noindex !== false) h['X-Robots-Tag'] = 'noindex, nofollow';
  if (hstsOn(o.baseUrl)) h['Strict-Transport-Security'] = HSTS_VALUE;
  return h;
}

const NONE = ["'none'"];
const SELF = ["'self'"];

/** The split request pages (/s/...): the split page's own set, kept as it was, plus HSTS on https. */
export const SPLIT_CSP = cspOf([
  ['default-src', NONE], ['script-src', SELF], ['style-src', ["'self'", ...THEME_STYLE_ORIGINS]], ['font-src', [...THEME_FONT_ORIGINS]],
  ['img-src', SELF], ['form-action', SELF], ['base-uri', NONE], ['frame-ancestors', NONE],
]);
export function splitPageHeaders(baseUrl?: string): Headers {
  return headersOf({ baseUrl, referrer: 'no-referrer', csp: SPLIT_CSP });
}

/**
 * The Face ID page and its JSON (/verify/...): its own script, its one inline style by hash (`styleHash`, from hashSource), same-origin
 * fetch, no form. no-referrer: the token in the path never leaves in a Referer (the page's own fetch sets referrerPolicy 'same-origin').
 */
export function verifyPageHeaders(baseUrl: string | undefined, styleHash: string): Headers {
  return headersOf({
    baseUrl, referrer: 'no-referrer',
    csp: cspOf([
      ['default-src', NONE], ['script-src', SELF], ['style-src', [styleHash, ...THEME_STYLE_ORIGINS]], ['font-src', [...THEME_FONT_ORIGINS]],
      ['connect-src', SELF], ['img-src', SELF],
      ['form-action', NONE], ['base-uri', NONE], ['frame-ancestors', NONE],
    ]),
  });
}

/**
 * The link, re-link, pay and billing pages (server/linkRoutes.ts page()): no script, the page's one inline <style> allowed by its hash
 * (`styleText` is the exact text between the tags), forms to this origin only ("Pretend I paid" in the simulator). no-referrer: every one
 * of them is reached by a token. No Plaid entry: Plaid Link is Plaid's hosted page, reached by a redirect (see the top of this file).
 */
export function linkPageHeaders(baseUrl: string | undefined, styleText: string): Headers {
  return headersOf({
    baseUrl, referrer: 'no-referrer',
    csp: cspOf([
      ['default-src', NONE], ['style-src', [hashSource(styleText), ...THEME_STYLE_ORIGINS]], ['font-src', [...THEME_FONT_ORIGINS]],
      ['img-src', SELF], ['form-action', SELF], ['base-uri', NONE], ['frame-ancestors', NONE],
    ]),
  });
}

/** The outside origins the send-money return page loads (server/sendBackPage.ts): the Google Fonts stylesheet and its font files. */
export const SEND_BACK_STYLE_ORIGINS = ['https://fonts.googleapis.com'] as const;
export const SEND_BACK_FONT_ORIGINS = ['https://fonts.gstatic.com'] as const;

/**
 * The page Plaid sends people back to after approving a payment (/send/back, server/sendBackPage.ts): the link-page set (no script,
 * no-referrer, forms nowhere) plus the stashai.co.uk fonts. Its one inline <style> by hash (`styleText`, the exact text between the tags).
 */
export function sendBackPageHeaders(baseUrl: string | undefined, styleText: string): Headers {
  return headersOf({
    baseUrl, referrer: 'no-referrer',
    csp: cspOf([
      ['default-src', NONE], ['style-src', [hashSource(styleText), ...SEND_BACK_STYLE_ORIGINS]], ['font-src', [...SEND_BACK_FONT_ORIGINS]],
      ['img-src', SELF], ['form-action', NONE], ['base-uri', NONE], ['frame-ancestors', NONE],
    ]),
  });
}

/**
 * The waitlist page (web/waitlist.html, a file we ship): its inline import map and style by hash (from the file itself), our own
 * module scripts, the font stylesheets and files, images from this origin (and data: for small inline images), fetch to this origin.
 */
export function waitlistPageHeaders(baseUrl: string | undefined, html: string): Headers {
  const inline = inlineHashes(html);
  return headersOf({
    baseUrl, referrer: 'same-origin', noindex: WAITLIST_NOINDEX,
    csp: cspOf([
      ['default-src', NONE], ['script-src', ["'self'", ...inline.scripts]], ['style-src', ["'self'", ...inline.styles, ...WAITLIST_STYLE_ORIGINS]],
      ['font-src', [...WAITLIST_FONT_ORIGINS]], ['img-src', ["'self'", 'data:']], ['connect-src', SELF],
      ['form-action', SELF], ['base-uri', NONE], ['frame-ancestors', NONE],
    ]),
  });
}

/** The simulator's sign-up page and control panel (SIMULATOR=1 only): our own scripts and styles, the event stream, our own images. */
export function adminPageHeaders(baseUrl?: string): Headers {
  return headersOf({
    baseUrl, referrer: 'same-origin',
    csp: cspOf([
      ['default-src', NONE], ['script-src', SELF], ['style-src', SELF], ['img-src', ["'self'", 'data:']], ['connect-src', SELF],
      ['form-action', SELF], ['base-uri', NONE], ['frame-ancestors', NONE],
    ]),
  });
}

/**
 * Any other HTML page (the admin sign-in page, a page added later): no script at all, inline styles only (the sign-in page styles its
 * tags inline), forms to this origin. FAIL-SAFE: the strictest set that still shows a plain page; no-referrer in case a token reached it.
 */
export function fallbackPageHeaders(baseUrl?: string): Headers {
  return headersOf({
    baseUrl, referrer: 'no-referrer',
    csp: cspOf([
      ['default-src', NONE], ['style-src', ["'unsafe-inline'"]], ['img-src', SELF], ['form-action', SELF], ['base-uri', NONE], ['frame-ancestors', NONE],
    ]),
  });
}

/** PUBLIC_BASE_URL from the environment (HSTS follows it). */
export function publicBaseUrl(env: Env): string | undefined {
  return env.PUBLIC_BASE_URL?.trim() || undefined;
}
