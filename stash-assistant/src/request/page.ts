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
import type { CurrencyCode, PayRequest, UserState } from '../types';
import { encodeQr, qrSvg } from './qr';
import { payLinkFor } from '../split/rails';
import {
  DONE_TICK, ICON, SAFETY_LINE, badge, capital, esc, field, firstName, howToPay, pageAmount, publicPayback, sortCodeShown,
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
<link rel="stylesheet" href="/assets/split.css"></head>
<body><main class="split"><header class="brand"><span class="brand-mark" aria-hidden="true"></span>Stash</header>${body}<p class="safety">${ICON.shield}<span>${esc(SAFETY_LINE)}</span></p></main>
<script type="module" src="/assets/split.js"></script></body></html>`;
}

// ---- a request ---------------------------------------------------------------------------------------------------------------------

/** howToPay (split/page.ts) reads a split view and one person: the request is a split of one with the amount and reference. */
function asSplit(v: RequestView): { view: SplitPageView; person: SplitPagePerson } {
  return {
    view: { token: v.token, asker: v.asker, label: v.label, currency: v.currency, people: [], payee: v.payee, links: v.links },
    person: { name: v.fromName || 'You', ref: v.ref, owedMinor: v.amountMinor, leftMinor: v.amountMinor, status: v.status },
  };
}

function requestPreview(v: RequestView): Preview {
  const amount = pageAmount(v.amountMinor, v.currency);
  return {
    title: `${capital(v.asker)} is requesting ${amount}`,
    description: v.label ? `For ${v.label}. Tap to see how to pay.` : 'Tap to see how to pay.',
  };
}

const requestTitle = (v: RequestView) => `${capital(v.asker)} requested ${pageAmount(v.amountMinor, v.currency)}`;

/** The green card at the top: who asked, the amount, what for. */
function requestHero(v: RequestView): string {
  const who = v.fromName ? `${esc(v.fromName)}, ${esc(capital(v.asker))} asked you for` : `${esc(capital(v.asker))} requested`;
  return `<section class="hero" aria-label="${esc(requestTitle(v))}"><p class="hero-who">${badge(v.asker, 'av-hero')}<span>${who}</span></p>` +
    `<h1 class="hero-amount">${esc(pageAmount(v.amountMinor, v.currency))}</h1>` +
    `${v.label ? `<p class="hero-for">for ${esc(v.label)}</p>` : ''}</section>`;
}

/** /r/<token>: the amount, how to pay, "I've paid". After the tap: thanks, and the details folded away. */
export function renderRequest(v: RequestView, imageBase: string): string {
  const { view, person } = asSplit(v);
  const qrLink = `<a class="quiet-link" href="${esc(`${requestHref(v.token)}/qr`)}">${ICON.qrSmall}Show as a QR code</a>`;
  if (v.status === 'claimed') {
    return requestShell(requestTitle(v), `<div class="done">${DONE_TICK}<h1>Thanks${v.fromName ? `, ${esc(v.fromName)}` : ''}</h1>` +
      `<p class="status" role="status">${esc(capital(v.asker))} will check the ${esc(pageAmount(v.amountMinor, v.currency))} has arrived.</p></div>` +
      `<details class="again"><summary>See the payment details again</summary>${howToPay(view, person)}</details>`, requestPreview(v), imageBase);
  }
  const form = `<form class="paid" method="post" action="${esc(`${requestHref(v.token)}/paid`)}">` +
    `<input type="hidden" name="t" value="${esc(v.token)}"><button class="btn" type="submit">I've paid</button></form>`;
  return requestShell(requestTitle(v), `${requestHero(v)}${howToPay(view, person)}${qrLink}${form}`, requestPreview(v), imageBase);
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
  return qrView({
    title: requestTitle(v), heading: `Scan to pay ${capital(v.asker)} ${amount}`,
    sub: v.label ? `For ${v.label}. They scan it and see how to pay.` : 'They scan it and see how to pay.',
    asker: v.asker, target, back: requestHref(v.token), backText: 'See the payment details', preview: requestPreview(v), imageBase,
  });
}
