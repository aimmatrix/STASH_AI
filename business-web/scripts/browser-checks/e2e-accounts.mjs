// Browser check for the business slice (headless Chrome). Not part of the app build.
// Setup once:  cd business-web && npm i --no-save puppeteer-core@24   (does not change package.json)
// Run:         node scripts/browser-checks/e2e-accounts.mjs <base-url> [screenshot-dir]   (W=1280 for desktop width)
// Sign up → create business → money setup → afford → save; then a second account cannot open the first business.
const W = Number(process.env.W ?? 375);
import puppeteer from 'puppeteer-core';
const BASE = process.argv[2];
const OUT = process.argv[3];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const ctx = await browser.createBrowserContext();
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.setViewport({ width: W, height: W === 375 ? 812 : 900, deviceScaleFactor: W === 375 ? 2 : 1 });
const step = (m) => console.log('✓', m);
const fail = (m) => { console.log('✗', m); process.exitCode = 1; };
const wait = (ms = 600) => new Promise((r) => setTimeout(r, ms));
const text = () => page.evaluate(() => document.body.innerText);
const clickText = async (t) => {
    const ok = await page.evaluate((t) => { const el = [...document.querySelectorAll('button, a, label')].find((e) => e.innerText.trim() === t); if (el) { el.click(); return true; } return false; }, t);
    if (!ok) throw new Error(`no element with text "${t}" on ${page.url()}`);
    await wait();
};
const typeInto = async (sel, v) => { await page.click(sel, { clickCount: 3 }); await page.keyboard.press('Backspace'); await page.type(sel, v); };
const setDate = (sel, v) => page.$eval(sel, (e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const plus = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString('en-CA'); };
const shot = (n) => OUT && page.screenshot({ path: `${OUT}/${n}-${W}.png`, fullPage: true });
const stamp = Date.now().toString(36);
const A = { email: `owner-${stamp}@example.test`, pw: 'barber-pass-1' };
const B = { email: `other-${stamp}@example.test`, pw: 'other-pass-1' };

await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear());
await page.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait();
page.url().includes('/sign-in') ? step('signed-out visitor lands on sign-in') : fail('no redirect to sign-in: ' + page.url());
await shot('sign-in');
await clickText('Sign in');
(await text()).includes('Enter your email address') ? step('empty sign-in names the one thing to fix') : fail('no email error');
await typeInto('#email', 'nobody@example.test'); await typeInto('#password', 'wrong-pass');
await clickText('Sign in'); await wait(800);
(await text()).includes("don't match") ? step('wrong password gives a clear error') : fail('no wrong-password error');
await shot('sign-in-error');

await clickText('New here? Create an account');
await typeInto('#email', A.email); await typeInto('#password', A.pw);
await clickText('Create account'); await wait(1200);
(await text()).includes('New business') ? step('new account goes to New business') : fail('not on new business: ' + page.url());
await shot('new-business');
await clickText('Create business');
(await text()).includes('Enter the name your business trades under') ? step('missing trading name explained') : fail('no trading-name error');
await page.type('#trading-name', 'Sharp Lines Ltd');
await clickText('Limited company');
await clickText('Create business'); await wait(1200);
const bizUrl = page.url();
(await text()).includes('Add your business money') ? step('new business shows the setup call to action') : fail('new business screen wrong');
await shot('overview-new');

await clickText('Add your business money'); await wait();
await page.type('#balance', '5000'); await page.type('#buffer', '500');
await clickText('Add a bill');
await page.type('#bill-label', 'VAT'); await page.type('#bill-amount', '1500'); await setDate('#bill-date', plus(10));
await clickText('Add this bill');
await clickText("I don't keep money aside");
await clickText('Save money setup'); await wait(1200);
(await text()).includes('£3,000') ? step('overview after setup: £5,000 − £1,500 − £500 = £3,000 uncommitted') : fail('overview figure wrong');

await page.goto(`${bizUrl}/afford?label=Van&amount=3500&date=${plus(2)}`, { waitUntil: 'networkidle0' }); await wait(1000);
(await text()).includes('£500 short') ? step('£3,500 van: £500 short') : fail('van verdict wrong');
await clickText('Save decision'); await wait(1000);
(await text()).includes('Saved.') ? step('decision saved to the account') : fail('decision not saved');

// Deep link while signed out, then sign back in to the same place.
await clickText('See saved decisions'); await wait(800);

// Weekly briefing: the review is stored with the account, not the browser.
await page.goto(`${bizUrl}/plan`, { waitUntil: 'networkidle0' }); await wait(800);
await clickText('Mark this week reviewed'); await wait(1000);
await page.reload({ waitUntil: 'networkidle0' }); await wait(1000);
(await text()).includes('Reviewed today') ? step('weekly review saved to the account and read back') : fail('weekly review not saved');
await page.goto(bizUrl, { waitUntil: 'networkidle0' }); await wait(800);
await clickText('Sign out'); await wait(800);
page.url().includes('/sign-in') ? step('sign out returns to sign-in') : fail('sign out did not return to sign-in');
await page.goto(`${bizUrl}/afford?amount=100`, { waitUntil: 'networkidle0' }); await wait(800);
page.url().includes('/sign-in?next=') ? step('signed-out deep link asks to sign in and keeps the destination') : fail('deep link not protected: ' + page.url());
await typeInto('#email', A.email); await typeInto('#password', A.pw);
await clickText('Sign in'); await wait(1500);
page.url().startsWith(`${bizUrl}/afford`) && (await page.$eval('#amount', (e) => e.value)) === '100' ? step('after sign-in, lands on the deep-linked check with the amount') : fail('deep link lost: ' + page.url());
await page.goto(`${bizUrl}/decisions`, { waitUntil: 'networkidle0' }); await wait(1000);
const dec = await text();
dec.includes('Van') && !dec.includes('Outdated') ? step('saved decision survives sign-out/in and is not outdated') : fail('decision list wrong after reload');
await page.goto(bizUrl, { waitUntil: 'networkidle0' }); await wait(800);
await clickText('Sign out'); await wait(800);

// Second account must not see the first business.
await clickText('New here? Create an account');
await typeInto('#email', B.email); await typeInto('#password', B.pw);
await clickText('Create account'); await wait(1200);
(await text()).includes('New business') ? step('second account starts with no businesses') : fail('second account sees businesses');
await page.goto(bizUrl, { waitUntil: 'networkidle0' }); await wait(1200);
const t = await text();
t.includes("We can't find that page") && !t.includes('Sharp Lines') ? step("second account opening the first business's link sees 'can't find', no data") : fail('ISOLATION: second user saw the business');
await page.goto(`${bizUrl}/decisions`, { waitUntil: 'networkidle0' }); await wait(1200);
!(await text()).includes('Van') ? step('second account cannot see the saved decision either') : fail('ISOLATION: decision leaked');
console.log(errors.length ? 'page errors:\n' + errors.join('\n') : 'no page errors');
await browser.close();
