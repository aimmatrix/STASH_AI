// Guards the home page (marketing-site/index.html, with its scripts and assets in
// marketing-site/redesign/), a static page that nothing else in the repo reads:
//
//   1. Every asset path the page names exists on disk, and every shipped asset is used.
//      The page builds most paths in app.js, so a typo is a silent broken image or voice.
//   2. The vendored Preact is the pinned 10.24.3 build, byte for byte.
//   3. The page can be indexed, and the old /redesign preview address redirects to it.
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const SITE = path.join(__dirname, '..', 'marketing-site');
const PAGE = path.join(SITE, 'redesign');

const read = (name: string) => fs.readFileSync(path.join(PAGE, name), 'utf8');
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const app = read('app.js');

// Site-absolute paths into the page's own folder and the shared site files it reuses.
const referenced = new Set(
  [html, app].flatMap((text) => text.match(/\/(?:redesign|img|pet)\/[\w./-]+\.(?:svg|jpg|png|mp3|js)/g) ?? []),
);

describe('site home page', () => {
  it('finds the asset paths it is meant to check', () => {
    // A vacuous pass (wrong folder, regex that matches nothing) would hide every broken path.
    expect(referenced.size).toBeGreaterThan(250);
    expect(referenced).toContain('/pet/scene.js');
    expect(referenced).toContain('/img/logo-128.png');
  });

  it('names only files that exist', () => {
    const missing = [...referenced].filter((p) => !fs.existsSync(path.join(SITE, p)));
    expect(missing).toEqual([]);
  });

  it('ships no asset the page never uses', () => {
    const unused = ['art', 'shots', 'audio']
      .flatMap((dir) => fs.readdirSync(path.join(PAGE, dir)).map((f) => `/redesign/${dir}/${f}`))
      .filter((p) => !referenced.has(p));
    expect(unused).toEqual([]);
  });

  it('vendors the pinned Preact build', () => {
    const bytes = fs.readFileSync(path.join(PAGE, 'vendor', 'preact.module.js'));
    expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe(
      '9ba8bb591b0c9a72132ff65a76e69c5a4e49cf71721b47b659f3243658bde05b',
    );
  });

  it('can be indexed and replaces the /redesign preview', () => {
    expect(html).not.toContain('name="robots"');
    expect(html).toContain('<link rel="canonical" href="https://stashai.co.uk/">');
    expect(fs.existsSync(path.join(PAGE, 'index.html'))).toBe(false);
    const vercel = JSON.parse(fs.readFileSync(path.join(SITE, 'vercel.json'), 'utf8'));
    const sources = (list: { source: string }[] = []) => list.map((r) => r.source);
    expect(sources(vercel.headers)).not.toContain('/redesign(.*)');
    expect(sources(vercel.rewrites)).not.toContain('/redesign');
    for (const source of ['/redesign', '/redesign/', '/redesign/index.html']) {
      expect(vercel.redirects).toContainEqual({ source, destination: '/', permanent: true });
    }
  });
});
