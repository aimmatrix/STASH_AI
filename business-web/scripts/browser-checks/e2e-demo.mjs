// Browser check for the business slice (headless Chrome). Not part of the app build.
// Setup once:  cd business-web && npm i --no-save puppeteer-core@24   (does not change package.json)
// Run:         node scripts/browser-checks/e2e-demo.mjs <base-url> [screenshot-dir]   (W=1280 for desktop width)
// Drives the demo end to end at 375px: afford → save → decisions → change setup → outdated → duplicate → resolve.
const W = Number(process.env.W ?? 375);
import puppeteer from 'puppeteer-core';
const BASE = process.argv[2] ?? 'http://localhost:5317';
const OUT = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.setViewport({ width: W, height: W === 375 ? 812 : 900, deviceScaleFactor: W === 375 ? 2 : 1 });
const step = (m) => console.log('✓', m);
const fail = (m) => { console.log('✗', m); process.exitCode = 1; };
const text = () => page.evaluate(() => document.body.innerText);
const clickText = async (t) => {
    const ok = await page.evaluate((t) => {
        const el = [...document.querySelectorAll('button, a, label')].find((e) => e.innerText.trim() === t);
        if (el) { el.click(); return true; } return false;
    }, t);
    if (!ok) throw new Error(`no element with text "${t}"`);
    await new Promise((r) => setTimeout(r, 250));
};
const plus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };

await page.goto(BASE + '/demo', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.goto(BASE + '/demo', { waitUntil: 'networkidle0' });
(await text()).includes('£2,200') ? step('overview shows £2,200 uncommitted') : fail('overview missing £2,200');

await page.goto(`${BASE}/b/demo-barber/afford?label=New%20chair&amount=1800&date=${plus(7)}`, { waitUntil: 'networkidle0' });
(await text()).includes('Yes, within your protections') ? step('chair £1,800 fits') : fail('chair verdict wrong');
await page.reload({ waitUntil: 'networkidle0' });
(await page.$eval('#amount', (e) => e.value)) === '1800' ? step('refresh keeps the question (deep link)') : fail('refresh lost draft');
await clickText('Save decision');
(await text()).includes('Saved.') ? step('decision saved') : fail('save failed');
await clickText('See saved decisions');
let t = await text();
// The demo starts with two saved decisions; "Shop sign repaint" was checked against older figures, so only it is outdated.
t.includes('New chair') && t.includes('Shop sign repaint') && (t.match(/Outdated/g) ?? []).length === 1 ? step('decision listed, not outdated; only the older seeded one is') : fail('decision list wrong');
if (OUT) await page.screenshot({ path: `${OUT}/decisions-${W}.png`, fullPage: true });

await page.goto(`${BASE}/b/demo-barber/afford?label=Owner%20withdrawal&amount=2800&date=${plus(9)}`, { waitUntil: 'networkidle0' });
t = await text();
t.includes('short') ? step('£2,800 withdrawal does not fit') : fail('withdrawal verdict wrong');
await clickText('Save decision');

// Change the figures: add a duplicate rent bill through the form.
await page.goto(`${BASE}/b/demo-barber/setup`, { waitUntil: 'networkidle0' });
if (OUT) await page.screenshot({ path: `${OUT}/setup-${W}.png`, fullPage: true });
await clickText('Add a bill');
await page.type('#bill-label', 'shop rent');
await page.type('#bill-amount', '1200');
await page.$eval('#bill-date', (e, v) => { const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, plus(5));
await clickText('Add this bill');
(await text()).includes('Entered twice?') ? step('duplicate rent flagged in setup') : fail('duplicate not flagged');
if (OUT) await page.screenshot({ path: `${OUT}/setup-duplicate-${W}.png`, fullPage: true });
await clickText('Save money setup');
await new Promise((r) => setTimeout(r, 300));
t = await text();
t.includes("We can't show your position yet") && t.includes('looks entered twice') ? step('overview withholds a verdict until the duplicate is reviewed') : fail('overview did not go incomplete');
if (OUT) await page.screenshot({ path: `${OUT}/overview-incomplete-${W}.png`, fullPage: true });
await clickText('Review missing records');
await clickText('Same one, count it once');
await clickText('Save money setup');
await new Promise((r) => setTimeout(r, 300));
(await text()).includes('£2,200') ? step('after "same one", overview back to £2,200 (counted once)') : fail('duplicate resolution wrong');

await page.goto(`${BASE}/b/demo-barber/decisions`, { waitUntil: 'networkidle0' });
t = await text();
(t.match(/Outdated/g) ?? []).length === 4 ? step('all four saved decisions (two seeded, two saved here) now marked outdated') : fail('outdated marking wrong: ' + (t.match(/Outdated/g) ?? []).length);
if (OUT) await page.screenshot({ path: `${OUT}/decisions-outdated-${W}.png`, fullPage: true });
await page.evaluate(() => document.querySelectorAll('a.navrow')[0].click());
await new Promise((r) => setTimeout(r, 300));
(await text()).includes('may no longer hold') ? step('decision detail explains it is outdated') : fail('detail outdated note missing');
if (OUT) await page.screenshot({ path: `${OUT}/decision-detail-${W}.png`, fullPage: true });
console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'no page errors');
await browser.close();
