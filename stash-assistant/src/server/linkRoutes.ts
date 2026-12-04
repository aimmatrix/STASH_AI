// The pages behind the links Stash texts:
//   GET /link/:token          -> the country's bank provider (or the demo bank list)
//   GET /link/:token?bank=<id> -> a provider with no bank list of its own (Fena): /link/:token lists the banks, the tap comes back here
//   GET /link/:token/back     -> the provider sends them back here; Stash takes over in the chat
//   GET <TrueLayer redirect>  -> same as /back (TrueLayer only allows its registered redirect URI)
//   GET /pay/:token           -> Stripe Checkout at the price for their country (billing/price.ts; a test button without Stripe;
//                                a country with no price at all gets a "coming soon" page and no checkout; a founder inside their
//                                free months gets "nothing to pay" and no checkout; a refund not yet cancelled at Stripe gets support)
//   GET /billing/:token       -> one button (a GET never spends the link: a link preview cannot use it up)
//   POST /billing/:token      -> the tap: the link is spent, then a fresh Stripe customer-portal session (update the card, cancel)
//   GET /billing/back         -> where the portal sends them back to: "head back to the chat"
//   GET /send/back            -> SEND_MONEY_ENABLED=1 only: where Plaid sends them back after approving a payment at their bank
// Small server-rendered pages: one message, one action, nothing to fill in.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Deps, UserState } from '../types';
import type { Providers } from '../bank';
import { demoChoices, providerForUser } from '../bank';
import { describeFailure, LinkError, type BankProvider } from '../bank/types';
import { COUNTRIES, countryFor, timeZoneFor } from '../bank/countries';
import { errorName } from '../log';
import { bankByRelinkToken, completeLink, failLink, findByAddToken, findByBillingToken, findByLinkToken, findByPayToken, findByRelinkToken } from '../brain/linking';
import { MAX_BANKS, banksOf, multiBankOn } from '../bank/banks';
import { BANK_SEARCH_MAX, matchBanks } from '../bank/bankSearch';
import { cleanToken, newToken } from '../brain/identity';
import { completeRelink, landBank } from '../bank/sync';
import { markPaid } from '../brain/trial';
import { revokeLinked, stillThere } from '../brain/stop';
import { priceForUser } from '../billing/price';
import { accessOf, restartAllowed, simulatedSubscription } from '../billing/subscription';
import { founderEndDay } from '../billing/founders';
import { applyCheckoutSession } from '../billing/stripeEvents';
import { createBilling } from '../billing/portal';
import { longDay } from '../copy/billing';
import { channelOf } from '../transport';
import { stripeConfig, StripeError, stripeWhy, type Fetch } from './stripe';
import { createRateLimiter, LINK_PAGE_PER_IP } from './rateLimit';
import { adminSecretProblem, createAdminAuth, simulatorOn } from './adminAuth';
import { registerSplitRoutes, type SplitRoutesOptions } from './splitRoutes';
import { registerRequestRoutes } from './requestRoutes';
import { registerActivityRoutes } from './activityRoutes';
import { featureOn } from '../features';
import { registerVerifyRoutes } from './verifyRoutes';
import { registerExportRoutes } from './exportRoutes';
import { linkPageHeaders, sendBackPageHeaders } from './pageHeaders';
import { SEND_BACK_STYLE, sendBackPage } from './sendBackPage';
import { BTN_ICON, chatCard, heading, ICON, iconTile, noteCard, pill, THEME_STYLE, themedPage } from './theme';
import { chatHref } from './chatLink';
import { securityCounters } from './securityCounters';
import { sendDeadLink } from './deadLink';
import { passkeyOn, tempDomainProblem } from '../lock/config';
import { passkeysOf } from '../lock/passkey';
import { FROM_BANK_LINK, FROM_KEY } from '../lock/strength';
import { consumeVerifyLink, createVerifyLink, findByVerifyToken, verifyPath } from '../lock/verifyLink';
import { ensureLockHooks } from '../lock/hooks';
import { dormantOn, findByDormantRelinkToken, isDormant, noteBankProved, sameHeldAccount } from '../lock/dormant';
import * as verifyCopy from '../copy/verify';
import { DORMANT_OTHER_BANK, NOTICE_DORMANT_VERIFIED } from '../copy/security';

export interface LinkRoutesOptions {
  deps: Deps;
  providers: Providers;
  env: Record<string, string | undefined>;
  baseUrl: string;
  stripeFetch?: Fetch;
  /** Wall-clock ms for the admin-failure limit (tests pass a fake). Default Date.now. */
  now?: () => number;
  log?: (line: string) => void;
  /** Tests await the background work (categorising + digest) instead of racing it. */
  onBackground?: (p: Promise<void>) => void;
  /** The request page's first "I've paid" for a person (task 11.3; wired by 11.4). Only used with SPLIT_ENABLED=1. */
  onSplitClaimed?: SplitRoutesOptions['onClaimed'];
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

/**
 * The link pages wear the stashai.co.uk look (server/theme.ts; owner 24 Nov 2026). Their one inline style is THEME_STYLE. Security run
 * S5.3: allowed by its hash in linkPageHeaders (server/pageHeaders.ts), never 'unsafe-inline'. The pages load no script: the Face ID
 * button (S4.2) is a plain link to /verify/<token>, whose own page loads verify.js under its own CSP.
 */
function pageWith(headers: Record<string, string>, reply: FastifyReply, status: number, title: string, body: string, head = '', foot = ''): FastifyReply {
  return reply.code(status).headers(headers).header('Content-Type', 'text/html; charset=utf-8').send(themedPage({ title, body, foot, head }));
}

const appName = (state: UserState) => (channelOf(state) === 'imessage' ? 'iMessage' : 'WhatsApp');

export function registerLinkRoutes(app: FastifyInstance, o: LinkRoutesOptions): void {
  // Security run S5.3: every link, re-link, pay, billing and /protect page carries the shared set (no script, its style by hash,
  // no-referrer, HSTS on an https address). Every page() below is this one.
  const linkHeaders = linkPageHeaders(o.baseUrl, THEME_STYLE);
  const page = (reply: FastifyReply, status: number, title: string, body: string, foot = '') => pageWith(linkHeaders, reply, status, title, body, '', foot);
  const { deps, providers, env } = o;
  const log = o.log ?? (() => {});
  // "Back to WhatsApp" (or iMessage): opens their chat with Stash, types nothing. '' when that app is not set up here.
  const backToChat = (app: 'whatsapp' | 'imessage'): string => {
    const href = chatHref(env, app);
    return href ? `<a class="btn" href="${esc(href)}">${BTN_ICON.chat}Back to ${app === 'imessage' ? 'iMessage' : 'WhatsApp'}</a>` : '';
  };
  const backTo = (state: UserState) => backToChat(channelOf(state) === 'imessage' ? 'imessage' : 'whatsapp');
  // The bank step worked (first link, added bank, re-link). The Face ID offer, when there is one, is the one button; else "Back to ...".
  const linkedPage = (reply: FastifyReply, state: UserState, kind: 'first' | 'added' | 'again', offer: string): FastifyReply => {
    const app = appName(state);
    const body = kind === 'first'
      ? `${iconTile(ICON.check)}${pill('Bank linked')}${heading('You\u2019re', 'in.')}<p>Stash is reading your transactions and will text you in a moment.</p>${chatCard(`Typing to you on ${app}`)}`
      : kind === 'added'
        ? `${iconTile(ICON.check)}${pill('Bank linked')}${heading('Bank', 'added.')}<p>Stash is reading it now. Head back to ${app}.</p>`
        : `${iconTile(ICON.check)}${pill('Bank linked again')}${heading('All', 'up to date.')}<p>Stash is up to date. Head back to ${app}.</p>`;
    return page(reply, 200, 'Linked', body, offer || backTo(state));
  };
  // The bank step did not work. `reason` is escaped here; `next` (already escaped) says how to get a new link.
  const notLinkedPage = (reply: FastifyReply, reason: string, next: string, foot = ''): FastifyReply =>
    page(reply, 200, "Didn't link",
      `${iconTile(ICON.broken, 'warn')}${pill('Not linked yet', 'warn')}${heading('That didn\u2019t', 'link.')}<p>${esc(reason)}</p>${next ? noteCard(next) : ''}`, foot);
  // Paid (or already paying): the one button goes back to the chat. `justPaid`: Stripe's return after the checkout.
  const allSet = (reply: FastifyReply, state: UserState, justPaid: boolean): FastifyReply =>
    page(reply, 200, 'All set',
      `${iconTile(ICON.check)}${pill(justPaid ? 'Payment set up' : 'Stash is on')}${heading('You\u2019re all', 'set.')}<p>${justPaid ? 'Thanks for keeping Stash. ' : ''}Carry on in ${appName(state)}.</p>`,
      `${backTo(state)}<p class="note">Change your card or cancel any time: text BILLING.</p>`);
  // A bank page that did not open; one button tries again.
  const didntOpen = (reply: FastifyReply, msg: string, retry: string): FastifyReply =>
    page(reply, 502, 'Try again', `${iconTile(ICON.broken, 'warn')}${heading('That didn\u2019t', 'open.')}<p>${esc(msg)}</p>`,
      `<a class="btn" href="${esc(retry)}">Try again</a>`);
  /**
   * Fena (bank/fena.ts) has no bank list of its own: the person picks their bank here first. A provider without banks() is never
   * asked (`{}`: start straight away, as before). `{ bank }`: a bank from the list was picked. `{ reply }`: the list page (or a
   * "didn't load" page) was sent instead. The id in the query is only taken when it is on the provider's own list.
   */
  const POPULAR_BANKS = 800;
  async function pickBank(provider: BankProvider, token: string, query: Record<string, string>, reply: FastifyReply): Promise<{ bank?: string; reply?: FastifyReply }> {
    if (!provider.banks) return {};
    const list = await provider.banks().catch(() => []);
    if (list.length === 0) return { reply: didntOpen(reply, "Your bank list didn't load. Try again in a minute.", `/link/${token}`) };
    const asked = typeof query.bank === 'string' ? query.bank : '';
    if (asked && list.some((b) => b.id === asked)) return { bank: asked };
    const here = `/link/${esc(token)}`;
    const row = (b: { id: string; name: string }) => `<a class="choice" href="${here}?bank=${encodeURIComponent(b.id)}">${esc(b.name)}</a>`;
    const intro = `${iconTile(ICON.bank, 'calm')}${heading('Pick your', 'bank.')}<p>You'll approve Stash in your banking app. Stash can only read your balance and payments. It can't move money.</p>`;
    // Owner, 3 Dec 2026: the full list is too long to scroll. A search box (a plain GET form: the link pages run no script) filters it
    // on the server; ?q= is only ever matched against the provider's own list and printed escaped.
    const q = typeof query.q === 'string' ? query.q.trim().slice(0, BANK_SEARCH_MAX) : '';
    const search = `<form class="find" method="get" action="${here}" role="search"><label class="sr" for="bank-q">Search for your bank</label>`
      + `<input id="bank-q" name="q" type="search" value="${esc(q)}" placeholder="Search for your bank" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="${BANK_SEARCH_MAX}">`
      + `<button type="submit">Search</button></form>`;
    if (q) {
      const found = matchBanks(list, q);
      const all = `<a class="quiet" href="${here}">See all banks</a>`;
      const body = found.length > 0
        ? `${found.map(row).join('')}${all}`
        : `<p class="none">No bank matches “${esc(q)}”. Check the spelling, or try part of the name.</p>${all}`;
      return { reply: page(reply, 200, 'Pick your bank', `${intro}${search}${body}`) };
    }
    const top = list.filter((b) => (b.popularity ?? 0) >= POPULAR_BANKS);
    const rest = list.filter((b) => !top.includes(b));
    const first = top.length >= 4 ? top : list;
    const more = top.length >= 4 && rest.length > 0 ? `<details class="more"><summary>More banks</summary>${rest.map(row).join('')}</details>` : '';
    return {
      reply: page(reply, 200, 'Pick your bank', `${intro}${search}${first.map(row).join('')}${more}`),
    };
  }
  // Security audit (HTTP edge; always on, changes no normal answer): one per-address limit over every page here together
  // (LINK_PAGE_PER_IP), checked before any token lookup or provider call. Past it: one plain 429 page, nothing looked up, nothing logged.
  const byIp = createRateLimiter({ ...LINK_PAGE_PER_IP, now: o.now ?? Date.now, byAddress: true });
  const limited = async (req: FastifyRequest, reply: FastifyReply) => {
    if (byIp.take(req.ip).ok) return;
    reply.header('Retry-After', '60');
    return page(reply, 429, 'Too many tries', '<h1>Too many tries</h1><p>Wait a minute, then open the link again.</p>');
  };
  // "Pretend I paid" exists only with SIMULATOR=1 (and ALLOW_TEST_PAY not 0), and then needs the admin secret.
  // With the simulator off the route is not registered at all (404), and the button is not drawn.
  const simulator = simulatorOn(env);
  if (simulator) {
    const problem = adminSecretProblem(env);
    if (problem) throw new Error(problem);
  }
  const admin = simulator && env.ALLOW_TEST_PAY !== '0' ? createAdminAuth(env, { now: o.now ?? Date.now }) : null;
  const background = (p: Promise<void>) => {
    const safe = p.catch((err) => log(`link background failed (${errorName(err)})`));
    o.onBackground?.(safe);
  };
  const backUrl = (token: string) => `${o.baseUrl}/link/${token}/back`;
  // Hardening D2 (live probe 8.1): every dead token on /link, /pay and /billing answers the one shared page (server/deadLink.ts).
  const expired = (reply: FastifyReply) => sendDeadLink(reply, o.baseUrl);

  // Security S4.2 (PASSKEY_ENABLED=1 only; unset, protect() is '' and every page is byte-identical to before): right after the bank
  // step succeeds, one button to add Face ID and a small "Not now". No chat message ever asks for it. Shown only to someone with no
  // passkey yet, on an address where one may be added (lock/config.ts tempDomainProblem). "Not now" changes nothing: it is a plain page.
  if (passkeyOn(env)) ensureLockHooks();
  // `trusted` (final-review fix): only the first link at sign-up and a re-link that returned an account the record already holds prove
  // the person, so only then is the passkey marked 'bank_link' (a strong check at once, lock/strength.ts). An added bank, or a re-link to
  // a new account, proves nothing about who holds the phone: its passkey is an ordinary new one ('chat') and waits PASSKEY_TRUST_MS.
  const protect = (state: UserState, userAgent: unknown, trusted: boolean): string => {
    if (!passkeyOn(env) || passkeysOf(state).length > 0 || tempDomainProblem(o.baseUrl, env)) return '';
    if (isDormant(state, deps.clock.now(), {}, env)) return ''; // rework 1: a dormant record never gains a passkey from a link page
    const url = createVerifyLink({ clock: deps.clock, baseUrl: o.baseUrl }, state, 'enrol', trusted ? { [FROM_KEY]: FROM_BANK_LINK } : undefined, env);
    if (!url) return '';
    if (stillThere(deps, state)) deps.store.put(state);
    const token = url.slice(url.lastIndexOf('/') + 1);
    const label = /android/i.test(String(userAgent ?? '')) ? verifyCopy.PROTECT_BUTTON_ANDROID : verifyCopy.PROTECT_BUTTON;
    const app = channelOf(state) === 'imessage' ? 'imessage' : 'whatsapp';
    return `<a class="btn" href="${esc(verifyPath(token))}">${BTN_ICON.face}${esc(label)}</a><a class="choice" href="/protect/later?app=${app}&amp;t=${esc(token)}">${esc(verifyCopy.PROTECT_NOT_NOW)}</a>`;
  };
  // Security S4.5 (DORMANT_GUARD=1 only; unset, false): a bank link or re-link that succeeded is a proof, and ends a dormancy. The person
  // is told in one line (S6.4) when it did.
  // Rework 1 (CRITICAL): only a re-link that returned an account the record already holds (`provesAccount`) may end a dormancy; a
  // first link or an added bank never does, and nothing is recorded for a dormant record then.
  const bankProved = async (state: UserState, provesAccount: boolean): Promise<void> => {
    if (!dormantOn(env) || !stillThere(deps, state)) return;
    if (!provesAccount && isDormant(state, deps.clock.now(), {}, env)) return;
    const ended = noteBankProved(state, deps.clock.now(), env);
    deps.store.put(state);
    if (ended && passkeyOn(env)) await deps.send(state.profile.userId, 'reply', NOTICE_DORMANT_VERIFIED);
  };
  if (passkeyOn(env)) {
    app.get<{ Querystring: Record<string, string> }>('/protect/later', { onRequest: limited }, async (req, reply) => {
      // Audit 16 Nov: "Not now" ENDS the add link this page offered. That link gives a passkey trusted at once ('bank_link',
      // lock/strength.ts), so left live it let whoever reopened the page inside VERIFY_LINK_TTL_MS (Back, the history, a forwarded
      // address) add a trusted one after the person had said no. It only ever cancels an 'enrol' link; a wrong, missing or other token
      // changes nothing, and the page is the same bytes either way (FAIL-SAFE: nothing about the token is shown).
      const declined = findByVerifyToken(deps, req.query.t);
      if (declined && declined.link.action === 'enrol') {
        consumeVerifyLink(declined.state, declined.link.token);
        if (stillThere(deps, declined.state)) deps.store.put(declined.state);
      }
      const later = req.query.app === 'imessage' ? 'imessage' : 'whatsapp';
      const tip = later === 'imessage' ? verifyCopy.TIP_IMESSAGE : verifyCopy.TIP_WHATSAPP;
      return page(reply, 200, verifyCopy.PROTECT_LATER_TITLE,
        `${iconTile(ICON.shield)}${heading('No', 'problem.')}<p>${esc(tip)}</p>`, backToChat(later));
    });
  }

  /** The page behind the one re-link text: the bank's own login again, for a user whose consent ended. */
  async function relinkStart(state: UserState, reply: FastifyReply, token: string, query: Record<string, string> = {}): Promise<FastifyReply> {
    // Run 9 task 21.1 (MULTI_BANK_ENABLED=1): the one record whose link this is. Unset: state.bank, as before.
    const bank = bankByRelinkToken(state, token, deps.clock.now()) ?? state.bank!;
    const provider = providers[bank.provider];
    if (!provider.configured || provider.id === 'demo') {
      return page(reply, 503, 'Not ready yet', `<h1>Not switched on yet</h1><p>Linking banks here isn't set up yet. Stash will text you when it is.</p>`);
    }
    const picked = await pickBank(provider, token, query, reply);
    if (picked.reply) return picked.reply;
    try {
      const started = await provider.start({
        token: bank.relinkToken!, callbackUrl: backUrl(bank.relinkToken!), userId: state.profile.userId, name: state.profile.name,
        ...(state.profile.email ? { email: state.profile.email } : {}), phone: state.profile.phone, country: state.profile.country ?? 'GB',
        ...(picked.bank ? { bank: picked.bank } : {}),
      });
      // Deleted (or replaced) while the bank was being asked (task 5.2): nothing is saved and nobody is sent on to the bank. The old record
      // put back would bring the person back with their phone and email. FAIL-SAFE: a link that goes nowhere is worse than one more link.
      if (!stillThere(deps, state)) return expired(reply);
      bank.relinkMeta = started.meta;
      deps.store.put(state);
      return reply.redirect(started.url, 302);
    } catch (err) {
      log(`relink start failed, ${describeFailure(provider.id, err)}`);
      const msg = err instanceof LinkError ? err.message : "The bank link didn't open. Try again in a minute.";
      return didntOpen(reply, msg, `/link/${bank.relinkToken!}`);
    }
  }

  /**
   * The user is back from the bank after the re-link: their cash logs stay, nothing is counted twice. The token is CLAIMED first
   * (replaced by a new one before the bank is asked), so a second callback with the same link, even one that arrives while this
   * one is still reading, finds nothing and changes nothing.
   */
  async function relinkBack(state: UserState, query: Record<string, string>, reply: FastifyReply, claimed: string, ua?: unknown): Promise<FastifyReply> {
    const bank = bankByRelinkToken(state, claimed, deps.clock.now()) ?? state.bank!;
    const recordId = multiBankOn() ? bank.id : undefined;
    const token = bank.relinkToken!;
    const meta = bank.relinkMeta;
    const provider = providers[bank.provider];
    const claimedAt = bank.relinkTokenAt;
    const claimedAs = newToken();
    bank.relinkToken = claimedAs;
    bank.relinkTokenAt = deps.clock.now().toISOString();
    bank.relinkMeta = undefined;
    deps.store.put(state);
    try {
      const linked = await provider.finish({ token, callbackUrl: backUrl(token), query, meta, tz: timeZoneFor(state.profile) });
      // Whether the sign-in returned an account this record already holds: worked out BEFORE the re-link replaces the record's accounts.
      const vault = deps.bank?.vault;
      const open = vault ? (sealed: string) => vault.open(sealed, state.profile.userId) : undefined;
      const held = passkeyOn(env) || dormantOn(env) ? sameHeldAccount(state, linked, open) : false;
      // Security S4.5 rework 1 (CRITICAL; DORMANT_GUARD=1 only): for a dormant record the sign-in must return an account it already
      // holds. Any other account is refused BEFORE anything is merged: the new consent is ended at the provider, the record is unchanged
      // and stays dormant.
      if (isDormant(state, deps.clock.now(), {}, env)) {
        if (!held) {
          await revokeLinked(deps, linked, state.profile.userId);
          log('dormant re-link refused: not an account this record holds');
          return notLinkedPage(reply, DORMANT_OTHER_BANK, '', backTo(state));
        }
      }
      await completeRelink(deps, state, linked, recordId);
      await bankProved(state, true);
      return linkedPage(reply, state, 'again', protect(state, ua, held));
    } catch (err) {
      const reason = err instanceof LinkError ? err.message : 'Something went wrong on our side.';
      log(`relink finish failed, ${describeFailure(provider.id, err)}`);
      // Hardening D2 (SRV-10): the bank gave no good answer for this link, so the claim is undone: the link the person was texted works
      // again (a caller with no bank code cannot burn it), and no new token is ever shown to the caller.
      if (bank.relinkToken === claimedAs && stillThere(deps, state)) {
        bank.relinkToken = token;
        bank.relinkTokenAt = claimedAt;
        bank.relinkMeta = meta;
        deps.store.put(state);
      }
      return notLinkedPage(reply, reason, 'Open the link Stash texted you to try again.', backTo(state));
    }
  }

  /**
   * Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only; findByAddToken finds nothing with it unset): the "add a bank" page. The provider follows
   * their country, never the query (no demo bank here). Bank count is checked again when it lands (bank/sync.ts landBank).
   */
  async function addStart(state: UserState, reply: FastifyReply, query: Record<string, string> = {}): Promise<FastifyReply> {
    const add = state.addBank!;
    const provider = providerForUser(providers, { phone: state.profile.phone, country: state.profile.country ?? 'GB' }, env);
    if (!provider.configured || provider.id === 'demo') {
      return page(reply, 503, 'Not ready yet', `<h1>Not switched on yet</h1><p>Linking banks here isn't set up yet. Stash will text you when it is.</p>`);
    }
    if (banksOf(state).length >= MAX_BANKS) {
      return page(reply, 200, 'Too many banks', `${iconTile(ICON.bank, 'calm')}${heading(`You have ${MAX_BANKS}`, 'banks linked.')}<p>Remove one in the chat first, then ask for a new link.</p>`, backTo(state));
    }
    const picked = await pickBank(provider, add.token, query, reply);
    if (picked.reply) return picked.reply;
    try {
      const started = await provider.start({
        token: add.token, callbackUrl: backUrl(add.token), userId: state.profile.userId, name: state.profile.name,
        ...(state.profile.email ? { email: state.profile.email } : {}), phone: state.profile.phone, country: state.profile.country ?? 'GB',
        ...(picked.bank ? { bank: picked.bank } : {}),
      });
      if (!stillThere(deps, state) || state.addBank?.token !== add.token) return expired(reply);
      state.addBank = { ...add, provider: provider.id, ...(started.meta ? { meta: started.meta } : {}) };
      deps.store.put(state);
      return reply.redirect(started.url, 302);
    } catch (err) {
      log(`add bank start failed, ${describeFailure(provider.id, err)}`);
      const msg = err instanceof LinkError ? err.message : "The bank link didn't open. Try again in a minute.";
      return didntOpen(reply, msg, `/link/${add.token}`);
    }
  }

  /** Back from the bank on an "add a bank" link: the token is CLAIMED (removed) before the bank is asked, so it lands once. */
  async function addBack(state: UserState, token: string, query: Record<string, string>, reply: FastifyReply, ua?: unknown): Promise<FastifyReply> {
    const add = state.addBank!;
    const provider = add.provider ? providers[add.provider] : null;
    if (!provider || provider.id === 'demo') return expired(reply); // a link that was never started cannot be finished
    delete state.addBank;
    deps.store.put(state);
    try {
      const linked = await provider.finish({ token, callbackUrl: backUrl(token), query, meta: add.meta, tz: timeZoneFor(state.profile) });
      await landBank(deps, state, linked, { kind: 'add' });
      await bankProved(state, false);
      return linkedPage(reply, state, 'added', protect(state, ua, false));
    } catch (err) {
      const reason = err instanceof LinkError ? err.message : 'Something went wrong on our side.';
      log(`add bank finish failed, ${describeFailure(provider.id, err)}`);
      // Hardening D2 (SRV-10): no good answer from the bank, so the claim is undone and the same link works again (unless a newer one was made).
      if (!state.addBank && stillThere(deps, state)) { state.addBank = add; deps.store.put(state); }
      return notLinkedPage(reply, reason, 'Reply \u201cadd a bank\u201d in the chat for a new link.', backTo(state));
    }
  }

  app.get<{ Params: { token: string }; Querystring: Record<string, string> }>('/link/:token', { onRequest: limited }, async (req, reply) => {
    const renew = findByRelinkToken(deps, req.params.token) ?? findByDormantRelinkToken(deps.store.list(), cleanToken(req.params.token), deps.clock.now(), env);
    if (renew) return relinkStart(renew, reply, req.params.token, req.query);
    const adding = findByAddToken(deps, req.params.token);
    if (adding) return addStart(adding, reply, req.query);
    const state = findByLinkToken(deps, req.params.token);
    if (!state?.onboarding) { securityCounters().deadToken(req.ip); return expired(reply); } // S5.4: a count, never the token or address
    const ob = state.onboarding;
    if (ob.step !== 'link' && ob.step !== 'country') {
      return page(reply, 200, 'Already linked', `${iconTile(ICON.check)}${heading('You\u2019re already', 'linked.')}<p>Head back to ${appName(state)}, Stash is there.</p>`, backTo(state));
    }
    // The demo bank (?demo=1, or no country yet) exists only with SIMULATOR=1. Anywhere else the provider follows the user's country,
    // whatever the query says.
    if (!simulator && !ob.country) {
      return page(reply, 200, 'One more step', `${iconTile(ICON.bank, 'calm')}${heading('One more', 'step.')}<p>Tell Stash which country you bank in. Reply in the chat and you'll get a new link.</p>`, backTo(state));
    }
    const provider = simulator && (req.query.demo === '1' || !ob.country) ? providers.demo : providerForUser(providers, { phone: state.profile.phone, country: ob.country! }, env);
    if (provider.id === 'demo') {
      const list = demoChoices().map((p) => `<a class="choice" href="${esc(backUrl(ob.linkToken))}?persona=${esc(p.id)}">${esc(p.name)}<span>${esc(p.blurb)}</span></a>`).join('');
      return page(reply, 200, 'Pick a demo bank', `${heading('Pick a', 'demo bank.')}<p>Test accounts with made-up money.</p>${list}`);
    }
    if (!provider.configured) {
      return page(reply, 503, 'Not ready yet', `<h1>Not switched on yet</h1><p>Linking banks here isn't set up yet. Stash will text you when it is.</p>`);
    }
    const picked = await pickBank(provider, ob.linkToken, req.query, reply);
    if (picked.reply) return picked.reply;
    try {
      const started = await provider.start({
        token: ob.linkToken, callbackUrl: backUrl(ob.linkToken), userId: state.profile.userId, name: state.profile.name,
        ...(state.profile.email ? { email: state.profile.email } : {}), phone: state.profile.phone, country: ob.country ?? 'GB',
        ...(picked.bank ? { bank: picked.bank } : {}),
      });
      if (!stillThere(deps, state)) return expired(reply); // deleted (or replaced) while the bank was being asked: same guard as relinkStart
      ob.provider = provider.id;
      ob.linkMeta = started.meta;
      deps.store.put(state);
      return reply.redirect(started.url, 302);
    } catch (err) {
      log(`link start failed, ${describeFailure(provider.id, err)}`);
      const msg = err instanceof LinkError ? err.message : "The bank link didn't open. Try again in a minute.";
      return didntOpen(reply, msg, `/link/${ob.linkToken}`);
    }
  });

  /**
   * The way back from the bank. It writes only to the one user whose link this is: the token must be an exact match for the one
   * texted to them, not expired, and not used. It is CLAIMED (replaced by a new one) before the bank is asked, so a second
   * callback with it, even a simultaneous one, finds nothing. A wrong, missing or old token changes nothing.
   */
  async function back(rawToken: unknown, query: Record<string, string>, reply: FastifyReply, ua?: unknown): Promise<FastifyReply> {
    const token = cleanToken(rawToken);
    // A provider that echoes `state` must echo THIS link's token: a callback carrying another link's state is not this link's.
    // Fena (bank/fena.ts) comes back with ?via=fena: it may add query words of its own, and its finish() reads nothing from the query
    // (only the consent id saved with this link), so another `state` there says nothing about which link this is.
    if (query.via !== 'fena' && typeof query.state === 'string' && query.state !== '' && query.state !== token) return expired(reply);
    // Security S4.5 (DORMANT_GUARD=1 only; unset, undefined): a dormant person's bank step is a re-link of their working bank.
    const renew = findByRelinkToken(deps, token) ?? findByDormantRelinkToken(deps.store.list(), token, deps.clock.now(), env);
    if (renew) return relinkBack(renew, query, reply, token, ua);
    const adding = findByAddToken(deps, token);
    if (adding) return addBack(adding, token, query, reply, ua);
    const state = findByLinkToken(deps, token);
    if (!state?.onboarding) return expired(reply);
    const ob = state.onboarding;
    if (ob.step !== 'link' && ob.step !== 'country') {
      return page(reply, 200, 'Already linked', `${iconTile(ICON.check)}${heading('You\u2019re already', 'linked.')}<p>Head back to ${appName(state)}.</p>`, backTo(state));
    }
    // The demo bank (?persona=) exists only with SIMULATOR=1. Outside it the provider is the one this link was started with
    // (which followed their country): a link that was never started cannot be finished.
    const provider = simulator && query.persona ? providers.demo : ob.provider ? providers[ob.provider] : simulator ? providers.demo : null;
    if (!provider || (provider.id === 'demo' && !simulator)) return expired(reply);
    const meta = ob.linkMeta;
    ob.linkToken = newToken();
    ob.linkTokenAt = deps.clock.now().toISOString();
    ob.linkMeta = undefined;
    deps.store.put(state);
    try {
      const linked = await provider.finish({ token, callbackUrl: backUrl(token), query, meta, tz: timeZoneFor(state.profile) });
      await bankProved(state, false);
      const offer = protect(state, ua, true); // the first link at sign-up
      background(completeLink(deps, state, linked, provider.id === 'demo' ? { personaId: query.persona } : {}));
      return linkedPage(reply, state, 'first', offer);
    } catch (err) {
      const reason = err instanceof LinkError ? err.message : "Something went wrong on our side.";
      log(`link finish failed, ${describeFailure(provider.id, err)}`);
      await failLink(deps, state, reason);
      return notLinkedPage(reply, reason, `Stash has texted you a fresh link in ${appName(state)}.`, backTo(state));
    }
  }

  app.get<{ Params: { token: string }; Querystring: Record<string, string> }>('/link/:token/back', { onRequest: limited }, async (req, reply) => back(req.params.token, req.query, reply, req.headers['user-agent']));

  // TrueLayer only redirects to its registered URI; `state` carries the token.
  const tlRedirect = env.TRUELAYER_REDIRECT_URI?.trim();
  if (tlRedirect) {
    let path = '';
    try { path = new URL(tlRedirect).pathname; } catch { /* not a URL: skip */ }
    if (path && path !== '/' && !path.startsWith('/link/') && !path.startsWith('/api/') && !path.startsWith('/pay/')) {
      app.get<{ Querystring: Record<string, string> }>(path, { onRequest: limited }, async (req, reply) => back(req.query.state ?? '', req.query, reply, req.headers['user-agent']));
    }
  }

  // ---- payment ---------------------------------------------------------------
  const stripeFetch = o.stripeFetch ?? fetch;
  // The one payment provider (billing/provider.ts): checkout, the return check and the portal all go through it. undefined = no Stripe key.
  const payments = createBilling({ env, baseUrl: o.baseUrl, fetch: stripeFetch });

  app.get<{ Params: { token: string }; Querystring: Record<string, string> }>('/pay/:token', { onRequest: limited }, async (req, reply) => {
    // A pay link expires (PAY_TOKEN_TTL_MS). The one exception is the way back from Stripe: a customer who opened the page in time
    // may finish paying after it, and Stripe itself (not the token) vouches for that session below.
    const returning = typeof req.query.session_id === 'string' && req.query.session_id !== '';
    const live = findByPayToken(deps, req.params.token);
    const state = live ?? (returning ? findByPayToken(deps, req.params.token, { anyAge: true }) : undefined);
    if (!state) {
      securityCounters().deadToken(req.ip); // S5.4: a count, never the token or address
      return expired(reply);
    }
    // Access follows the subscription (billing/subscription.ts): someone whose paid period is over can start again here.
    const access = accessOf(state.profile, deps.clock.now(), env);
    // A founder inside their free months is never charged (task 8.3): no checkout until their last free day.
    if (access.state === 'founder') {
      const end = founderEndDay(env);
      return page(reply, 200, 'Nothing to pay', `${iconTile(ICON.check)}${pill('Founder access')}${heading('Nothing to', 'pay yet.')}<p>You're on founder access: Stash is free for you until ${
        end ? esc(longDay(end)) : 'three months after it launches'}. Head back to ${appName(state)}.</p>`, backTo(state));
    }
    if (access.access) return allSet(reply, state, false);
    // A refund whose subscription is not cancelled at Stripe yet: a new checkout could leave two live subscriptions (task 8.3).
    if (!restartAllowed(state.profile.subscription)) {
      return page(reply, 409, 'Get in touch', `${heading('Get in touch to', 'restart.')}<p>Email support@stashai.co.uk and we'll restart Stash for you.</p>`,
        '<a class="btn" href="mailto:support@stashai.co.uk">Email support</a>');
    }

    if (req.query.session_id && payments) {
      try {
        const s = await payments.checkoutSession(req.query.session_id);
        if (s.status === 'complete' && s.metadata?.stash_pay_token === req.params.token) {
          // The same checks as the webhook (paid, our price, this person), then the grant. The person is looked up again AFTER Stripe
          // answered, so someone who deleted their data meanwhile is not brought back (and markPaid checks again before it saves).
          const done = await applyCheckoutSession(deps, env, s, 0);
          if (done.outcome === 'applied' && done.state && done.state.profile.userId === state.profile.userId && stillThere(deps, done.state)) {
            return allSet(reply, done.state, true);
          }
          log(`stripe pay check: ${done.outcome}`);
        }
      } catch (err) { log(`stripe pay check failed: ${errorName(err)}${stripeWhy(err)}`); }
    }
    if (!live) return expired(reply);

    // The one price for this person's country. None (a country with no price at all): no price on the page, no checkout.
    const price = priceForUser(state.profile, env);
    if (!price) return page(reply, 503, 'Price coming soon', `<h1>The price is coming soon</h1><p>Stash's price for ${esc(COUNTRIES[countryFor(state.profile)].name)} isn't set yet, so there is nothing to pay. You can keep using Stash for now.</p>`);

    if (!payments) {
      const testPay = admin !== null;
      return page(reply, 503, 'Payments', `<h1>Keep Stash for ${esc(price.line)}</h1><p>Payments aren't switched on in this test build.</p>${
        testPay ? `<form method="post" action="/pay/${esc(req.params.token)}/test"><button class="btn">Pretend I paid (test only)</button></form>` : ''}`);
    }
    try {
      const session = await payments.createCheckout({
        token: req.params.token, userId: state.profile.userId, baseUrl: o.baseUrl, price,
      });
      if (!session.url) throw new StripeError('no url');
      return reply.redirect(session.url, 303);
    } catch (err) {
      log(`stripe subscription failed: ${errorName(err)}${stripeWhy(err)}`);
      return didntOpen(reply, "Payments aren't working right now. Try again in a minute.", `/pay/${req.params.token}`);
    }
  });

  // Not behind Stripe (a real key turns it off) and not on a live server: see the comment where `admin` is made.
  if (admin) {
    app.post<{ Params: { token: string } }>('/pay/:token/test', { onRequest: admin.guard }, async (req, reply) => {
      if (stripeConfig(env)) return page(reply, 404, 'Not found', '<h1>Not available</h1>');
      const state = findByPayToken(deps, req.params.token);
      if (!state) return page(reply, 404, 'Not found', "<h1>We couldn't find that</h1>");
      // Sets the same subscription fields the webhook would (customer, subscription, status, period end), so the rest of Stash cannot tell.
      await markPaid(deps, state, simulatedSubscription(deps.clock.now()));
      return page(reply, 200, 'All set', `${iconTile(ICON.check)}${pill('Test build')}${heading('Marked as', 'paid.')}<p>Head back to ${appName(state)}.</p>`, backTo(state));
    });
  }

  // ---- billing: the link in a billing text ------------------------------------------------------------------------------
  const billing = payments;
  app.get('/billing/back', { onRequest: limited }, async (_req, reply) =>
    page(reply, 200, 'Done', `${iconTile(ICON.check)}${heading('All', 'done.')}<p>Head back to your chat with Stash.</p><p class="note">You can close this page.</p>`));
  // Production readiness (R7-5, R5-8): the export page's pattern. A GET only shows one button and never spends the link, so a link preview
  // or a scanner cannot use it up; the tap (a POST from this page, with the token in the form) spends it FIRST, then opens Stripe.
  app.get<{ Params: { token: string } }>('/billing/:token', { onRequest: limited }, async (req, reply) => {
    const state = findByBillingToken(deps, req.params.token);
    if (!state) {
      securityCounters().deadToken(req.ip); // S5.4: a count, never the token or address
      return expired(reply);
    }
    const t = state.profile.billingToken!;
    return page(reply, 200, 'Billing', `${iconTile(ICON.card)}${heading('Your', 'subscription.')}<p>Update your card or cancel. This opens Stripe, who take the payments.</p>`,
      `<form method="post" action="/billing/${esc(t)}"><input type="hidden" name="t" value="${esc(t)}"><button class="btn" type="submit">Open billing</button></form>`);
  });
  const ownOrigin = (() => { try { return new URL(o.baseUrl).origin; } catch { return null; } })();
  app.post<{ Params: { token: string }; Body: unknown }>('/billing/:token', { onRequest: limited }, async (req, reply) => {
    // Hardening D1 (SRV-1): only a billing token opens the portal (never the pay token), and only once: it is removed before Stripe is
    // asked, so a forwarded or copied link is dead after the first tap and after BILLING_TOKEN_TTL_MS.
    const state = findByBillingToken(deps, req.params.token);
    if (!state) {
      securityCounters().deadToken(req.ip); // S5.4: a count, never the token or address
      return expired(reply);
    }
    // A tap from another site, or without this token in the form, never spends the link (the same rule as the export page).
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    const crossOrigin = typeof origin === 'string' && origin !== '' && origin !== 'null' && origin !== ownOrigin;
    const crossSite = typeof site === 'string' && site !== 'same-origin' && site !== 'none';
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    if (crossOrigin || crossSite || (origin === 'null' && site !== 'same-origin') || body.t !== state.profile.billingToken) {
      return page(reply, 403, 'Try again', "<h1>That didn't go through</h1><p>Open the link from your chat with Stash again.</p>");
    }
    delete state.profile.billingToken;
    delete state.profile.billingTokenAt;
    deps.store.put(state);
    const customerId = state.profile.subscription?.customerId;
    if (!customerId) return page(reply, 404, 'Nothing to manage', "<h1>There's nothing to manage yet</h1><p>You haven't subscribed to Stash.</p>");
    if (!billing) return page(reply, 503, 'Billing', "<h1>Billing isn't switched on in this test build</h1>");
    try {
      // A page that moves on to Stripe by itself, never a redirect: the link pages' CSP allows forms to this origin only, and browsers
      // apply that to a redirect after the form. The button is there if the page does not move on.
      const url = await billing.portalUrl(customerId);
      return pageWith(linkHeaders, reply, 200, 'Billing', `${iconTile(ICON.card)}${heading('Opening', 'billing.')}<p>Taking you to Stripe.</p>`,
        `<meta http-equiv="refresh" content="0;url=${esc(url)}">`, `<a class="btn" href="${esc(url)}">Open billing</a>`);
    } catch (err) {
      log(`stripe portal failed: ${errorName(err)}${stripeWhy(err)}`);
      return page(reply, 502, 'Try again', "<h1>That didn't open</h1><p>Text BILLING to Stash and I'll send you a new link.</p>");
    }
  });

  // ---- send money: where Plaid sends them back after approving at their bank (SEND_MONEY_ENABLED=1 only; unset, 404) -------
  // Same per-address limit as every other link page (security audit, S5.3). Its own look and headers since 24 Nov (server/sendBackPage.ts):
  // the link-page set plus the stashai.co.uk fonts. The page is one fixed text, built once.
  if (featureOn(env, 'SEND_MONEY_ENABLED')) {
    const sendBackHtml = sendBackPage();
    const sendBackHeaders = sendBackPageHeaders(o.baseUrl, SEND_BACK_STYLE);
    app.get('/send/back', { onRequest: limited }, async (_req, reply) =>
      reply.code(200).headers(sendBackHeaders).header('Content-Type', 'text/html; charset=utf-8').send(sendBackHtml));
  }

  // ---- split a bill: the request page (task 11.3) ---------------------------------------------------------------------------
  // Nothing at all unless SPLIT_ENABLED=1 (server/splitRoutes.ts).
  registerSplitRoutes(app, { deps, env, baseUrl: o.baseUrl, ...(o.now ? { now: o.now } : {}), log, ...(o.onSplitClaimed ? { onClaimed: o.onSplitClaimed } : {}) });

  // ---- pay requests and the pay profile (owner request, 19 Nov 2026) ----------------------------------------------------------
  // Nothing at all unless REQUESTS_ENABLED=1 and SPLIT_ENABLED=1 (server/requestRoutes.ts).
  registerRequestRoutes(app, { deps, env, baseUrl: o.baseUrl, ...(o.now ? { now: o.now } : {}), log });

  // ---- security run S4.1: the Face ID page (/verify/<token>) ----------------------------------------------------------------
  // Nothing at all unless PASSKEY_ENABLED=1 (server/verifyRoutes.ts).
  registerVerifyRoutes(app, { deps, env, baseUrl: o.baseUrl, ...(o.now ? { now: o.now } : {}), log });

  // ---- hardening R6: the one-time export page (/export/<token>) -------------------------------------------------------------
  // Nothing at all unless DATA_VIEW_ENABLED=1 and PASSKEY_ENABLED is unset (with it, the Face ID page above hands the export over).
  registerExportRoutes(app, { deps, env, baseUrl: o.baseUrl, ...(o.now ? { now: o.now } : {}), log });

  // ---- the owner's activity page (/ops/activity, 4 Dec 2026) ------------------------------------------------------------------
  // Nothing at all unless ACTIVITY_SECRET is set, at least 16 characters (server/activityRoutes.ts).
  registerActivityRoutes(app, { deps, env, ...(o.now ? { now: o.now } : {}), log });
}
