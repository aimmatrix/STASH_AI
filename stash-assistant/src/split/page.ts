// The request page's HTML (task 11.3): pure functions, no I/O. server/splitRoutes.ts serves them at /s/<token>.
//
// PRIVACY: the renderer never sees a UserState. buildSplitView copies out exactly what the page may show (the asker's FIRST name, the
// label, the people's names and amounts, and the payee details once the person confirmed them) and nothing else: no phone, no email,
// no surname, no other split. Every one of those strings is escaped where it is written.
//
// Design (docs/design/PRINCIPLES.md): the list is read-only navigation rows (each ends in a chevron, a paid one has none); a person's
// view has one filled button at the bottom ("I've paid"); the copy buttons and the pay link are quiet outlined controls. Rem sizes and
// wrapping rows, so it works at large text and on a small phone. Works with no script: only the copy buttons need it, and they stay
// hidden until web/split.js finds a clipboard. Look (2026-11-15 redesign): a round initial per person, a big amount, a self-drawing
// tick once paid, the payment details folded away after "I've paid"; all motion lives in web/split.css and stops with reduced motion.
import type { CurrencyCode, Pence, PayeeDetails, SplitBill, UserState } from '../types';
import { CURRENCY_SYMBOL } from '../money';
import { displayName } from '../copy/format';
import { payLinkAllowed, payLinkFor } from './rails';
import { leftToPay, shownPeople } from './token';
import { currentPayback } from './payback';

/**
 * The stashai.co.uk fonts (Bricolage Grotesque headings, DM Sans text; owner 24 Nov 2026). Allowed in SPLIT_CSP (server/pageHeaders.ts).
 * Blocked or offline, web/split.css falls back to the system faces.
 */
export const FONT_LINKS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
  + '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700..800&amp;family=DM+Sans:opsz,wght@9..40,400..700&amp;display=swap">';


export const SAFETY_LINE = 'Only pay people you know. Stash does not handle the money.';
const NAME_MAX = 40;
const LABEL_MAX = 60;

export type PublicPayee =
  | { kind: 'gb_bank'; accountName: string; sortCode: string; accountNumber: string }
  | { kind: 'ng_bank'; accountName: string; bankName: string; nuban: string }
  | { kind: 'link'; url: string };

export interface SplitPagePerson {
  name: string;
  ref: string;
  owedMinor: Pence;
  leftMinor: Pence;
  status: 'open' | 'claimed' | 'paid';
}

export interface SplitPageView {
  token: string;
  /** The person who asked: first name only. */
  asker: string;
  label: string;
  currency: CurrencyCode;
  people: SplitPagePerson[];
  /** Only once the person said yes to them (PayeeDetails.confirmedAt). */
  payee: PublicPayee | null;
  /** Owner, 15 Nov 2026: extra pay links shown as buttons beside the bank details (allowed ones only). */
  links?: { url: string }[];
}

export const esc = (s: string): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);

/** 'sam carter' -> 'Sam'. Nothing usable -> 'your friend' (capitalised where it starts a sentence). */
export function firstName(raw: string | undefined): string {
  const first = displayName(String(raw ?? '')).split(' ')[0] ?? '';
  return first ? clip(first, NAME_MAX) : 'your friend';
}

/** To the penny, because people type it into a bank app: '£20', '£6.67', '₦5,000', '₦6,666.67'. */
export function pageAmount(minor: Pence, currency: CurrencyCode): string {
  const abs = Math.abs(Math.round(minor));
  const major = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${CURRENCY_SYMBOL[currency] ?? ''}${new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(major)}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}

/**
 * A pay link is shown only when it is on the allow-list and its kind is one the person's currency and the bill's currency may use
 * (run 8 task 17.2, split/rails.ts PAY_LINK_RAILS): a saved Paystack or Flutterwave link, or a Cash App link on a pound account, is
 * kept in the record but the page shows no link (it says to ask how to pay).
 */
function publicPayee(p: PayeeDetails | undefined, currencies: readonly (CurrencyCode | undefined)[]): PublicPayee | null {
  if (!p?.confirmedAt) return null;
  if (p.kind === 'gb_bank') return { kind: 'gb_bank', accountName: p.accountName, sortCode: p.sortCode, accountNumber: p.accountNumber };
  if (p.kind === 'ng_bank') return { kind: 'ng_bank', accountName: p.accountName, bankName: p.bankName, nuban: p.nuban };
  return currencies.every((c) => !c || payLinkAllowed(p.url, c)) ? { kind: 'link', url: p.url } : null;
}

/**
 * The only data the page gets. Security run S4.3: the payback details come through split/payback.ts currentPayback (the old ones while a
 * change waits for its check or hold; with PASSKEY_ENABLED unset exactly state.payee and state.payLinks, as before).
 */
export function publicPayback(state: UserState, now: Date, currency: CurrencyCode): { payee: PublicPayee | null; links: { url: string }[] } {
  const shown = currentPayback(state, now);
  return {
    payee: publicPayee(shown.payee, [state.profile.currency, currency]),
    links: (shown.payLinks ?? [])
      .map((l) => publicPayee(l, [state.profile.currency, currency]))
      .filter((l): l is Extract<PublicPayee, { kind: 'link' }> => l?.kind === 'link')
      .map((l) => ({ url: l.url })),
  };
}

export function buildSplitView(state: UserState, split: SplitBill, now: Date = new Date()): SplitPageView {
  const shown = currentPayback(state, now);
  const label = String(split.label ?? '').replace(/\s+/g, ' ').trim();
  return {
    token: split.token,
    asker: firstName(state.profile.name),
    label: label ? clip(label, LABEL_MAX) : '',
    currency: split.currency,
    people: shownPeople(split).map((p) => ({
      name: clip(String(p.name ?? '').replace(/\s+/g, ' ').trim() || 'Someone', NAME_MAX),
      ref: p.ref,
      owedMinor: p.owedMinor,
      leftMinor: leftToPay(p),
      status: p.status === 'paid' ? 'paid' : p.status === 'claimed' ? 'claimed' : 'open',
    })),
    payee: publicPayee(shown.payee, [state.profile.currency, split.currency]),
    links: (shown.payLinks ?? [])
      .map((l) => publicPayee(l, [state.profile.currency, split.currency]))
      .filter((l): l is Extract<PublicPayee, { kind: 'link' }> => l?.kind === 'link')
      .map((l) => ({ url: l.url })),
  };
}

export const capital = (s: string) => (s ? s[0].toLocaleUpperCase('en-GB') + s.slice(1) : s);
const title = (v: SplitPageView) => (v.label ? capital(v.label) : 'A shared bill');
const listHref = (token: string) => `/s/${encodeURIComponent(token)}`;
const personHref = (token: string, ref: string) => `${listHref(token)}/${encodeURIComponent(ref)}`;

/** Small stroke icons, drawn inline (the CSP allows no inline style, but SVG attributes are markup). Decorative: hidden from readers. */
export const svg = (d: string, cls = 'icon') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
export const ICON = {
  chevron: svg('<path d="M9 18l6-6-6-6"/>', 'icon chevron'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  check: svg('<path d="M20 6L9 17l-5-5"/>', 'icon tick-small'),
  shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  linkOff: svg('<path d="M9 17H7a5 5 0 0 1 0-10h2"/><path d="M15 7h2a5 5 0 0 1 4 8"/><path d="M8 12h3"/><path d="M3 3l18 18"/>', 'icon notice-icon'),
  clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 'icon notice-icon'),
  retry: svg('<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>', 'icon notice-icon'),
  // Pay requests and the pay profile (request/page.ts, 19 Nov 2026).
  qrSmall: svg('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4"/>'),
  camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>', 'icon cam'),
  share: svg('<path d="M12 15V3"/><path d="M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
};

/** The first letter of a name, for its round badge. Escaped where written. */
const initial = (name: string) => (Array.from(name.trim())[0] ?? '?').toLocaleUpperCase('en-GB');
/** One of four soft colours, the same one for the same name every time. */
const tint = (name: string) => {
  let h = 0;
  for (const ch of name) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return `av-${(h % 4) + 1}`;
};
export const badge = (name: string, cls = tint(name)) => `<span class="av ${cls}" aria-hidden="true">${esc(initial(name))}</span>`;

/** The big tick at the top of a "you've paid" view: a circle that pops in and a tick that draws itself. */
export const DONE_TICK = `<div class="done-mark" aria-hidden="true"><span class="done-halo"></span><span class="done-circle">${
  svg('<path class="draw" d="M20 6L9 17l-5-5"/>', 'icon done-icon')}</span></div>`;

/** The whole document. Same head on every page, the generic one included. */
export function shell(pageTitle: string, body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<title>${esc(pageTitle)}</title>${FONT_LINKS}<link rel="stylesheet" href="/assets/split.css"></head>
<body><main class="split"><header class="brand"><span class="brand-mark" aria-hidden="true"></span>Stash</header>${body}<p class="safety">${ICON.shield}<span>${esc(SAFETY_LINE)}</span></p></main>
<script type="module" src="/assets/split.js"></script></body></html>`;
}

/** /s/<token>: what it is for, who asked, each person and what they owe. */
export function renderSplitList(v: SplitPageView): string {
  const rows = v.people.map((p) => {
    const name = `<span class="row-name">${esc(p.name)}</span>`;
    if (p.status === 'paid') {
      return `<li><div class="row row-done">${badge(p.name, 'av-muted')}${name}<span class="row-state">${ICON.check}Paid</span></div></li>`;
    }
    const right = p.status === 'claimed' ? '<span class="row-state">Marked as paid</span>' : `<span class="row-amount">${esc(pageAmount(p.leftMinor, v.currency))}</span>`;
    return `<li><a class="row" href="${esc(personHref(v.token, p.ref))}">${badge(p.name)}${name}${right}${ICON.chevron}</a></li>`;
  }).join('');
  return shell(title(v), `<p class="eyebrow">${badge(v.asker, 'av-brand')}<span>${esc(capital(v.asker))} asked you to split</span></p>
<h1>${esc(title(v))}</h1>
<p class="lead">Tap your name to see how to pay.</p>
<ul class="people">${rows}</ul>`);
}

export const field = (label: string, shown: string, copy: string | null) =>
  `<div class="field"><div class="field-text"><span class="field-label">${esc(label)}</span><span class="field-value">${esc(shown)}</span></div>${
    copy === null ? '' : `<button type="button" class="copy" data-copy="${esc(copy)}" aria-label="${esc(`Copy ${label.toLowerCase()}`)}" hidden>Copy</button>`}</div>`;

export const sortCodeShown = (s: string) => {
  const d = s.replace(/\D/g, '');
  return d.length === 6 ? `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}` : s;
};

/** One outlined button per pay app ("Pay £9 with Monzo ↗"); the amount and reference go in the link where the app allows. */
function linkButtons(urls: string[], v: SplitPageView, p: SplitPagePerson): { html: string; hint: boolean } {
  const amount = pageAmount(p.leftMinor, v.currency);
  let hint = false;
  const html = urls.map((u) => {
    const link = payLinkFor(u, p.leftMinor, v.currency, p.ref);
    if (!link) return '';
    if (!link.amountFilled) hint = true;
    return `<a class="btn-outline" href="${esc(link.url)}" rel="noopener noreferrer" target="_blank">${
      esc(link.amountFilled ? `Pay ${amount} with ${link.railName}` : `Open ${link.railName}`)}<span aria-hidden="true"> ↗</span></a>`;
  }).join('');
  return { html, hint };
}

export function howToPay(v: SplitPageView, p: SplitPagePerson): string {
  const extra = (v.links ?? []).map((l) => l.url);
  if (extra.length > 0 && v.payee?.kind !== 'link') {
    const bank = v.payee ? bankBlock(v, p) : '';
    const { html, hint } = linkButtons(extra, v, p);
    if (!html) return bank || fallbackBlock(v);
    if (!bank) return `<h2 class="pay-title">Pay ${esc(v.asker)}</h2><div class="apps">${html}</div>${hint ? `<p class="hint">Enter ${esc(pageAmount(p.leftMinor, v.currency))}. Add the reference as the note if you can.</p>` : ''}<div class="fields">${field('Reference', p.ref, p.ref)}</div>`;
    return `<h2 class="pay-title">Pay ${esc(v.asker)} with an app</h2><div class="apps">${html}</div>${
      hint ? `<p class="hint">Enter ${esc(pageAmount(p.leftMinor, v.currency))}. Add the reference as the note if you can.</p>` : ''}<p class="or"><span>or</span></p>${bank}`;
  }
  if (v.payee?.kind === 'link' && extra.length > 0) {
    const { html, hint } = linkButtons([v.payee.url, ...extra], v, p);
    if (html) {
      return `<h2 class="pay-title">Pay ${esc(v.asker)}</h2><div class="apps">${html}</div>${
        hint ? `<p class="hint">Enter ${esc(pageAmount(p.leftMinor, v.currency))}. Add the reference as the note if you can.</p>` : ''}<div class="fields">${field('Reference', p.ref, p.ref)}</div>`;
    }
  }
  return v.payee && v.payee.kind !== 'link' ? bankBlock(v, p) : singleBlock(v, p);
}

function fallbackBlock(v: SplitPageView): string {
  return `<h2 class="pay-title">How to pay</h2><p class="hint">Ask ${esc(v.asker)} how they'd like to be paid.</p>`;
}

/** The bank transfer section: each detail with its own Copy button (bank details only; see singleBlock). */
const bankBlock = (v: SplitPageView, p: SplitPagePerson): string => singleBlock(v, p);

function singleBlock(v: SplitPageView, p: SplitPagePerson): string {
  const amount = pageAmount(p.leftMinor, v.currency);
  const asker = esc(v.asker);
  const ref = field('Reference', p.ref, p.ref);
  const payee = v.payee;
  if (payee?.kind === 'gb_bank') {
    return `<h2 class="pay-title">Pay ${asker} by bank transfer</h2><div class="fields">${
      field('Name', payee.accountName, payee.accountName)}${
      field('Sort code', sortCodeShown(payee.sortCode), payee.sortCode.replace(/\D/g, ''))}${
      field('Account number', payee.accountNumber, payee.accountNumber.replace(/\D/g, ''))}${
      ref}</div><p class="hint">Use the reference so ${asker} knows it's from you.</p>`;
  }
  if (payee?.kind === 'ng_bank') {
    return `<h2 class="pay-title">Pay ${asker} by bank transfer</h2><div class="fields">${
      field('Bank', payee.bankName, null)}${
      field('Name', payee.accountName, payee.accountName)}${
      field('Account number', payee.nuban, payee.nuban.replace(/\D/g, ''))}${
      ref}</div><p class="hint">Use the reference so ${asker} knows it's from you.</p>`;
  }
  if (payee?.kind === 'link') {
    const link = payLinkFor(payee.url, p.leftMinor, v.currency, p.ref);
    if (link) {
      const button = `<a class="btn-outline" href="${esc(link.url)}" rel="noopener noreferrer" target="_blank">${
        esc(link.amountFilled ? `Pay ${amount} with ${link.railName}` : `Open ${link.railName}`)}<span aria-hidden="true"> ↗</span></a>`;
      const hint = link.amountFilled ? '' : `<p class="hint">Enter ${esc(amount)}. Add the reference as the note if you can.</p>`;
      return `<h2 class="pay-title">Pay ${asker} with ${esc(link.railName)}</h2>${button}${hint}<div class="fields">${ref}</div>`;
    }
  }
  return `<h2 class="pay-title">How to pay</h2><p class="hint">Ask ${asker} how they'd like to be paid. If you pay by bank, use this reference.</p><div class="fields">${ref}</div>`;
}

/** /s/<token>/<ref>: how this one person pays, and the one "I've paid" button. */
export function renderSplitPerson(v: SplitPageView, p: SplitPagePerson, payWith?: { text: string; imessage?: string; whatsapp?: string }): string {
  const back = `<a class="back" href="${esc(listHref(v.token))}">${ICON.back}Everyone</a>`;
  const forWhat = `<p class="lead">For ${esc(v.label || 'a shared bill')}, to ${esc(v.asker)}.</p>`;
  if (p.status === 'paid') {
    return shell(title(v), `${back}<div class="done">${DONE_TICK}<h1>${esc(p.name)}, you're all paid</h1>${forWhat}<p class="status" role="status">${esc(capital(v.asker))} has it. Thanks.</p></div>`);
  }
  if (p.status === 'claimed') {
    return shell(title(v), `${back}<div class="done">${DONE_TICK}<h1>Thanks, ${esc(p.name)}</h1><p class="status" role="status">${esc(capital(v.asker))} will check it has arrived.</p>${forWhat}</div>` +
      `<details class="again"><summary>See the payment details again</summary>${howToPay(v, p)}</details>` +
      `<a class="quiet-link" href="${esc(listHref(v.token))}">Back to everyone</a>`);
  }
  const partPaid = p.leftMinor < p.owedMinor
    ? `<p class="hint">You've already paid ${esc(pageAmount(p.owedMinor - p.leftMinor, v.currency))} of ${esc(pageAmount(p.owedMinor, v.currency))}.</p>` : '';
  const head = `${back}<h1 class="owe"><span class="owe-label">${esc(p.name)}, you owe</span> <span class="owe-amount">${esc(pageAmount(p.leftMinor, v.currency))}</span></h1>${forWhat}${partPaid}`;
  const form = `<form class="paid" method="post" action="${esc(`${personHref(v.token, p.ref)}/paid`)}">` +
    `<input type="hidden" name="t" value="${esc(v.token)}"><button class="btn" type="submit">I've paid</button></form>`;
  return shell(title(v), `${head}${howToPay(v, p)}${form}${payWithBlock(payWith, { asker: v.asker, amount: pageAmount(p.leftMinor, v.currency) })}`);
}

/** "Pay with Stash" (request/payWith.ts): the card at the bottom of a pay page. Outlined buttons only: "I've paid" stays the one filled one. */
export function payWithBlock(card: { text: string; imessage?: string; whatsapp?: string } | undefined, o: { asker: string; amount: string }): string {
  if (!card || (!card.imessage && !card.whatsapp)) return '';
  const button = (href: string, app: string) =>
    `<a class="btn-outline" href="${esc(href)}" rel="noopener noreferrer">${esc(`Send in ${app}`)}<span aria-hidden="true"> ↗</span></a>`;
  const first = card.text.split('\n')[0] ?? card.text;
  return `<section class="paywith" aria-labelledby="paywith-title"><h2 class="pay-title" id="paywith-title">Pay with Stash</h2>` +
    `<p class="hint">Send this message to Stash. It sets up the ${esc(o.amount)} to ${esc(o.asker)} for you: reply YES, then approve it in your bank.</p>` +
    `<div class="apps">${card.imessage ? button(card.imessage, 'iMessage') : ''}${card.whatsapp ? button(card.whatsapp, 'WhatsApp') : ''}</div>` +
    `<div class="fields">${field('The message', first, card.text)}</div></section>`;
}

/** The ONE page for a wrong, expired, cancelled or finished link: it says nothing about anyone. */
export function renderSplitBusy(): string {
  return shell('Stash', `<div class="notice">${ICON.clock}</div><h1>Too many tries</h1><p class="lead">Wait a minute, then open the link again.</p>`);
}

export function renderSplitRefused(): string {
  return shell('Stash', `<div class="notice">${ICON.retry}</div><h1>That didn't go through</h1><p class="lead">Open the link again and tap I've paid there.</p>`);
}
