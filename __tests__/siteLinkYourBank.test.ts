import fs from 'fs';
import path from 'path';

const site = path.join(__dirname, '..', 'marketing-site');
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');

describe('home page: Link your bank + bank ticker', () => {
  it('links the section from the nav', () => {
    expect(html).toContain('href="#link"');
    expect(html).toContain('id="link"');
  });

  it('only shows banks on Plaid\'s UK list (Halifax is not, Nov 2026)', () => {
    expect(html.toLowerCase()).not.toContain('halifax');
    expect(html).not.toMatch(/\bKroo\b/);
  });

  it('every ticker logo exists on disk', () => {
    const logos = [...html.matchAll(/src="\/early-access\/banks\/([a-z]+)\.svg"/g)].map((m) => m[1]);
    expect(logos.length).toBeGreaterThan(0);
    for (const l of new Set(logos)) expect(fs.existsSync(path.join(site, 'early-access', 'banks', `${l}.svg`))).toBe(true);
  });

  it('the moving ticker can be paused (WCAG 2.2.2) and stops for reduced motion', () => {
    expect(html).toContain('id="ticker-btn"');
    expect(html).toMatch(/prefers-reduced-motion[\s\S]*\.mq-track \{ transform: none; \}/);
  });

  it('uses the sprout favicon', () => {
    expect(html).toContain('href="/favicon.svg"');
    expect(fs.readFileSync(path.join(site, 'favicon.svg'), 'utf8')).toContain('#2B4D3F');
    const ico = fs.readFileSync(path.join(site, 'favicon.ico'));
    expect(ico.readUInt16LE(2)).toBe(1); // icon resource
    expect(ico.readUInt16LE(4)).toBe(3); // 16, 32, 48
  });
});
