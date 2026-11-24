// Security run S4.1: the Face ID page behind a verify link, only with PASSKEY_ENABLED=1:
//   GET  /verify/:token          -> "Confirm it's you" and one button. Nothing about the person is on it; the same bytes for every live token.
//   POST /verify/:token/options  -> the options for navigator.credentials.create (adding one) or .get (using one), with a fresh challenge
//   POST /verify/:token/result   -> the browser's answer, checked (lock/passkey.ts); on success the link is used up and the action's
//                                   onVerified hooks run (lock/verifyLink.ts); an 'export' link (S6.1, DATA_VIEW_ENABLED=1) answers with
//                                   the one JSON download (lock/export.ts deliverExport)
// The page's script is the static file web/verify.js, served same-origin under /assets/ (no inline script). Registered from
// registerLinkRoutes (server/linkRoutes.ts), so it sits wherever the other link pages are, in production and in the tests.
//
// Which ceremony: an 'enrol' link, or a person with no passkey yet, ADDS one (S4.3: adding one counts as the check, because the phone
// demands the face or finger to make it); anyone else USES one of theirs.
//
// FAIL-SAFE, in order:
// - PASSKEY_ENABLED not exactly '1': no route at all (the usual 404) and /assets/verify.js answers 404 too.
// - A wrong, malformed, expired, used, failed-out or stopped person's token gets ONE page with ONE status (404): the same bytes whatever
//   the reason. The JSON routes likewise answer one fixed 404 for all of them.
// - POSTs must be JSON, from this origin (Origin / Sec-Fetch-Site), and are rate limited per address with every /verify request.
// - Any check that cannot be completed is "not verified". VERIFY_MAX_FAILS failed checks kill the link.
// - A token, challenge, credential id or key is never logged. The one operator line (a sign count that went backwards) is fixed words.
//
// Headers: security run S5.3's shared helper (server/pageHeaders.ts verifyPageHeaders), on the pages and the JSON alike.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Deps } from '../types';
import { errorName } from '../log';
import { createRateLimiter } from './rateLimit';
import { passkeyOn, PASSKEYS_MAX } from '../lock/config';
import { FROM_BANK_LINK, FROM_KEY, needsStrong, strongCredential } from '../lock/strength';
import { privateModeOn } from '../lock/privateMode';
import { createPasskeyFactor, passkeysOf } from '../lock/passkey';
import { consumeVerifyLink, findByVerifyToken, noteVerifyFailure, runVerifiedHooks, STEP_UP_KEY, STEP_UP_PASSED, steppedUp } from '../lock/verifyLink';
import * as copy from '../copy/verify';
import { revealTextOf } from '../lock/privateMode';
import { dataViewOn, deliverExport } from '../lock/export';
import * as sec from '../copy/security';
import { channelOf } from '../transport';
import { hashSource, verifyPageHeaders } from './pageHeaders';
import { ICON, THEME_STYLE, themedPage } from './theme';
import { sendDeadLink } from './deadLink';
import { noteDormantVerifyFailure, securityCounters, watchKeyOf } from './securityCounters';

const MINUTE = 60 * 1000;
/** /verify hits (page, options and result together) from one address. One check uses three. */
export const VERIFY_PAGE_PER_IP = { limit: 30, windowMs: MINUTE };
/** The page's own script in web/: served only with PASSKEY_ENABLED=1. */
export const VERIFY_ASSETS = ['verify.js'];
/**
 * P4 audit: links whose action can only be passed by USING an existing passkey (lock/hooks.ts onRemove and onDormant ignore one that was
 * added). With no passkey left they are dead, never an "add one" page.
 */
export const USE_ONLY_ACTIONS: readonly string[] = ['remove_passkey', 'dormant'];
/** The largest body the two POSTs take (an RSA 4096 key and its data are well under this). */
export const VERIFY_BODY_LIMIT = 32 * 1024;

/** The stashai.co.uk look (server/theme.ts, owner 24 Nov 2026) plus the Face ID mark and the button's busy state. */
const STYLE = `${THEME_STYLE}
.scan{position:relative;width:132px;height:132px;margin:0 auto 32px;border-radius:42px;background:var(--paper);display:flex;align-items:center;justify-content:center;box-shadow:0 1px 0 rgba(30,58,49,.06),0 26px 60px -30px rgba(30,58,49,.5)}
.scan .ring{border-radius:44px}
main.verify{text-align:center;align-items:center}
main.verify>p{margin-left:auto;margin-right:auto}
.btn:disabled{opacity:.6;cursor:default}
.safe{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:14px;font-size:14px;color:var(--ink-3)}
@media (prefers-color-scheme:dark){.scan svg{stroke:#AEC8A4}}`;
/** The one inline style block, allowed by its hash: no 'unsafe-inline' anywhere. */
const STYLE_HASH = hashSource(STYLE);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const LOCK = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

function shell(title: string, body: string, script: boolean): string {
  // The same wrap as every themed page, with this page's own style (theme + the Face ID mark), centred.
  return themedPage({ title, body, head: '<meta name="robots" content="noindex,nofollow">', tail: script ? '<script src="/assets/verify.js" defer></script>' : '' })
    .replace(`<style>${THEME_STYLE}</style>`, `<style>${STYLE}</style>`)
    .replace('<main>', '<main class="verify">');
}

const SCAN = `<div class="scan" aria-hidden="true"><div class="ring"></div><div class="ring r2"></div>${ICON.face}</div>`;

/**
 * The page for every live token: the same bytes for everyone (no name, no action, no figure). `withExport` (DATA_VIEW_ENABLED=1, S6.1)
 * adds the hidden download block the script fills after an export check passes; unset, the page is exactly as before.
 */
export function renderVerifyPage(withExport = false): string {
  const line = (id: string, text: string) => `<p id="${id}" hidden>${esc(text)}</p>`;
  return shell(copy.VERIFY_PAGE_TITLE, `${SCAN}<h1>${esc(copy.VERIFY_PAGE_TITLE)}</h1>
<p id="lead">${esc(copy.VERIFY_LEAD)}</p>
${line('msg-done', copy.VERIFY_DONE)}
${line('msg-tip-whatsapp', `${copy.VERIFY_ENROLLED} ${copy.TIP_WHATSAPP}`)}
${line('msg-tip-imessage', `${copy.VERIFY_ENROLLED} ${copy.TIP_IMESSAGE}`)}
${line('msg-step', copy.VERIFY_STEP_ADD)}
${line('msg-wait-added', copy.VERIFY_WAIT_ADDED)}
${line('msg-wait-young', copy.VERIFY_WAIT_YOUNG)}
${line('msg-failed', copy.VERIFY_FAILED)}
<div id="msg-nosupport" hidden><p>${esc(copy.VERIFY_NO_SUPPORT)}</p><p>${esc(copy.VERIFY_NO_SUPPORT_FALLBACK)}</p></div>
${line('msg-unavailable', copy.VERIFY_UNAVAILABLE)}
${line('msg-full', copy.VERIFY_TOO_MANY)}
${line('msg-error', copy.VERIFY_ERROR)}
${line('msg-dead', `${copy.VERIFY_DEAD_TITLE}. ${copy.VERIFY_DEAD_BODY}`)}
${line('msg-busy', `${copy.VERIFY_BUSY_TITLE}. ${copy.VERIFY_BUSY_BODY}`)}
<div id="msg-reveal" hidden></div>
${withExport ? `<div id="msg-export" hidden><p>${esc(sec.EXPORT_PAGE_READY)}</p><a class="btn" id="export-link" href="#" download="stash-data.json">${esc(sec.EXPORT_PAGE_BUTTON)}</a></div>
${line('msg-export-limit', sec.EXPORT_PAGE_LIMIT)}
` : ''}<noscript><p>${esc(copy.VERIFY_NOSCRIPT)}</p></noscript>
<button class="btn" id="go" type="button">${esc(copy.VERIFY_BUTTON)}</button>
<p class="safe">${LOCK}Your face or fingerprint stays on your phone. Stash never sees it.</p>`, true);
}

function renderVerifyBusy(): string {
  return shell(copy.VERIFY_BUSY_TITLE, `${SCAN}<h1>${esc(copy.VERIFY_BUSY_TITLE)}</h1><p>${esc(copy.VERIFY_BUSY_BODY)}</p>`, false);
}

export interface VerifyRoutesOptions {
  deps: Deps;
  env: Record<string, string | undefined>;
  /** The public base URL (PUBLIC_BASE_URL): its origin is the only one accepted, its host the default rp id. */
  baseUrl: string;
  /** Wall-clock ms for the rate limit (tests pass a fake). Default Date.now. Token and challenge ages use deps.clock. */
  now?: () => number;
  log?: (line: string) => void;
}

/** The /assets/ request is for one of the page's own files (decoded and normalised by the static router). */
function isVerifyAsset(req: FastifyRequest): boolean {
  if (req.routeOptions?.url !== '/assets/*') return false;
  const p = String((req.params as Record<string, unknown> | undefined)?.['*'] ?? '').replace(/^\/+/, '').toLowerCase();
  return VERIFY_ASSETS.includes(p);
}

function originOf(url: string): string | null {
  try { return new URL(url).origin; } catch { return null; }
}

export function registerVerifyRoutes(app: FastifyInstance, o: VerifyRoutesOptions): void {
  if (!passkeyOn(o.env)) {
    // The script sits in web/ beside the public files; with the switch off it answers like any file that is not there.
    app.addHook('onRequest', async (req, reply) => {
      if (isVerifyAsset(req)) return reply.callNotFound();
    });
    return;
  }
  const { deps, env, baseUrl } = o;
  const log = o.log ?? (() => {});
  const byIp = createRateLimiter({ ...VERIFY_PAGE_PER_IP, now: o.now ?? Date.now, byAddress: true }); // an IPv6 caller counts by its /64
  const ownOrigin = originOf(baseUrl);
  // no-referrer: the token in the path never leaves in a Referer. The page's own fetch sets referrerPolicy 'same-origin' so its POSTs
  // still carry this origin in Origin (a no-referrer POST would say Origin: null, which the check below refuses).
  const headers = verifyPageHeaders(baseUrl, STYLE_HASH);
  const html = (reply: FastifyReply, status: number, body: string) =>
    reply.code(status).headers(headers).header('Content-Type', 'text/html; charset=utf-8').send(body);
  const json = (reply: FastifyReply, status: number, body: unknown) =>
    reply.code(status).headers(headers).header('Content-Type', 'application/json; charset=utf-8').send(JSON.stringify(body));
  // One answer for every dead token on the JSON routes, whatever the reason.
  const deadJson = (reply: FastifyReply) => json(reply, 404, { error: copy.VERIFY_DEAD_TITLE });

  const limited = async (req: FastifyRequest, reply: FastifyReply) => {
    if (byIp.take(req.ip).ok) return;
    if (req.method === 'GET') return html(reply, 429, renderVerifyBusy());
    return json(reply, 429, { error: copy.VERIFY_BUSY_TITLE });
  };

  /** A POST from this page only: JSON, and no other origin or site (a missing header is allowed: the token is the real key). */
  const refusedPost = (req: FastifyRequest): boolean => {
    const type = String(req.headers['content-type'] ?? '').toLowerCase();
    if (!type.startsWith('application/json')) return true;
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    if (typeof origin === 'string' && origin !== '' && origin !== ownOrigin) return true;
    if (typeof site === 'string' && site !== 'same-origin' && site !== 'none') return true;
    return false;
  };

  /** The passkey checks for this person: a credential id that is already someone else's is refused. */
  const factorFor = (userId: string) => createPasskeyFactor({
    baseUrl, env,
    takenElsewhere: (id) => deps.store.list().some((s) => s.profile.userId !== userId && (s.passkey?.creds ?? []).some((c) => c.id === id)),
  });

  const page = renderVerifyPage(dataViewOn(env));

  app.get<{ Params: { token: string } }>('/verify/:token', { onRequest: limited }, async (req, reply) => {
    if (!findByVerifyToken(deps, req.params.token)) {
      securityCounters().deadToken(req.ip); // S5.4: counted in memory per address, never logged with the address or the token
      return sendDeadLink(reply, baseUrl); // hardening D2: the one dead-link page every token route shares
    }
    return html(reply, 200, page);
  });

  app.post<{ Params: { token: string } }>('/verify/:token/options', { onRequest: limited, bodyLimit: VERIFY_BODY_LIMIT }, async (req, reply) => {
    if (refusedPost(req)) return json(reply, 403, { error: copy.VERIFY_FAILED });
    const hit = findByVerifyToken(deps, req.params.token);
    if (!hit) { securityCounters().deadToken(req.ip); return deadJson(reply); }
    const { state, link } = hit;
    const now = deps.clock.now();
    const factor = factorFor(state.profile.userId);
    // Rework 1 (CRITICAL): a person who already has a passkey can add another ONLY after using one of theirs on this same link (the
    // 'enrol' link's step-up). Every other link for such a person only ever USES one: holding the phone is not enough to add a key.
    const have = passkeysOf(state).length;
    // P4 audit: a link that can only USE a passkey (removing Face ID, a quiet number proving itself) has nothing to check once every
    // passkey is gone (removed on another link, or by NOT ME). It used to fall through to ADDING one, silently, for whoever opened it.
    // FAIL-SAFE: it answers as a dead link and nothing is added.
    if (have === 0 && USE_ONLY_ACTIONS.includes(link.action)) return deadJson(reply);
    if (link.action === 'enrol' && have >= PASSKEYS_MAX) return json(reply, 200, { mode: 'full' });
    const adding = have === 0 || (link.action === 'enrol' && steppedUp(link));
    if (adding) {
      const started = factor.startEnrol(state, link.token, now);
      if (!started.ok) return json(reply, 200, { mode: started.why === 'too_many' ? 'full' : 'unavailable' });
      deps.store.put(state);
      return json(reply, 200, { mode: 'create', publicKey: started.options });
    }
    const started = factor.startVerify(state, link.token, now);
    if (!started.ok) return json(reply, 200, { mode: 'unavailable' });
    deps.store.put(state);
    return json(reply, 200, { mode: 'get', publicKey: started.options });
  });

  app.post<{ Params: { token: string }; Body: unknown }>('/verify/:token/result', { onRequest: limited, bodyLimit: VERIFY_BODY_LIMIT }, async (req, reply) => {
    if (refusedPost(req)) return json(reply, 403, { error: copy.VERIFY_FAILED });
    const hit = findByVerifyToken(deps, req.params.token);
    if (!hit) { securityCounters().deadToken(req.ip); return deadJson(reply); }
    const { state, link } = hit;
    const now = deps.clock.now();
    const factor = factorFor(state.profile.userId);
    // The ceremony is the one the challenge was issued for (no challenge for this link: refused inside the check).
    const ceremony = state.passkey?.challenge?.token === link.token ? state.passkey.challenge.ceremony : 'get';
    // Rework 1: FAIL-SAFE, adding a passkey for someone who already has one needs the step-up first (refused here as a failed check).
    const addRefused = (ceremony === 'create' && passkeysOf(state).length > 0 && !(link.action === 'enrol' && steppedUp(link)))
      || (ceremony === 'create' && USE_ONLY_ACTIONS.includes(link.action)); // P4 audit: these links never add one
    const result = addRefused ? { ok: false as const, why: 'challenge' as const }
      : ceremony === 'create' ? factor.enrol(state, req.body, link.token, now) : factor.verify(state, req.body, link.token, now);
    if (!result.ok) {
      securityCounters().passkeyFailed(); // S5.4: one more failed check across everyone (a count, nothing about the person)
      // S5.4: a dormant number's verify that failed (S4.5), counted under a one-way hash of the user id (never the phone or the id).
      if (link.action === 'dormant') noteDormantVerifyFailure(watchKeyOf(state.profile.userId));
      if (result.why === 'sign_count') log('passkey check refused: the sign count went backwards (the passkey may have been copied)');
      noteVerifyFailure(state, link.token);
      deps.store.put(state);
      return json(reply, 400, { ok: false });
    }
    // Rework 1: the step-up of an 'enrol' link for someone who already has a passkey: one of theirs was just used, so the SAME link
    // may now add another (the page asks for a second tap: the phone's own sheet needs its own tap). Nothing else runs yet.
    if (link.action === 'enrol' && ceremony === 'get') {
      link.payload = { ...(link.payload ?? {}), [STEP_UP_KEY]: STEP_UP_PASSED };
      if (state.passkey?.challenge?.token === link.token) delete state.passkey.challenge;
      deps.store.put(state);
      return json(reply, 200, { ok: true, next: 'create' });
    }
    // Final-review rework (lock/strength.ts): where a new passkey came from, and whether this check is strong. A first passkey added on a
    // STRONG_ACTION's link is saved but does not pass it; nor does a passkey younger than PASSKEY_TRUST_MS unless it came from the
    // bank-link page. Then nothing of the action runs: the payback hold keeps running, no export or reveal is given.
    if (ceremony === 'create') {
      const added = state.passkey?.creds.find((c) => c.id === result.credentialId);
      if (added) added.origin = link.action !== 'enrol' ? 'risky_link' : link.payload?.[FROM_KEY] === FROM_BANK_LINK ? 'bank_link' : 'chat';
    }
    const strong = ceremony === 'get' && strongCredential(state.passkey?.creds.find((c) => c.id === result.credentialId), now);
    // Used up and saved BEFORE anything else runs: a second request, or a hook that throws, can never run the action twice.
    consumeVerifyLink(state, link.token);
    deps.store.put(state);
    // Final-review fix: while private mode is on, removing Face ID turns it off too, so it needs the same strong check.
    const strongNeeded = needsStrong(link.action) || (link.action === 'remove_passkey' && privateModeOn(state, env));
    if (strongNeeded && !strong) {
      if (ceremony === 'create') {
        try { await deps.send(state.profile.userId, 'reply', sec.NOTICE_FACE_ID_ADDED); } catch { log('verify notice not sent'); }
      }
      return json(reply, 200, { ok: true, wait: ceremony === 'create' ? 'added' : 'young' });
    }
    try {
      await runVerifiedHooks({
        deps, state, action: link.action as Parameters<typeof runVerifiedHooks>[0]['action'],
        ...(link.payload ? { payload: link.payload } : {}), how: ceremony === 'create' ? 'enrolled' : 'verified', strong,
      });
    } catch (err) {
      log(`verify action failed (${errorName(err)})`);
      return json(reply, 200, { ok: false, error: 'server' });
    }
    // S4.2: after adding Face ID from an "add" link the page shows the one tip line for their app (said only once the check passed).
    if (link.action === 'enrol') return json(reply, 200, { ok: true, tip: channelOf(state) === 'imessage' ? 'imessage' : 'whatsapp' });
    // S6.1 (DATA_VIEW_ENABLED=1): the one download, in this answer only: never stored, never sent in chat, never logged.
    if (link.action === 'export' && dataViewOn(env)) {
      try {
        const out = await deliverExport(deps, state, env);
        return json(reply, 200, out.ok ? { ok: true, download: out.file } : { ok: false, error: out.why });
      } catch (err) {
        log(`export failed (${errorName(err)})`);
        return json(reply, 200, { ok: false, error: 'server' });
      }
    }
    // S4.4: a locked topic's answer, sealed in the (now used up) link, is shown on the page only now that the check passed. Never logged.
    const reveal = revealTextOf(link);
    return json(reply, 200, reveal ? { ok: true, reveal } : { ok: true });
  });
}
