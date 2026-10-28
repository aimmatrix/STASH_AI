// Browser check for the business slice (headless Chrome). Not part of the app build.
// Setup once:  cd business-web && npm i --no-save puppeteer-core@24   (does not change package.json)
// Run:         node scripts/browser-checks/shoot.mjs <screenshot-dir> name=<url> ...   (375px and 1280px, macOS Chrome path)
// Usage: node shoot.mjs <outDir> <name>=<url> ...   Screens every URL at 375px and 1280px, full page.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const [outDir, ...pairs] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--no-first-run'] });
const errors = [];
for (const pair of pairs) {
    const i = pair.indexOf('=');
    const name = pair.slice(0, i), url = pair.slice(i + 1);
    for (const width of [375, 1280]) {
        const page = await browser.newPage();
        page.on('pageerror', (e) => errors.push(`${name}@${width}: ${e.message}`));
        page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}@${width} console: ${m.text()}`); });
        await page.setViewport({ width, height: width === 375 ? 812 : 900, deviceScaleFactor: width === 375 ? 2 : 1 });
        await page.goto(url, { waitUntil: 'networkidle0' });
        await new Promise((r) => setTimeout(r, 400));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        if (overflow) errors.push(`${name}@${width}: horizontal overflow`);
        await page.screenshot({ path: `${outDir}/${name}-${width}.png`, fullPage: true });
        await page.close();
    }
}
await browser.close();
console.log(errors.length ? errors.join('\n') : 'no page errors, no horizontal overflow');
