// Guards the home page (marketing-site/index.html), a static page that nothing else
// in the repo reads:
//
//   1. Every asset path the page names exists on disk.
//   2. Its waitlist form sends people to the same Stripe Payment Link as /early-access,
//      so the two sign-up routes can't drift apart.
//   3. The page can be indexed, and the old /redesign preview address still redirects to it.
//   4. The previous home page's vendored Preact (still shipped in marketing-site/redesign/)
//      is the pinned 10.24.3 build, byte for byte.
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const SITE = path.join(__dirname, '..', 'marketing-site');
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');

const referenced = new Set(
  html.match(/\/(?:img|early-access)\/[\w./-]+\.(?:svg|jpg|png|js)/g) ?? [],
);

const formAction = (page: string) =>
  page.match(/<form[^>]*\bid="(?:join|join-form)"[^>]*\baction="([^"]+)"/)?.[1];

describe('site home page', () => {
  it('finds the asset paths it is meant to check', () => {
    // A vacuous pass (wrong folder, regex that matches nothing) would hide every broken path.
    expect(referenced.size).toBeGreaterThanOrEqual(3);
    expect(referenced).toContain('/img/sprout.svg');
    expect(referenced).toContain('/img/sprout-180.png');
    expect(referenced).toContain('/early-access/phone.js');
  });

  it('names only files that exist', () => {
    const missing = [...referenced].filter((p) => !fs.existsSync(path.join(SITE, p)));
    expect(missing).toEqual([]);
  });

  it('sends the waitlist to the same Stripe link as /early-access', () => {
    const earlyAccess = fs.readFileSync(path.join(SITE, 'early-access', 'index.html'), 'utf8');
    const home = formAction(html);
    expect(home).toMatch(/^https:\/\/buy\.stripe\.com\//);
    expect(home).toBe(formAction(earlyAccess));
  });

  it('vendors the pinned Preact build', () => {
    const bytes = fs.readFileSync(path.join(SITE, 'redesign', 'vendor', 'preact.module.js'));
    expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe(
      '9ba8bb591b0c9a72132ff65a76e69c5a4e49cf71721b47b659f3243658bde05b',
    );
  });

  it('can be indexed and replaces the /redesign preview', () => {
    expect(html).not.toContain('name="robots"');
    expect(html).toContain('<link rel="canonical" href="https://stashai.co.uk/">');
    expect(fs.existsSync(path.join(SITE, 'redesign', 'index.html'))).toBe(false);
    const vercel = JSON.parse(fs.readFileSync(path.join(SITE, 'vercel.json'), 'utf8'));
    const sources = (list: { source: string }[] = []) => list.map((r) => r.source);
    expect(sources(vercel.headers)).not.toContain('/redesign(.*)');
    expect(sources(vercel.rewrites)).not.toContain('/redesign');
    for (const source of ['/redesign', '/redesign/', '/redesign/index.html']) {
      expect(vercel.redirects).toContainEqual({ source, destination: '/', permanent: true });
    }
  });
});
