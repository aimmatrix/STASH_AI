// The pay request and pay profile pages' HTML (owner request, 19 Nov 2026): pure functions, no I/O. server/requestRoutes.ts serves them.
//
//   /r/<token>      "Sam requested £20 · for tickets": how to pay (pay-app buttons with the amount filled, bank details to copy, the
//                   reference) and the one filled "I've paid" button
//   /r/<token>/qr   the same request as a QR code, for showing on the person's own phone
//   /p/<token>      "Pay Sam": the bank details and pay-app buttons with no amount (what a payer sees after scanning)
//   /p/<token>/qr   the pay profile's QR code (it points at /p/<token>), with one "Share link" button
//
// PRIVACY (as split/page.ts): the renderer never sees a UserState. buildRequestView / buildProfileView copy out the person's FIRST name,
// the amount, what it is for, the reference and the CONFIRMED payback details (split/payback.ts, through publicPayback), nothing else.
// Every string is escaped where it is written. The look shares web/split.css and web/split.js with the split pages (one design system).
//
// Design (docs/design/PRINCIPLES.md): one filled button per view ("I've paid" on a request, "Share link" on a QR view, none on the
// profile, where the copy buttons are the actions); the amount is the headline; works with no script (only Copy and Share need it).
//
// A group link (owner request, 23 Nov 2026; GROUP_REQUEST_ENABLED=1): the same page with "£5 each" as the headline, one form (the
// payer's first name and the one filled "I've paid" button) and, under it, the first names of those who said they've paid, in order.
// Those names are what payers typed on this page (request/token.ts cleanPayerName); each is escaped where it is written.
import type { CurrencyCode, PayRequest, UserState } from '../types';
import { GROUP_PAYERS_MAX, PAYER_NAME_MAX, groupCap, samePayer } from './token';
import { encodeQr, qrSvg } from './qr';
import { payLinkFor } from '../split/rails';
import { displayName } from '../copy/format';
import {
  DONE_TICK, FONT_LINKS, ICON, SAFETY_LINE, badge, capital, esc, field, firstName, howToPay, pageAmount, payWithBlock, publicPayback, sortCodeShown,
  type PublicPayee, type SplitPagePerson, type SplitPageView,
} from '../split/page';

const LABEL_MAX = 60;
const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const clean = (s: string | undefined) => String(s ?? '').replace(/\s+/g, ' ').trim();

export interface RequestView {
  token: string;
  asker: string;
  amountMinor: number;
  currency: CurrencyCode;
  label: string;
  fromName: string;
  ref: string;
  status: 'open' | 'claimed';
  payee: PublicPayee | null;
  links: { url: string }[];
  /** A group link only: who said they've paid (first names, in order), the head count when one was said, and whether the list is full. */
  group?: {
    payers: string[]; expected?: number; full: boolean;
    /** A list pasted in the chat (owner request, 24 Nov 2026): each name, and whether that person said they've paid. */
    roster?: { name: string; paid: boolean }[];
  };
}

/** What a group page says by its form after a tap that saved nothing, or after one that did (`done`, the name just added). */
export interface GroupPageNote {
  problem?: 'bad_name' | 'duplicate' | 'full';
  /** What they typed, shown again in the field (escaped). */
  typed?: string;
  done?: string;
  /** A roster link: the place (1-based) of the name tapped, to show that person what they owe and their "I've paid". */
  who?: number;
  /** "Pay with Stash" (request/payWith.ts payWithCard): the ready message and its chat links, at the bottom of a page a person pays from. */
  payWith?: { text: string; imessage?: string; whatsapp?: string };
}

export interface ProfileView {
  token: string;
  asker: string;
  currency: CurrencyCode;
  payee: PublicPayee | null;
  links: { url: string }[];
}

/** The only data a request page gets. */
export function buildRequestView(state: UserState, r: PayRequest, now: Date): RequestView {
  const pay = publicPayback(state, now, r.currency);
  const label = clean(r.label);
  return {
    token: r.token,
    asker: firstName(state.profile.name),
    amountMinor: r.amountMinor,
    currency: r.currency,
    label: label ? clip(label, LABEL_MAX) : '',
    fromName: r.fromName ? firstName(r.fromName) : '',
    ref: r.ref,
    status: r.status === 'claimed' ? 'claimed' : 'open',
    payee: pay.payee,
    links: pay.links,
    ...(r.group ? {
      group: {
        // (Live test, 23 Nov 2026: "priya" on the page, "Priya" in the chat. The same form in both: a lower-case name gets its capital.)
        payers: (r.payers ?? []).slice(0, GROUP_PAYERS_MAX).map((p) => displayName(clip(clean(p.name), PAYER_NAME_MAX))),
        ...(r.expected ? { expected: r.expected } : {}),
        full: (r.payers ?? []).length >= groupCap(r),
        ...(r.roster?.length ? {
          roster: r.roster.slice(0, GROUP_PAYERS_MAX).map((n) => ({
            name: displayName(clip(clean(n), PAYER_NAME_MAX)), paid: (r.payers ?? []).some((p) => samePayer(p.name, n)),
          })),
        } : {}),
      },
    } : {}),
  };
}

/** The only data a pay profile page gets. */
export function buildProfileView(state: UserState, token: string, now: Date): ProfileView {
  const currency = (state.profile.currency ?? 'GBP') as CurrencyCode;
  const pay = publicPayback(state, now, currency);
  return { token, asker: firstName(state.profile.name), currency, payee: pay.payee, links: pay.links };
}

/** Something a payer can use: bank details, or at least one pay-app link. A page with neither is never shown (the route sends the dead page). */
export function hasPayWay(v: { payee: PublicPayee | null; links: { url: string }[] }): boolean {
  return !!v.payee || v.links.length > 0;
}

const requestHref = (token: string) => `/r/${encodeURIComponent(token)}`;
const profileHref = (token: string) => `/p/${encodeURIComponent(token)}`;

/** The words a link preview (iMessage, WhatsApp) shows: the asker's first name and the amount, nothing else. */
interface Preview { title: string; description: string }

/** The whole document: the split pages' head plus the link-preview tags and the app icon. */
export function requestShell(pageTitle: string, body: string, preview: Preview, imageBase: string): string {
  const image = imageBase ? `${imageBase.replace(/\/+$/, '')}/assets/img/logo-512.png` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark"><meta name="theme-color" content="#f5efe4" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#14211c" media="(prefers-color-scheme: dark)">
<title>${esc(pageTitle)}</title>
<meta property="og:site_name" content="Stash"><meta property="og:type" content="website">
<meta property="og:title" content="${esc(preview.title)}"><meta property="og:description" content="${esc(preview.description)}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="512"><meta property="og:image:height" content="512">` : ''}
<meta name="twitter:card" content="summary">
<link rel="icon" href="/assets/img/logo-128.png"><link rel="apple-touch-icon" href="/assets/img/logo-512.png">
${FONT_LINKS}<link rel="stylesheet" href="/assets/split.css"></head>
<body><main class="split"><header class="brand"><span class="brand-mark" aria-hidden="true"></span>Stash</header>${body}<p class="safety">${ICON.shield}<span>${esc(SAFETY_LINE)}</span></p></main>
<script type="module" src="/assets/split.js"></script></body></html>`;
}

// ---- a request ---------------------------------------------------------------------------------------------------------------------

/**
 * After "I've paid" (owner 24 Nov 2026, design claude.ai/artifact/SLLTuRruFiA2uiKmyvL3cq): the person who just paid a friend is shown
 * how they could get paid back the same way. One quiet card to the home page; nothing about them goes with it (no-referrer, no token).
 */
const GET_STASH = '<a class="get-stash" href="https://stashai.co.uk" rel="noopener noreferrer">'
  + '<span class="get-stash-mark" aria-hidden="true"></span><span class="get-stash-text"><strong>Get paid back like this</strong>'
  + '<span>Stash sends links like this for you. Try it free.</span></span></a>';

/** howToPay (split/page.ts) reads a split view and one person: the request is a split of one with the amount and reference. */
function asSplit(v: RequestView): { view: SplitPageView; person: SplitPagePerson } {
  return {
    view: { token: v.token, asker: v.asker, label: v.label, currency: v.currency, people: [], payee: v.payee, links: v.links },
    person: { name: v.fromName || 'You', ref: v.ref, owedMinor: v.amountMinor, leftMinor: v.amountMinor, status: v.status },
  };
}

function requestPreview(v: RequestView): Preview {
  const amount = pageAmount(v.amountMinor, v.currency);
  if (v.group) {
    return {
      title: `${capital(v.asker)} is collecting ${amount} each`,
      description: v.label ? `For ${v.label}. Tap to pay and add your name.` : 'Tap to pay and add your name.',
    };
  }
  return {
    title: `${capital(v.asker)} is requesting ${amount}`,
    description: v.label ? `For ${v.label}. Tap to see how to pay.` : 'Tap to see how to pay.',
  };
}

const requestTitle = (v: RequestView) => (v.group
  ? `${capital(v.asker)} is collecting ${pageAmount(v.amountMinor, v.currency)} each`
  : `${capital(v.asker)} requested ${pageAmount(v.amountMinor, v.currency)}`);

/** The green card at the top: who asked, the amount, what for. */
function requestHero(v: RequestView): string {
  const who = v.fromName ? `${esc(v.fromName)}, ${esc(capital(v.asker))} asked you for` : `${esc(capital(v.asker))} requested`;
  return `<section class="hero" aria-label="${esc(requestTitle(v))}"><p class="hero-who">${badge(v.asker, 'av-hero')}<span>${who}</span></p>` +
    `<h1 class="hero-amount">${esc(pageAmount(v.amountMinor, v.currency))}</h1>` +
    `${v.label ? `<p class="hero-for">for ${esc(v.label)}</p>` : ''}</section>`;
}

/** /r/<token>: the amount, how to pay, "I've paid". After the tap: thanks, and the details folded away. */
export function renderRequest(v: RequestView, imageBase: string, note: GroupPageNote = {}): string {
  if (v.group) return renderGroup(v, v.group, imageBase, note);
  const { view, person } = asSplit(v);
  const qrLink = `<a class="quiet-link" href="${esc(`${requestHref(v.token)}/qr`)}">${ICON.qrSmall}Show as a QR code</a>`;
  if (v.status === 'claimed') {
    return requestShell(requestTitle(v), `<div class="done">${DONE_TICK}<h1>Thanks${v.fromName ? `, ${esc(v.fromName)}` : ''}</h1>` +
      `<p class="status" role="status">${esc(capital(v.asker))} will check the ${esc(pageAmount(v.amountMinor, v.currency))} has arrived.</p></div>` +
      `<details class="again"><summary>See the payment details again</summary>${howToPay(view, person)}</details>${GET_STASH}`, requestPreview(v), imageBase);
  }
  const form = `<form class="paid" method="post" action="${esc(`${requestHref(v.token)}/paid`)}">` +
    `<input type="hidden" name="t" value="${esc(v.token)}"><button class="btn" type="submit">I've paid</button></form>`;
  return requestShell(requestTitle(v), `${requestHero(v)}${howToPay(view, person)}${qrLink}${form}${payWithFor(v, note)}`, requestPreview(v), imageBase);
}

/** The "Pay with Stash" card for this page, when the route gave one. */
const payWithFor = (v: RequestView, note: GroupPageNote): string =>
  payWithBlock(note.payWith, { asker: capital(v.asker), amount: pageAmount(v.amountMinor, v.currency) });

// ---- a group link ------------------------------------------------------------------------------------------------------------------

/** The green card: to whom, "£5 each", what for. */
function groupHero(v: RequestView): string {
  return `<section class="hero" aria-label="${esc(requestTitle(v))}"><p class="hero-who">${badge(v.asker, 'av-hero')}<span>To ${esc(capital(v.asker))}</span></p>` +
    `<h1 class="hero-amount">${esc(pageAmount(v.amountMinor, v.currency))} each</h1>` +
    `${v.label ? `<p class="hero-for">for ${esc(v.label)}</p>` : ''}</section>`;
}

/** "9 of 14 paid" / "9 paid". */
const paidCount = (g: NonNullable<RequestView['group']>) => (g.expected ? `${g.payers.length} of ${g.expected} paid` : `${g.payers.length} paid`);

/** The line by the field after a tap that saved nothing. */
function problemLine(v: RequestView, note: GroupPageNote): string {
  switch (note.problem) {
    case 'bad_name': return 'Type your first name, letters only.';
    case 'duplicate': {
      // (The name as the list has it: "PRIYA" typed again is told about "Priya".)
      const typed = note.typed ?? '';
      const name = v.group?.payers.find((n) => n.toLocaleLowerCase('en-GB') === typed.toLocaleLowerCase('en-GB')) ?? capital(typed);
      return `${name} is already on the list. If you're a different ${name}, add your initial, like "${name} S".`;
    }
    default: return '';
  }
}

/** The one form: "Your first name" and "I've paid". Works with no script; the server checks every name again. */
function groupForm(v: RequestView, note: GroupPageNote): string {
  const problem = problemLine(v, note);
  const typed = note.problem && note.typed ? ` value="${esc(note.typed.slice(0, 48))}"` : '';
  const described = problem ? ' aria-invalid="true" aria-describedby="payer-name-note"' : '';
  return `<form class="paid group-paid" method="post" action="${esc(`${requestHref(v.token)}/paid`)}">` +
    `<input type="hidden" name="t" value="${esc(v.token)}">` +
    '<label class="name-label" for="payer-name">Your first name</label>' +
    `<input class="name-input" id="payer-name" name="name" type="text" maxlength="${PAYER_NAME_MAX}" autocomplete="given-name" autocapitalize="words" spellcheck="false" required${typed}${described}>` +
    (problem ? `<p class="name-note" id="payer-name-note" role="alert">${esc(problem)}</p>` : '') +
    '<button class="btn" type="submit">I\'ve paid</button></form>';
}

/** Who said they've paid, in order, with the count. */
function payerList(g: NonNullable<RequestView['group']>): string {
  if (g.payers.length === 0) {
    return '<section class="payers" aria-labelledby="payers-title"><h2 class="pay-title" id="payers-title">Who has paid</h2>' +
      '<p class="hint">Nobody has paid yet. Be the first.</p></section>';
  }
  return `<section class="payers" aria-labelledby="payers-title"><h2 class="pay-title" id="payers-title">${esc(paidCount(g))}</h2>` +
    `<ol class="payer-list">${g.payers.map((n) => `<li>${esc(n)}</li>`).join('')}</ol></section>`;
}

/**
 * A roster link's list (owner request, 24 Nov 2026: "everyone's name, and they just click on their name and pay"): the split page's
 * rows (split/page.ts renderSplitList), one per name: unpaid ones lead to that person's page, paid ones carry a tick and lead nowhere.
 * A name not on the list (a late joiner) uses the usual form, folded away under it.
 */
function renderRoster(v: RequestView, g: NonNullable<RequestView['group']>, roster: NonNullable<NonNullable<RequestView['group']>['roster']>, imageBase: string, note: GroupPageNote): string {
  const amount = pageAmount(v.amountMinor, v.currency);
  const rows = roster.map((p, i) => {
    const name = `<span class="row-name">${esc(p.name)}</span>`;
    if (p.paid) return `<li><div class="row row-done">${badge(p.name, 'av-muted')}${name}<span class="row-state">${ICON.check}Paid</span></div></li>`;
    return `<li><a class="row" href="${esc(`${requestHref(v.token)}?who=${i + 1}`)}">${badge(p.name)}${name}<span class="row-amount">${esc(amount)}</span>${ICON.chevron}</a></li>`;
  }).join('');
  const paid = roster.filter((p) => p.paid).length;
  const done = note.done ? `<p class="status" role="status">${esc(`Thanks, ${note.done}. ${capital(v.asker)} has been told.`)}</p>` : '';
  const extra = g.payers.filter((n) => !roster.some((p) => samePayer(p.name, n)));
  const others = extra.length ? `<p class="hint">Also paid: ${esc(extra.join(', '))}.</p>` : '';
  const full = g.full || note.problem === 'full';
  const late = full ? '' : `<details class="again"${note.problem ? ' open' : ''}><summary>Not on the list?</summary>${groupForm(v, note)}</details>`;
  return requestShell(requestTitle(v), `${done}${groupHero(v)}<p class="lead">Tap your name to see how to pay. ${esc(`${paid} of ${roster.length} paid.`)}</p>` +
    `<ul class="people">${rows}</ul>${others}${late}`, requestPreview(v), imageBase);
}

/** One person on a roster link: what they owe, how to pay, and their own "I've paid" (the form sends their name). */
function renderRosterPerson(v: RequestView, name: string, imageBase: string, note: GroupPageNote = {}): string {
  const { view, person } = asSplit(v);
  const back = `<a class="back" href="${esc(requestHref(v.token))}">${ICON.back}Everyone</a>`;
  const forWhat = `<p class="lead">${esc(v.label ? `For ${v.label}, to ${capital(v.asker)}.` : `To ${capital(v.asker)}.`)}</p>`;
  const head = `${back}<h1 class="owe"><span class="owe-label">${esc(name)}, you owe</span> <span class="owe-amount">${esc(pageAmount(v.amountMinor, v.currency))}</span></h1>${forWhat}`;
  const form = `<form class="paid" method="post" action="${esc(`${requestHref(v.token)}/paid`)}">` +
    `<input type="hidden" name="t" value="${esc(v.token)}"><input type="hidden" name="name" value="${esc(name)}">` +
    '<button class="btn" type="submit">I\'ve paid</button></form>';
  return requestShell(requestTitle(v), `${head}${howToPay(view, { ...person, name })}${form}${payWithFor(v, note)}`, requestPreview(v), imageBase);
}

/** /r/<token> for a group link: how to pay, the name form, who has paid. */
function renderGroup(v: RequestView, g: NonNullable<RequestView['group']>, imageBase: string, note: GroupPageNote): string {
  if (g.roster?.length) {
    const picked = note.who ? g.roster[note.who - 1] : undefined;
    if (picked && !picked.paid) return renderRosterPerson(v, picked.name, imageBase, note);
    return renderRoster(v, g, g.roster, imageBase, note);
  }
  const { view, person } = asSplit(v);
  const qrLink = `<a class="quiet-link" href="${esc(`${requestHref(v.token)}/qr`)}">${ICON.qrSmall}Show as a QR code</a>`;
  const done = note.done ? `<p class="status" role="status">${esc(`Thanks, ${note.done}. ${capital(v.asker)} has been told.`)}</p>` : '';
  const full = g.full || note.problem === 'full';
  const form = full ? `<p class="hint group-full" role="status">${esc(`This list is full. Ask ${capital(v.asker)} to check.`)}</p>` : groupForm(v, note);
  return requestShell(requestTitle(v), `${done}${groupHero(v)}${howToPay(view, person)}${qrLink}${form}${full ? '' : payWithFor(v, note)}${payerList(g)}`, requestPreview(v), imageBase);
}

// ---- the pay profile ---------------------------------------------------------------------------------------------------------------

function profilePreview(v: { asker: string }): Preview {
  return { title: `Pay ${capital(v.asker)}`, description: `${capital(v.asker)}'s bank details, ready to copy.` };
}

/**
 * The bank details to copy first, then pay-app buttons with no amount ("Pay with Monzo"). No reference: the profile is not one payment.
 * Details first on the profile (sprout redesign, 21 Nov 2026): with no amount to fill, the copyable details are the main thing; a request
 * page keeps apps first (split/page.ts howToPay), where the app link carries the amount.
 */
function profilePay(v: ProfileView): string {
  const asker = esc(v.asker);
  const urls = [...(v.payee?.kind === 'link' ? [v.payee.url] : []), ...v.links.map((l) => l.url)];
  const apps = urls.map((u) => {
    const link = payLinkFor(u, 0, v.currency, '');
    return link ? `<a class="btn-outline" href="${esc(link.url)}" rel="noopener noreferrer" target="_blank">${esc(`Pay with ${link.railName}`)}<span aria-hidden="true"> ↗</span></a>` : '';
  }).join('');
  let bank = '';
  const p = v.payee;
  if (p?.kind === 'gb_bank') {
    bank = `<div class="fields">${field('Name', p.accountName, p.accountName)}${
      field('Sort code', sortCodeShown(p.sortCode), p.sortCode.replace(/\D/g, ''))}${
      field('Account number', p.accountNumber, p.accountNumber.replace(/\D/g, ''))}</div>`;
  } else if (p?.kind === 'ng_bank') {
    bank = `<div class="fields">${field('Bank', p.bankName, null)}${field('Name', p.accountName, p.accountName)}${
      field('Account number', p.nuban, p.nuban.replace(/\D/g, ''))}</div>`;
  }
  if (apps && bank) return `${bank}<p class="or"><span>or pay with an app</span></p><div class="apps">${apps}</div>`;
  if (bank) return `${bank}<p class="hint">Copy each detail into your banking app.</p>`;
  if (apps) return `<div class="apps">${apps}</div>`;
  return `<p class="hint">Ask ${asker} how they'd like to be paid.</p>`;
}

/** /p/<token>: who, and how to pay them. */
export function renderProfile(v: ProfileView, imageBase: string): string {
  const head = `<section class="profile-hero">${badge(v.asker, 'av-xl')}<h1>Pay ${esc(capital(v.asker))}</h1>` +
    `<p class="lead">Any amount, straight to ${esc(capital(v.asker))}'s account.</p></section>`;
  const qrLink = `<a class="quiet-link" href="${esc(`${profileHref(v.token)}/qr`)}">${ICON.qrSmall}Show as a QR code</a>`;
  return requestShell(`Pay ${capital(v.asker)}`, `${head}${profilePay(v)}${qrLink}`, profilePreview(v), imageBase);
}

// ---- the QR views ------------------------------------------------------------------------------------------------------------------

/**
 * A QR view: the code (pointing at `target`, the payer's page), one filled "Share link" button (shown by web/split.js only where the
 * browser can share or copy), and a quiet link to the payer's page itself.
 */
function qrView(o: { title: string; heading: string; sub: string; asker: string; target: string; back: string; backText: string; preview: Preview; imageBase: string }): string {
  const code = qrSvg(encodeQr(o.target, { ecc: 'Q' }), esc(`QR code: ${o.heading}`));
  const body = `<section class="qr-page"><p class="eyebrow">${badge(o.asker, 'av-brand')}<span>${esc(capital(o.asker))} · Stash</span></p>` +
    `<h1>${esc(o.heading)}</h1><p class="lead">${esc(o.sub)}</p>` +
    `<figure class="qr-card"><div class="qr-code">${code}<span class="qr-logo" aria-hidden="true"></span></div><figcaption class="qr-caption">${ICON.camera}Point your phone camera here</figcaption></figure>` +
    `<button type="button" class="btn share" data-share-url="${esc(o.target)}" data-share-title="${esc(o.preview.title)}" hidden>${ICON.share}Share link</button>` +
    `<a class="quiet-link" href="${esc(o.back)}">${esc(o.backText)}</a></section>`;
  return requestShell(o.title, body, o.preview, o.imageBase);
}

/** /p/<token>/qr. `target` is the absolute /p/<token> link the code holds. */
export function renderProfileQr(v: ProfileView, target: string, imageBase: string): string {
  return qrView({
    title: `Pay ${capital(v.asker)}`, heading: `Scan to pay ${capital(v.asker)}`,
    sub: 'They scan it and get your bank details, ready to copy.',
    asker: v.asker, target, back: profileHref(v.token), backText: 'See your bank details', preview: profilePreview(v), imageBase,
  });
}

/** /r/<token>/qr. `target` is the absolute /r/<token> link the code holds. */
export function renderRequestQr(v: RequestView, target: string, imageBase: string): string {
  const amount = pageAmount(v.amountMinor, v.currency);
  const sub = v.group ? 'They scan it, pay, and add their name.' : 'They scan it and see how to pay.';
  return qrView({
    title: requestTitle(v), heading: `Scan to pay ${capital(v.asker)} ${amount}${v.group ? ' each' : ''}`,
    sub: v.label ? `For ${v.label}. ${sub}` : sub,
    asker: v.asker, target, back: requestHref(v.token), backText: 'See the payment details', preview: requestPreview(v), imageBase,
  });
}
