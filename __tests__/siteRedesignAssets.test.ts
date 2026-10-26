// Guards the redesigned home page preview (marketing-site/redesign/), a static page
// that nothing else in the repo reads:
//
//   1. Every asset path the page names exists on disk, and every shipped asset is used.
//      The page builds most paths in app.js, so a typo is a silent broken image or voice.
//   2. The vendored Preact is the pinned 10.24.3 build, byte for byte.
//   3. The preview stays out of search: a robots meta tag and a vercel.json header.
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const SITE = path.join(__dirname, '..', 'marketing-site');
const PAGE = path.join(SITE, 'redesign');

const read = (name: string) => fs.readFileSync(path.join(PAGE, name), 'utf8');
const html = read('index.html');
const app = read('app.js');

// Site-absolute paths into the page's own folder and the shared site files it reuses.
const referenced = new Set(
  [html, app].flatMap((text) => text.match(/\/(?:redesign|img|pet)\/[\w./-]+\.(?:svg|jpg|png|mp3|js)/g) ?? []),
);

describe('site redesign preview', () => {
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

  it('stays out of search engines', () => {
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    const vercel = JSON.parse(fs.readFileSync(path.join(SITE, 'vercel.json'), 'utf8'));
    const rule = vercel.headers.find((h: { source: string }) => h.source === '/redesign(.*)');
    expect(rule?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
  });
});
