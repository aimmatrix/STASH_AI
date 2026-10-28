// Browser check for the finishing pass (headless Chrome). Not part of the app build.
// Setup once:  cd business-web && npm i --no-save puppeteer-core@24   (does not change package.json)
// Run:         node scripts/browser-checks/e2e-finish.mjs <base-url> [screenshot-dir]   (W=1280 for desktop width)
// Drives the demo: weekly briefing → record the review → change a bill → mark it paid → what changed →
// compare purchase dates → both CSV downloads → focus lands on each new screen's heading → no sideways
// scroll at 320px (WCAG reflow).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const W = Number(process.env.W ?? 375);
const BASE = process.argv[2] ?? 'http://localhost:5317';
const OUT = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.setViewport({ width: W, height: W === 375 ? 812 : 900, deviceScaleFactor: W === 375 ? 2 : 1 });
const step = (m) => console.log('✓', m);
const fail = (m) => { console.log('✗', m); process.exitCode = 1; };
const check = (ok, m) => (ok ? step(m) : fail(m));
const text = () => page.evaluate(() => document.body.innerText);
const pause = (ms = 300) => new Promise((r) => setTimeout(r, ms));
const clickText = async (t) => {
    const ok = await page.evaluate((t) => {
        const el = [...document.querySelectorAll('button, a, label, summary')].find((e) => e.innerText.trim() === t);
        if (el) { el.click(); return true; } return false;
    }, t);
    if (!ok) throw new Error(`no element with text "${t}"`);
    await pause(250);
};
const setValue = (sel, v) =>
    page.$eval(sel, (e, v) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(e, v);
        e.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
const plus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };
const dayLabel = (days) => {
    const d = new Date(); d.setDate(d.getDate() + days);
    return `${d.toLocaleDateString('en-GB', { weekday: 'short' })} ${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })}`;
};
const shot = async (name) => OUT && page.screenshot({ path: `${OUT}/${name}-${W}.png`, fullPage: true });
const focusedTag = () => page.evaluate(() => document.activeElement?.tagName);

await page.goto(BASE + '/demo', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.goto(BASE + '/demo', { waitUntil: 'networkidle0' });

// 1. Weekly briefing and the recorded review.
await clickText("Review this week's plan");
await pause();
check((await focusedTag()) === 'H1', 'after navigating, focus is on the new screen heading');
let t = await text();
// Seeded: a review 7 days ago at £1,900, and one saved decision made on older figures.
check(t.includes('Your next step') && t.includes('Check saved decisions again'), 'briefing names one next step (the outdated saved decision)');
check(t.includes('Since your last review') && t.includes('went up from £1,900 to £2,200'), 'briefing compares with the seeded review a week ago');
check(t.includes('Needs attention') && t.includes("£1,500 you might receive isn't confirmed"), 'briefing lists what needs attention');
await shot('plan-briefing');
await clickText("I've done this");
await pause();
t = await text();
check(t.includes('Reviewed today') && t.includes('marked done') && !t.includes("I've done this"), 'review recorded; the button gives way to the next review date');
await page.reload({ waitUntil: 'networkidle0' });
check((await text()).includes('Reviewed today'), 'recorded review survives a refresh');
await shot('plan-reviewed');

// 2. Change a bill in place.
await page.goto(`${BASE}/b/demo-barber/setup`, { waitUntil: 'networkidle0' });
await page.click('button[aria-label="Change Shop rent"]');
await pause();
check((await page.$eval('#bill-amount', (e) => e.value)) === '1200', 'change form starts from the saved amount');
await page.$eval('#bill-amount', (e) => e.select());
await page.type('#bill-amount', '1300');
await shot('setup-change');
await clickText('Keep these changes');
check((await text()).includes('£1,300'), 'changed amount shown in the list');
await clickText('Save money setup');
await pause();
check((await text()).includes('£2,100'), 'overview: a £100 dearer rent leaves £2,100');

// 3. Mark it paid.
await page.goto(`${BASE}/b/demo-barber/setup`, { waitUntil: 'networkidle0' });
await page.click('button[aria-label="Change Shop rent"]');
await pause();
await clickText('Mark as paid');
t = await text();
check(t.includes('Paid or received (3)') && t.includes('Check that your balance includes it'), 'marked paid: moved to the paid list (with the two paid invoices), balance reminder shown');
await clickText('Paid or received (3)');
await shot('setup-paid');
await clickText('Save money setup');
await pause();
check((await text()).includes('£3,400'), 'overview: the paid rent no longer counts (£3,400)');

// 4. What changed since the review.
await clickText("Review this week's plan");
t = await text();
check(t.includes('Since your last review') && t.includes('went up from £2,200 to £3,400'), 'briefing says what changed since the last review');

// 5. Compare purchase dates: £2,000 confirmed in 10 days makes £5,200 fit from that day.
await page.goto(`${BASE}/b/demo-barber/setup`, { waitUntil: 'networkidle0' });
await clickText('Add money coming in');
await page.type('#in-label', 'Big order');
await page.type('#in-amount', '2000');
await setValue('#in-date', plus(10));
await clickText('Add this money');
await clickText('Save money setup');
await pause();
await page.goto(`${BASE}/b/demo-barber/afford?label=Van&amount=5200&date=${plus(0)}`, { waitUntil: 'networkidle0' });
t = await text();
check(t.includes('Not yet') && t.includes(`The earliest it fits is ${dayLabel(10)}`), `does not fit today; earliest date named (${dayLabel(10)})`);
check(t.includes('Bills after that aren\'t counted yet'), 'comparison states the 30-day limit');
await shot('afford-compare');
await page.click(`button[aria-label="Use ${dayLabel(10)}"]`);
await pause();
t = await text();
check(t.includes('Yes, within your protections') && (await page.$eval('#date', (e) => e.value)) === plus(10), '"Use this date" moves the question to that date, and it fits');

// 6. Export both files.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stash-export-'));
const cdp = await page.createCDPSession();
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
await page.goto(`${BASE}/b/demo-barber`, { waitUntil: 'networkidle0' });
await clickText('Export for your accountantYour records and forecast as spreadsheets').catch(() => page.click('a[href$="/export"]'));
await pause();
check((await focusedTag()) === 'H1', 'export screen: focus on the heading');
await shot('export');
await clickText('Download records');
await clickText('Download forecast');
await pause(800);
const files = fs.readdirSync(dir);
const rec = files.find((f) => f.includes('-records-'));
const fc = files.find((f) => f.includes('-30-day-forecast-'));
const recText = rec ? fs.readFileSync(path.join(dir, rec), 'utf8') : '';
check(!!rec && recText.includes('bill,Shop rent,trading,-1300.00') && recText.includes(',paid,no,') && recText.includes('money coming in,Big order'), `records CSV downloaded with the paid rent and the new order (${rec})`);
check(!!rec && recText.includes('weekly review,Check saved decisions again') && recText.includes('weekly review,Update your bank balance') && recText.includes('invoice FC-014 to The Grand Hotel'), 'records CSV includes the weekly reviews (seeded and new) and invoice details');
const fcLines = fc ? fs.readFileSync(path.join(dir, fc), 'utf8').trim().split(/\r\n/) : [];
check(fcLines.length === 31, `forecast CSV has 30 days (${fc})`);
fs.rmSync(dir, { recursive: true, force: true });

// 7. Reflow at 320px: no sideways scroll on any screen.
await page.setViewport({ width: 320, height: 700 });
const screens = ['', '/plan', '/setup', `/afford?amount=5200&date=${plus(0)}`, '/explain?amount=1800', '/decisions', '/export'];
const wide = [];
for (const s of screens) {
    await page.goto(`${BASE}/b/demo-barber${s}`, { waitUntil: 'networkidle0' });
    await pause(200);
    if (await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)) wide.push(s || '/');
}
check(wide.length === 0, `no sideways scroll at 320px${wide.length ? `: ${wide.join(', ')}` : ''}`);

console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'no page errors');
if (errors.length) process.exitCode = 1;
await browser.close();
