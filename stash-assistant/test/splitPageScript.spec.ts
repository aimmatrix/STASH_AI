// web/split.js (task 11.3) against the page the server really renders. The repo has no DOM library (and no new dependency is allowed),
// so the script takes its document as an argument and this test hands it a small stand-in built from the rendered HTML: every copy
// button and the "I've paid" form the server wrote. Acceptance: "the page works with no script errors in the DOM tests".
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error plain browser module, no types
import { boot, COPIED_MS } from '../web/split.js';
import { buildSplitView, renderSplitList, renderSplitPerson, type SplitPageView } from '../src/split/page';
import { newUserState } from '../src/store/store';
import type { PayeeDetails, SplitBill } from '../src/types';

const NOW = '2026-11-12T12:00:00.000Z';
const EVIL = '<script>alert(1)</script>"\'&';

function view(payee?: PayeeDetails): SplitPageView {
  const s = newUserState({ userId: 'u_1', name: 'Sam Carter', phone: '+447700900123', personaId: 'sam', tz: 'Europe/London', dailyReminders: false, paused: false, consentAt: '', joinedAt: '' }, []);
  if (payee) s.payee = payee;
  const split: SplitBill = {
    id: 'sp_1', label: 'dinner', currency: 'GBP', totalMinor: 4000, ownShareMinor: 2000,
    people: [{ name: 'Jay', owedMinor: 2000, status: 'open', ref: 'STASH-AB2C' }],
    token: 'tok_tok_tok_tok_tok_12', tokenAt: NOW, createdDay: '2026-11-12', createdAt: NOW,
  };
  s.splits = [split];
  return buildSplitView(s, split);
}

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

interface FakeEl {
  hidden: boolean; textContent: string; disabled: boolean; attrs: Record<string, string>;
  getAttribute(n: string): string | null; setAttribute(n: string, v: string): void;
  addEventListener(type: string, fn: (e: { preventDefault(): void }) => void): void;
  querySelector(sel: string): FakeEl | null;
  fire(type: string): { prevented: boolean };
}

function el(attrs: Record<string, string>, o: { hidden?: boolean; text?: string; child?: FakeEl } = {}): FakeEl {
  const listeners: Record<string, ((e: { preventDefault(): void }) => void)[]> = {};
  const e: FakeEl = {
    hidden: o.hidden ?? false, textContent: o.text ?? '', disabled: false, attrs: { ...attrs },
    getAttribute: (n) => (n in e.attrs ? e.attrs[n] : null),
    setAttribute: (n, v) => { e.attrs[n] = v; },
    addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); },
    querySelector: (sel) => (sel === 'button[type="submit"]' ? o.child ?? null : null),
    fire: (type) => {
      let prevented = false;
      for (const fn of listeners[type] ?? []) fn({ preventDefault: () => { prevented = true; } });
      return { prevented };
    },
  };
  return e;
}

/** A stand-in document holding exactly the copy buttons and the form that the HTML contains. */
function docFrom(html: string) {
  const copies = [...html.matchAll(/<button type="button" class="copy" data-copy="([^"]*)" aria-label="([^"]*)"( hidden)?>([^<]*)<\/button>/g)]
    .map((m) => el({ 'data-copy': unescape(m[1]), 'aria-label': unescape(m[2]) }, { hidden: m[3] === ' hidden', text: m[4] }));
  const submit = /<button class="btn" type="submit">/.test(html) ? el({ type: 'submit' }, { text: "I've paid" }) : null;
  const form = /<form class="paid" method="post"/.test(html) ? el({}, submit ? { child: submit } : {}) : null;
  const doc = {
    querySelectorAll: (sel: string) => (sel === 'button.copy[data-copy]' ? copies : []),
    querySelector: (sel: string) => (sel === 'form.paid' ? form : null),
  };
  return { doc, copies, form, submit };
}

const GB: PayeeDetails = { kind: 'gb_bank', accountName: EVIL, sortCode: '040004', accountNumber: '12345678', source: 'typed', savedAt: NOW, confirmedAt: NOW };

describe('web/split.js on the rendered page', () => {
  it('importing it with no document (the server, a test) does nothing and throws nothing', () => {
    expect(typeof boot).toBe('function');
  });

  it('shows the copy buttons once there is a clipboard, and a tap copies the exact value (an injected name stays plain text)', async () => {
    const v = view(GB);
    const html = renderSplitPerson(v, v.people[0]);
    const { doc, copies } = docFrom(html);
    expect(copies.map((c) => c.getAttribute('data-copy'))).toEqual([EVIL, '040004', '12345678', 'STASH-AB2C']);
    expect(copies.every((c) => c.hidden)).toBe(true); // hidden until the script finds a clipboard: a button that does nothing is never shown
    const writeText = vi.fn(async () => {});
    const timers: (() => void)[] = [];
    const shown = boot(doc, { clipboard: { writeText } }, { setTimeout: (fn: () => void, ms: number) => { expect(ms).toBe(COPIED_MS); timers.push(fn); } });
    expect(shown).toBe(4);
    expect(copies.every((c) => !c.hidden)).toBe(true);
    copies[1].fire('click');
    await vi.waitFor(() => expect(copies[1].textContent).toBe('Copied'));
    expect(writeText).toHaveBeenCalledWith('040004');
    timers.forEach((fn) => fn());
    expect(copies[1].textContent).toBe('Copy');
    copies[0].fire('click');
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(EVIL));
  });

  it('no clipboard (an old browser, or http): the copy buttons stay hidden and nothing throws', () => {
    const v = view(GB);
    const { doc, copies } = docFrom(renderSplitPerson(v, v.people[0]));
    expect(boot(doc, {})).toBe(0);
    expect(boot(doc, undefined)).toBe(0);
    expect(copies.every((c) => c.hidden)).toBe(true);
  });

  it('a refused clipboard write leaves the button saying Copy and raises nothing', async () => {
    const v = view(GB);
    const { doc, copies } = docFrom(renderSplitPerson(v, v.people[0]));
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      boot(doc, { clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
      copies[3].fire('click');
      await new Promise((r) => setTimeout(r, 10));
      expect(copies[3].textContent).toBe('Copy');
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('"I\'ve paid": the first submit goes through and the button greys out; a second submit is stopped', () => {
    const v = view(GB);
    const { doc, form, submit } = docFrom(renderSplitPerson(v, { ...v.people[0], claimKey: 'K'.repeat(22) })); // R6 SRV-7: own page
    expect(form && submit).toBeTruthy();
    boot(doc, {});
    expect(form!.fire('submit').prevented).toBe(false);
    expect(submit!.disabled).toBe(true);
    expect(form!.fire('submit').prevented).toBe(true);
  });

  it('the list page and a page with nothing to copy: the script finds nothing and throws nothing', () => {
    const v = view();
    for (const html of [renderSplitList(v), renderSplitPerson(v, v.people[0])]) {
      const { doc } = docFrom(html);
      expect(() => boot(doc, { clipboard: { writeText: async () => {} } })).not.toThrow();
    }
    // The page without payee details still has its reference to copy.
    expect(docFrom(renderSplitPerson(v, v.people[0])).copies.map((c) => c.getAttribute('data-copy'))).toEqual(['STASH-AB2C']);
  });

  it('the script sends and stores nothing: no fetch, XHR, storage, cookies, eval or HTML injection', () => {
    const src = readFileSync(new URL('../web/split.js', import.meta.url), 'utf8');
    for (const banned of ['fetch(', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'eval(', 'new Function', 'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'import(', 'http']) {
      expect(src, banned).not.toContain(banned);
    }
  });
});
