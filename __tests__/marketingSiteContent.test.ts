// Guards content decisions in the static marketing site (marketing-site/) that are
// easy to undo by accident, because nothing else in the repo reads those files:
//
//   1. No "STAGED FOR OWNER REVIEW" fence may ship. Those comments mark legal
//      wording that still needs the owner's sign-off; once it is approved they go.
//   2. The site never shows an aggregate App Store rating or rating count. Apple's
//      average and count include the owner's own rating, so showing them would be a
//      misleading review claim. Individual review cards are fine, and js/reviews.js
//      leaves the owner's own review out.
//   3. Once the website money check is live, privacy notice section 13 exists and
//      states its legal basis (see AUDIT_PAGE_LIVE below).
//   4. js/reviews.js still excludes the owner's own review.
//   5. The audit page tags its anonymous sign-up (web_money_check) and, once the
//      money check is live, the privacy notice describes that session as a random
//      ID stored on our servers.
import * as fs from 'fs';
import * as path from 'path';

const SITE = path.join(__dirname, '..', 'marketing-site');

// audit.html is in this folder but is NOT on the live site: stashai.co.uk is deployed
// by mirroring the live files, never by shipping this folder, and main's
// privacy/index.html was made byte-identical to live (PR #205), which has no
// section 13. So the two privacy-notice guards below stay skipped until the money
// check ships. Set this to true in the same change that ships audit.html, and bring
// section 13 back in the privacy notice with it (last present in 4375508d^, the
// commit before the one that dropped it). Anything that publishes the audit page
// without that section would collect anonymous sessions the notice does not disclose.
const AUDIT_PAGE_LIVE = false;
const itWhenAuditLive = AUDIT_PAGE_LIVE ? it : it.skip;

const SKIP_DIRS = new Set(['node_modules', '.vercel']);
const TEXT_EXTENSIONS = new Set(['.html', '.js', '.json', '.md']);
// Extensionless files that ship with the site and are plain text.
const TEXT_NAMES = new Set(['apple-app-site-association']);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) out.push(...walk(path.join(dir, entry.name)));
    } else if (entry.isFile()) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

const rel = (file: string) => path.relative(SITE, file).split(path.sep).join('/');

const siteFiles = walk(SITE);
const textFiles = siteFiles.filter(
  (f) => TEXT_EXTENSIONS.has(path.extname(f)) || TEXT_NAMES.has(path.basename(f)),
);
const htmlFiles = siteFiles.filter((f) => path.extname(f) === '.html');

const read = (name: string) => fs.readFileSync(path.join(SITE, name), 'utf8');

describe('marketing site content guards', () => {
  it('walks the site files it is meant to guard', () => {
    // A vacuous pass (wrong path, empty walk) would make every guard below useless.
    expect(htmlFiles.map(rel)).toEqual(
      expect.arrayContaining(['index.html', 'audit.html', 'privacy/index.html']),
    );
    expect(textFiles.map(rel)).toEqual(
      expect.arrayContaining(['js/reviews.js', '.well-known/apple-app-site-association']),
    );
  });

  it('ships no STAGED FOR OWNER REVIEW fence in any site file', () => {
    const offenders = textFiles
      .filter((f) => fs.readFileSync(f, 'utf8').includes('STAGED FOR OWNER REVIEW'))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it('shows no aggregate App Store rating or rating count in any page', () => {
    const offenders = htmlFiles
      .filter((f) => {
        const html = fs.readFileSync(f, 'utf8');
        return html.includes('data-rv="count"') || html.includes('data-rv="avg"');
      })
      .map(rel);
    expect(offenders).toEqual([]);
  });

  itWhenAuditLive('privacy notice section 13 (website money check) states its legal basis', () => {
    const privacy = read('privacy/index.html');
    expect(privacy).toContain('id="13-website-money-check"');
    expect(privacy).toContain('our legal basis');
  });

  itWhenAuditLive('privacy notice explains the anonymous session as a random ID stored on our servers', () => {
    expect(read('privacy/index.html')).toContain('a random ID stored on our servers');
  });

  it("audit page tags its anonymous sign-up so the website's sessions can be cleaned up without touching the app's", () => {
    const audit = read('audit.html');
    const signups = audit.split('/auth/v1/signup').length - 1;
    expect(signups).toBeGreaterThan(0);
    // Every sign-up call carries the tag, and none posts an empty body.
    expect(audit.split('web_money_check').length - 1).toBeGreaterThanOrEqual(signups);
    expect(audit).toMatch(/\/auth\/v1\/signup[^\n]*body: JSON\.stringify\(\{ data: \{ source: 'web_money_check' \} \}\)/);
    expect(audit).not.toMatch(/\/auth\/v1\/signup[^\n]*body: '\{\}'/);
  });

  it('privacy notice makes no assurance about health information (the analyser does categorise health spending)', () => {
    expect(read('privacy/index.html')).not.toContain('health or religious beliefs');
  });

  it('audit page does not promise the numbers are kept for 7 days unconditionally (nothing is saved before the migration)', () => {
    expect(read('audit.html')).not.toContain('We keep just the numbers for 7 days');
  });

  it("reviews.js still leaves out the owner's own review", () => {
    const reviews = read('js/reviews.js');
    expect(reviews).toMatch(/EXCLUDED_AUTHORS\s*=\s*\[[^\]]*'Ammad04'[^\]]*\]/);
  });
});
