// The request page's HTML (task 11.3): pure functions, no I/O. server/splitRoutes.ts serves them at /s/<token>.
//
// PRIVACY: the renderer never sees a UserState. buildSplitView copies out exactly what the page may show (the asker's FIRST name, the
// label, the people's names and amounts, and the payee details once the person confirmed them) and nothing else: no phone, no email,
// no surname, no other split. Every one of those strings is escaped where it is written.
//
// Design (docs/design/PRINCIPLES.md): the list is read-only navigation rows (each ends in a chevron, a paid one has none); a person's
// view has one filled button at the bottom ("I've paid"); the copy buttons and the pay link are quiet outlined controls. Rem sizes and
// wrapping rows, so it works at large text and on a small phone. Works with no script: only the copy buttons need it, and they stay
// hidden until web/split.js finds a clipboard.
import type { CurrencyCode, Pence, PayeeDetails, SplitBill, UserState } from '../types';
import { CURRENCY_SYMBOL } from '../money';
import { displayName } from '../copy/format';
import { payLinkAllowed, payLinkFor } from './rails';
import { leftToPay, shownPeople } from './token';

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

/** The only data the page gets. */
export function buildSplitView(state: UserState, split: SplitBill): SplitPageView {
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
    payee: publicPayee(state.payee, [state.profile.currency, split.currency]),
    links: (state.payLinks ?? [])
      .map((l) => publicPayee(l, [state.profile.currency, split.currency]))
      .filter((l): l is Extract<PublicPayee, { kind: 'link' }> => l?.kind === 'link')
      .map((l) => ({ url: l.url })),
  };
}

const capital = (s: string) => (s ? s[0].toLocaleUpperCase('en-GB') + s.slice(1) : s);
const title = (v: SplitPageView) => (v.label ? capital(v.label) : 'A shared bill');
const listHref = (token: string) => `/s/${encodeURIComponent(token)}`;
const personHref = (token: string, ref: string) => `${listHref(token)}/${encodeURIComponent(ref)}`;

/** The whole document. Same head on every page, the generic one included. */
export function shell(pageTitle: string, body: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="same-origin">
<title>${esc(pageTitle)}</title><link rel="stylesheet" href="/assets/split.css"></head>
<body><main class="split">${body}<p class="safety">${esc(SAFETY_LINE)}</p></main>
<script type="module" src="/assets/split.js"></script></body></html>`;
}

/** /s/<token>: what it is for, who asked, each person and what they owe. */
export function renderSplitList(v: SplitPageView): string {
  const rows = v.people.map((p) => {
    const name = `<span class="row-name">${esc(p.name)}</span>`;
    if (p.status === 'paid') {
      return `<li><div class="row row-done">${name}<span class="row-state">Paid</span></div></li>`;
    }
    const right = p.status === 'claimed' ? '<span class="row-state">Marked as paid</span>' : `<span class="row-amount">${esc(pageAmount(p.leftMinor, v.currency))}</span>`;
    return `<li><a class="row" href="${esc(personHref(v.token, p.ref))}">${name}${right}<span class="chevron" aria-hidden="true">›</span></a></li>`;
  }).join('');
  return shell(title(v), `<h1>${esc(title(v))}</h1>
<p class="lead">From ${esc(v.asker)}. Tap your name to see how to pay.</p>
<ul class="people">${rows}</ul>`);
}

const field = (label: string, shown: string, copy: string | null) =>
  `<div class="field"><div class="field-text"><span class="field-label">${esc(label)}</span><span class="field-value">${esc(shown)}</span></div>${
    copy === null ? '' : `<button type="button" class="copy" data-copy="${esc(copy)}" aria-label="${esc(`Copy ${label.toLowerCase()}`)}" hidden>Copy</button>`}</div>`;

const sortCodeShown = (s: string) => {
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

function howToPay(v: SplitPageView, p: SplitPagePerson): string {
  const extra = (v.links ?? []).map((l) => l.url);
  if (extra.length > 0 && v.payee?.kind !== 'link') {
    const bank = v.payee ? bankBlock(v, p) : '';
    const { html, hint } = linkButtons(extra, v, p);
    if (!html) return bank || fallbackBlock(v);
    if (!bank) return `<h2>Pay ${esc(v.asker)}</h2><div class="apps">${html}</div>${hint ? `<p class="hint">Enter ${esc(pageAmount(p.leftMinor, v.currency))}. Add the reference as the note if you can.</p>` : ''}<div class="fields">${field('Reference', p.ref, p.ref)}</div>`;
    return `<h2>Pay ${esc(v.asker)} with an app</h2><div class="apps">${html}</div>${
      hint ? `<p class="hint">Enter ${esc(pageAmount(p.leftMinor, v.currency))}. Add the reference as the note if you can.</p>` : ''}<p class="or"><span>or</span></p>${bank}`;
  }
  if (v.payee?.kind === 'link' && extra.length > 0) {
    const { html, hint } = linkButtons([v.payee.url, ...extra], v, p);
    if (html) {
      return `<h2>Pay ${esc(v.asker)}</h2><div class="apps">${html}</div>${
        hint ? `<p class="hint">Enter ${esc(pageAmount(p.leftMinor, v.currency))}. Add the reference as the note if you can.</p>` : ''}<div class="fields">${field('Reference', p.ref, p.ref)}</div>`;
    }
  }
  return v.payee && v.payee.kind !== 'link' ? bankBlock(v, p) : singleBlock(v, p);
}

function fallbackBlock(v: SplitPageView): string {
  return `<h2>How to pay</h2><p class="hint">Ask ${esc(v.asker)} how they'd like to be paid.</p>`;
}

/** The bank transfer section: each detail with its own Copy button (bank details only; see singleBlock). */
const bankBlock = (v: SplitPageView, p: SplitPagePerson): string => singleBlock(v, p);

function singleBlock(v: SplitPageView, p: SplitPagePerson): string {
  const amount = pageAmount(p.leftMinor, v.currency);
  const asker = esc(v.asker);
  const ref = field('Reference', p.ref, p.ref);
  const payee = v.payee;
  if (payee?.kind === 'gb_bank') {
    return `<h2>Pay ${asker} by bank transfer</h2><div class="fields">${
      field('Name', payee.accountName, payee.accountName)}${
      field('Sort code', sortCodeShown(payee.sortCode), payee.sortCode.replace(/\D/g, ''))}${
      field('Account number', payee.accountNumber, payee.accountNumber.replace(/\D/g, ''))}${
      field('Amount', amount, null)}${ref}</div><p class="hint">Use the reference so ${asker} knows it's from you.</p>`;
  }
  if (payee?.kind === 'ng_bank') {
    return `<h2>Pay ${asker} by bank transfer</h2><div class="fields">${
      field('Bank', payee.bankName, null)}${
      field('Name', payee.accountName, payee.accountName)}${
      field('Account number', payee.nuban, payee.nuban.replace(/\D/g, ''))}${
      field('Amount', amount, null)}${ref}</div><p class="hint">Use the reference so ${asker} knows it's from you.</p>`;
  }
  if (payee?.kind === 'link') {
    const link = payLinkFor(payee.url, p.leftMinor, v.currency, p.ref);
    if (link) {
      const button = `<a class="btn-outline" href="${esc(link.url)}" rel="noopener noreferrer" target="_blank">${
        esc(link.amountFilled ? `Pay ${amount} with ${link.railName}` : `Open ${link.railName}`)}<span aria-hidden="true"> ↗</span></a>`;
      const hint = link.amountFilled ? '' : `<p class="hint">Enter ${esc(amount)}. Add the reference as the note if you can.</p>`;
      return `<h2>Pay ${asker} with ${esc(link.railName)}</h2>${button}${hint}<div class="fields">${ref}</div>`;
    }
  }
  return `<h2>How to pay</h2><p class="hint">Ask ${asker} how they'd like to be paid. If you pay by bank, use this reference.</p><div class="fields">${ref}</div>`;
}

/** /s/<token>/<ref>: how this one person pays, and the one "I've paid" button. */
export function renderSplitPerson(v: SplitPageView, p: SplitPagePerson): string {
  const back = `<a class="back" href="${esc(listHref(v.token))}"><span aria-hidden="true">‹ </span>Everyone</a>`;
  const forWhat = `<p class="lead">For ${esc(v.label || 'a shared bill')}, to ${esc(v.asker)}.</p>`;
  if (p.status === 'paid') {
    return shell(title(v), `${back}<h1>${esc(p.name)}, you're all paid</h1>${forWhat}<p class="status" role="status">${esc(capital(v.asker))} has it. Thanks.</p>`);
  }
  const partPaid = p.leftMinor < p.owedMinor
    ? `<p class="hint">You've already paid ${esc(pageAmount(p.owedMinor - p.leftMinor, v.currency))} of ${esc(pageAmount(p.owedMinor, v.currency))}.</p>` : '';
  const head = `${back}<h1>${esc(p.name)}, you owe ${esc(pageAmount(p.leftMinor, v.currency))}</h1>${forWhat}${partPaid}`;
  if (p.status === 'claimed') {
    return shell(title(v), `${head}<p class="status" role="status">Thanks. ${esc(capital(v.asker))} will check it has arrived.</p>${howToPay(v, p)}`);
  }
  const form = `<form class="paid" method="post" action="${esc(`${personHref(v.token, p.ref)}/paid`)}">` +
    `<input type="hidden" name="t" value="${esc(v.token)}"><button class="btn" type="submit">I've paid</button></form>`;
  return shell(title(v), `${head}${howToPay(v, p)}${form}`);
}

/** The ONE page for a wrong, expired, cancelled or finished link: it says nothing about anyone. */
export function renderSplitGone(): string {
  return shell('Stash', `<h1>This link isn't working</h1><p class="lead">It may have ended. Ask the person who sent it for a new one.</p>`);
}

export function renderSplitBusy(): string {
  return shell('Stash', `<h1>Too many tries</h1><p class="lead">Wait a minute, then open the link again.</p>`);
}

export function renderSplitRefused(): string {
  return shell('Stash', `<h1>That didn't go through</h1><p class="lead">Open the link again and tap I've paid there.</p>`);
}
