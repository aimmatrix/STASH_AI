// Browser check: the new records, invoices and details screens saving to a real account (local Supabase stack).
// Setup once:  cd business-web && npm i --no-save puppeteer-core@24   (does not change package.json)
// Run:         node scripts/browser-checks/e2e-records-supabase.mjs <base-url-in-supabase-mode>
// New account → business → money setup → cash sale by hand → statement import → invoice → reminder sent →
// marked paid (adds a record) → business details → reload and read everything back from the database.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.setViewport({ width: 1280, height: 900 });
const step = (m) => console.log('✓', m);
const fail = (m) => { console.log('✗', m); process.exitCode = 1; };
const check = (ok, m) => (ok ? step(m) : fail(m));
const text = () => page.evaluate(() => document.body.innerText);
const wait = (ms = 900) => new Promise((r) => setTimeout(r, ms));
const clickText = async (t) => {
    const ok = await page.evaluate((t) => {
        const el = [...document.querySelectorAll('button, a, label, summary')].find((e) => e.innerText.trim() === t || e.innerText.trim().startsWith(t + '\n'));
        if (el) { el.click(); return true; } return false;
    }, t);
    if (!ok) throw new Error(`no element with text "${t}"`);
    await wait(300);
};
const setValue = (sel, v) =>
    page.$eval(sel, (e, v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v);
        e.dispatchEvent(new Event('input', { bubbles: true }));
    }, v);
const plus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };
const ukDate = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-GB'); };

await page.goto(BASE + '/sign-in', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.goto(BASE + '/sign-in', { waitUntil: 'networkidle0' });
await clickText('New here? Create an account');
await page.type('#email', `records-${Date.now()}@example.test`);
await page.type('#password', 'records-pass-1');
await clickText('Create account'); await wait(1500);
await page.type('#trading-name', 'Tidy Desk Bookkeeping');
await clickText('Create business'); await wait(1500);
const biz = new URL(page.url()).pathname;
check(biz.startsWith('/b/'), 'business created');

await clickText('Add your business money'); await wait();
await page.type('#balance', '3000'); await page.type('#buffer', '300');
await clickText('No bills are due in the next 30 days');
await clickText("I don't keep money aside");
await clickText('Save money setup'); await wait(1500);

// Cash sale by hand.
await page.goto(`${BASE}${biz}/records/add`, { waitUntil: 'networkidle0' }); await wait();
await clickText('Add by hand');
await setValue('#m-label', 'Cash takings');
await setValue('#m-amount', '62.50');
await clickText('Save record'); await wait(1200);
check((await text()).includes('Saved 1 record'), 'cash sale saved to the account');

// Statement import.
await page.goto(`${BASE}${biz}/records/add`, { waitUntil: 'networkidle0' }); await wait();
await clickText('Import a statement file');
const csv = path.join(os.tmpdir(), `stash-sb-${process.pid}.csv`);
fs.writeFileSync(csv, ['Date,Description,Paid out,Paid in,Balance', `${ukDate(-2)},Client payment Acme,,450.00,3450.00`, `${ukDate(-1)},XERO SUBSCRIPTION,33.00,,3417.00`].join('\n'));
await (await page.$('input[type=file]')).uploadFile(csv);
await wait(800);
await clickText('Save 2 records'); await wait(1500);
fs.rmSync(csv, { force: true });
let t = await text();
check(t.includes('3 records') && t.includes('XERO SUBSCRIPTION') && t.includes('Software and subscriptions'), 'statement rows saved with their categories');

// Invoice: add, remind, mark paid with a record.
await page.goto(`${BASE}${biz}/invoices`, { waitUntil: 'networkidle0' }); await wait();
await clickText('Add an invoice');
await setValue('#inv-customer', 'Acme Ltd');
await setValue('#inv-amount', '900');
await clickText('Add this invoice'); await wait(1500);
check((await text()).includes('Acme Ltd'), 'invoice saved');
await page.evaluate(() => document.querySelector('a.navrow[href*="/invoices/"]').click()); await wait(1200);
const invUrl = page.url();
await clickText("It's been paid");
await clickText('Mark as paid'); await wait(1500);
t = await text();
check(t.includes('Paid') && t.includes('Received'), 'invoice marked paid');

// Details.
await page.goto(`${BASE}${biz}/details`, { waitUntil: 'networkidle0' }); await wait();
await setValue('#d-legal', 'Sam Okafor');
await page.select('select[aria-label="Month"]', '4');
await page.select('select[aria-label="Day"]', '5');
await clickText('No');
await setValue('#d-acc-name', 'Jo Bloggs');
await clickText('Save details'); await wait(1500);

// Read it all back after a reload: it came from the database, not the browser.
await page.goto(`${BASE}${biz}/records`, { waitUntil: 'networkidle0' }); await wait(1200);
t = await text();
check(t.includes('4 records') && t.includes('Acme Ltd – INV-001'), 'records read back: 3 + the paid invoice');
await page.goto(invUrl, { waitUntil: 'networkidle0' }); await wait(1200);
check((await text()).includes('Received'), 'invoice paid state read back');
await page.goto(`${BASE}${biz}/pack`, { waitUntil: 'networkidle0' }); await wait(1200);
t = await text();
check(t.includes('Sam Okafor') && t.includes('5 April') && t.includes('Not registered') && t.includes('Jo Bloggs'), 'details read back on the pack');

check(errors.length === 0, errors.length ? `page errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
