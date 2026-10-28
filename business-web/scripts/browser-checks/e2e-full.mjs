// Browser check for the full first-release pass (headless Chrome). Not part of the app build.
// Setup once:  cd business-web && npm i --no-save puppeteer-core@24   (does not change package.json)
// Run:         node scripts/browser-checks/e2e-full.mjs <base-url> [screenshot-dir]   (W=1280 for desktop width)
// Drives both demo businesses: the studio's shortfall → overdue invoice → reminder → new expected date clears
// it; statement file import with "already recorded" and balance update; sample screenshot read; a cash
// sale by hand; a new invoice; spending review price rise and double charge; business details; the
// accountant pack; the business switcher; no sideways scroll at 320px on every new screen.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
        const el = [...document.querySelectorAll('button, a, label, summary')].find((e) => e.innerText.trim() === t || e.innerText.trim().startsWith(t + '\n'));
        if (el) { el.click(); return true; } return false;
    }, t);
    if (!ok) throw new Error(`no element with text "${t}"`);
    await pause(250);
};
const setValue = (sel, v) =>
    page.$eval(sel, (e, v) => {
        const proto = e instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, v);
        e.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
const plus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };
const ukDate = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-GB'); };
const shot = async (name) => OUT && page.screenshot({ path: `${OUT}/${name}-${W}.png`, fullPage: true });
const go = async (p) => { await page.goto(BASE + p, { waitUntil: 'networkidle0' }); await pause(); };
const recordCount = async () => Number(/(\d+) records/.exec(await text())?.[1] ?? NaN);

await go('/demo');
await page.evaluate(() => localStorage.clear());

// 1. The studio: short this month, an overdue invoice is the next step.
await go('/demo/studio');
let t = await text();
check(t.includes('Short in the next 30 days') && t.includes('−£640'), 'studio overview: £640 short');
check(t.includes('£7,200 owed, £1,200 overdue'), 'studio overview: invoices row shows owed and overdue');
await shot('studio-overview');
await clickText('Review the shortfall');
t = await text();
check(t.includes('Chase Harbour Café rebrand'), 'weekly plan: next step is chasing the overdue invoice');
await clickText('Review payment reminder');
t = await text();
check(t.includes('Harbour Café: £1,200') && t.includes('9 days overdue'), 'plan step opens the overdue invoice');
await shot('invoice-overdue');

// 2. Reminder: the second one is firmer; "I've sent it" records the day.
await clickText('Review payment reminder');
t = await text();
const body = await page.$eval('#rem-body', (e) => e.value);
check(t.includes('Second reminder: invoice NS-0107 for £1,200.00') && body.includes('now 9 days overdue') && body.trim().endsWith('Northlight Studio'), 'reminder draft is the firmer second one, signed by the business');
check(t.includes("Stash doesn't send anything"), 'reminder says the owner sends it');
await shot('invoice-reminder');
await clickText("I've sent it");
await pause();
t = await text();
check(/Reminders sent\s+\S+ \d+ \w+, \S+ \d+ \w+/.test(t), 'two reminders now recorded');

// 3. A new expected date puts the money back in the forecast and clears the shortfall.
await setValue('#new-date', plus(7));
await pause();
t = await text();
check(t.includes('£560 to spare') && t.includes('£640 short'), 'impact: £560 to spare if it arrives, £640 short if not');
await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.startsWith('Count it on'))?.click());
await pause();
await go('/b/demo-studio');
t = await text();
check(t.includes('Uncommitted cash') && t.includes('£560'), 'overview: no longer short, £560 uncommitted');

// 4. Statement file: rows read, one already recorded, balance offered.
await go('/b/demo-barber/records');
const before = await recordCount();
await clickText('Add money records');
await clickText('Import a statement file');
const existing = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('stash-business:v1:demo'));
    return s.records['demo-barber'].find((r) => r.label === 'SumUp payout');
});
const [y, m, d] = existing.date.split('-');
const csvPath = path.join(os.tmpdir(), `stash-statement-${process.pid}.csv`);
fs.writeFileSync(
    csvPath,
    [
        'Date,Description,Amount,Balance',
        `${ukDate(-1)},SUMUP PAYOUT,301.20,8000.00`,
        `${ukDate(-1)},BOOKER WHOLESALE,-41.80,7698.80`,
        `${d}/${m}/${y},SumUp payout,${(existing.amountPence / 100).toFixed(2)},7740.60`,
        'garbage,ROW,1,1',
    ].join('\n'),
);
const input = await page.$('input[type=file]');
await input.uploadFile(csvPath);
await pause(600);
t = await text();
check(t.includes('Check before saving') && t.includes('3 found in'), 'statement read: 3 rows');
check(t.includes('1 row is already in your records'), 'already-recorded row unticked');
check(t.includes("1 line Stash couldn't read"), 'unreadable line listed, not dropped silently');
check(t.includes('Also update my bank balance to £8,000'), 'closing balance offered');
await shot('import-review');
await clickText('Save 2 records');
await pause();
check((await recordCount()) === before + 2, 'two records added from the statement');
fs.rmSync(csvPath, { force: true });

// 5. Screenshot (demo sample reader, labelled as a sample).
await clickText('Add money records');
await clickText('Upload a bank screenshot');
const img = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../public/favicon.png');
await (await page.$('input[type=file]')).uploadFile(img);
await pause(1600);
t = await text();
check(t.includes('Demo: these are sample rows'), 'screenshot rows are labelled as samples');
await clickText('Save 5 records');
await pause();
check((await recordCount()) === before + 7, 'five sample rows added');

// 6. A cash sale by hand.
await clickText('Add money records');
await clickText('Add by hand');
await setValue('#m-label', 'Cash takings');
await setValue('#m-amount', '45');
await shot('manual');
await clickText('Save record');
await pause();
check((await text()).includes('Saved 1 record'), 'cash sale saved');
await go('/b/demo-barber/records');
check((await recordCount()) === before + 8, 'cash sale in the records');
await shot('records');

// 7. Spending review.
await go('/b/demo-barber/costs');
t = await text();
const rises = t.split('Possibly charged twice')[0];
check(rises.includes('Fresha booking subscription') && rises.includes('£45 → £55'), 'price rise found on the booking app');
check(!rises.includes('Octopus Energy'), 'energy, which varies anyway, is not called a price rise');
check(t.includes('Sally Pro Supplies: £86.40'), 'double charge shown');
await shot('costs');
await clickText('Recorded twice, remove one');
await pause();
check(!(await text()).includes('Possibly charged twice'), 'double charge resolved by removing one record');

// 8. A new invoice gets the next number and counts on its due date.
await go('/b/demo-barber/invoices');
await clickText('Add an invoice');
check((await page.$eval('#inv-number', (e) => e.value)) === 'FC-017', 'next invoice number suggested');
await setValue('#inv-customer', 'Lime Pictures');
await setValue('#inv-amount', '480');
await clickText('Add this invoice');
await pause();
t = await text();
check(t.includes('Lime Pictures') && t.includes('FC-017'), 'new invoice listed');
await shot('invoices');

// 9. Business details: email checked, saved, shown on the pack.
await go('/b/demo-studio/details');
await setValue('#d-acc-email', 'tom@');
await clickText('Save details');
check((await text()).includes('That email address looks incomplete'), 'bad accountant email refused');
await setValue('#d-acc-email', 'tom@avery.example');
await shot('details');
await clickText('Save details');
await pause();
await go('/b/demo-studio/pack');
t = await text();
check(t.includes('Accountant pack') && t.includes('Northlight Studio Ltd') && t.includes('tom@avery.example') && t.includes('NS-0109'), 'pack shows details, contact and invoices');
await shot('pack');

// 10. Switcher between the two demo businesses.
await go('/b/demo-barber');
await page.click('details.switcher > summary');
await pause();
check(await page.evaluate(() => !!document.querySelector('a.switcher-item[href="/b/demo-studio"]')), 'switcher lists the other business');

// 11. Reflow at 320px on every new screen.
await page.setViewport({ width: 320, height: 700 });
for (const p of ['/b/demo-barber/records', '/b/demo-barber/records/add', '/b/demo-barber/costs', '/b/demo-studio/invoices', '/b/demo-studio/invoices/studio-inv-kite', '/b/demo-studio/details', '/b/demo-studio/pack']) {
    await go(p);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    check(!wide, `no sideways scroll at 320px: ${p}`);
}

check(errors.length === 0, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
