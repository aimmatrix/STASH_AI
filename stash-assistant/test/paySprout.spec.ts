// The sprout redesign of the pay pages (owner, 21 Nov 2026): the profile shows the bank details before the pay-app buttons, the QR view
// carries the sprout tile over the code's centre, and web/split.css uses the sprout colours. The QR with the tile was decoded with Apple's
// CIDetector (light, dark, 300px, a 90-character link) before this landed; ECC level Q is what makes that safe, so it is pinned here.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { renderProfile, renderProfileQr, type ProfileView } from '../src/request/page';

const payee = { kind: 'gb_bank', accountName: 'Sam Rivers', sortCode: '040004', accountNumber: '12345678' } as ProfileView['payee'];
const view = (o: Partial<ProfileView> = {}): ProfileView =>
  ({ token: 'tok', asker: 'Sam', currency: 'GBP', payee, links: [{ url: 'https://monzo.me/samrivers' }], ...o });

describe('pay pages, sprout look', () => {
  it('the profile lists the bank details first, then "or pay with an app"', () => {
    const html = renderProfile(view(), '');
    const details = html.indexOf('04-00-04');
    const or = html.indexOf('or pay with an app');
    const app = html.indexOf('Pay with Monzo');
    expect(details).toBeGreaterThan(0);
    expect(or).toBeGreaterThan(details);
    expect(app).toBeGreaterThan(or);
  });

  it('a profile with bank details only keeps the copy hint and no app line', () => {
    const html = renderProfile(view({ links: [] }), '');
    expect(html).toContain('Copy each detail into your banking app.');
    expect(html).not.toContain('or pay with an app');
  });

  it('the QR view puts the sprout tile over the code, hidden from screen readers, and the code keeps ECC level Q', () => {
    const html = renderProfileQr(view(), 'https://stashai.co.uk/p/tok', '');
    expect(html).toMatch(/<div class="qr-code"><svg class="qr"[\s\S]*?<\/svg><span class="qr-logo" aria-hidden="true"><\/span><\/div>/);
    const src = readFileSync(new URL('../src/request/page.ts', import.meta.url), 'utf8');
    expect(src).toContain("encodeQr(o.target, { ecc: 'Q' })");
  });

  it('the page head uses the cream and forest theme colours', () => {
    const html = renderProfile(view(), '');
    expect(html).toContain('<meta name="theme-color" content="#f5efe4" media="(prefers-color-scheme: light)">');
    expect(html).toContain('<meta name="theme-color" content="#14211c" media="(prefers-color-scheme: dark)">');
  });

  it('web/split.css carries the sprout tokens and the centre tile', () => {
    const css = readFileSync(new URL('../web/split.css', import.meta.url), 'utf8');
    expect(css).toContain('--bg: #f5efe4;');
    expect(css).toContain('--brand: #2b4d3f;');
    expect(css).toMatch(/\.qr-logo::before \{[^}]*logo-128\.png/);
  });
});
