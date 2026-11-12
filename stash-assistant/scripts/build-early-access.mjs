// Builds the static stashai.co.uk/early-access page from the prototype's
// waitlist page, so the two never drift apart.
//
//   node scripts/build-early-access.mjs https://buy.stripe.com/<link> [outDir]
//
// outDir defaults to ../marketing-site/early-access. Differences from /waitlist:
// no checkout server; the form goes to a Stripe Payment Link with the number
// in the client reference, and there's no "#N in line".
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const link = process.argv[2] ?? '';
const out = resolve(process.argv[3] ?? join(root, '..', 'marketing-site', 'early-access'));
if (!/^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_]+$/.test(link)) {
  console.error('Pass the Stripe Payment Link, like https://buy.stripe.com/abc123');
  process.exit(1);
}

let html = readFileSync(join(root, 'web', 'waitlist.html'), 'utf8');

/** Replace exactly one occurrence, or stop: a silent miss would ship the wrong page. */
function swap(from, to) {
  const n = html.split(from).length - 1;
  if (n !== 1) throw new Error(`expected 1 match, found ${n}: ${from.slice(0, 70)}`);
  html = html.replace(from, () => to);
}
/** Replace every occurrence (at least one). */
function swapAll(from, to) {
  if (!html.includes(from)) throw new Error(`not found: ${from}`);
  html = html.split(from).join(to);
}
function swapBetween(start, end, to) {
  const a = html.indexOf(start);
  const b = html.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`block not found: ${start.slice(0, 50)}`);
  html = html.slice(0, a) + to + html.slice(b + end.length);
}

swap('<title>Stash AI early access</title>', '<title>Stash AI early access</title>');
swap(
  '<meta name="theme-color" content="#04070c">',
  `<meta name="theme-color" content="#04070c">
  <link rel="canonical" href="https://stashai.co.uk/early-access">
  <link rel="icon" href="/favicon.ico">
  <meta property="og:type" content="website">
  <meta property="og:url" content="https://stashai.co.uk/early-access">
  <meta property="og:title" content="Stash AI early access: your budget, by text">
  <meta property="og:description" content="Stash reads your bank, then texts you what you can spend. Beta test it before launch and get 3 months free. £4.99 once.">
  <meta property="og:image" content="https://stashai.co.uk/og-image.png">
  <meta name="twitter:card" content="summary_large_image">`,
);
swap('<a class="logo" href="/waitlist">', '<a class="logo" href="/">');
swapAll('/assets/vendor/', '/early-access/vendor/');
swapAll('/assets/banks/', '/early-access/banks/');
swapAll('/assets/img/', '/img/'); // the live site already serves the app icon there
swap('<link rel="modulepreload" href="/assets/waitlist-scene.js">', '<link rel="modulepreload" href="/early-access/scene.js">');
swap('<link rel="modulepreload" href="/assets/phone-countries.js">', '<link rel="modulepreload" href="/early-access/phone.js">');
swap('<script type="module" src="/assets/waitlist.js"></script>', '<script type="module" src="/early-access/page.js"></script>');
swap('    .note { margin-top: 8px;', '    a.btn-primary { text-decoration: none; }\n    .note { margin-top: 8px;');

// The form stays (country code + number, checked in page.js) but submits to the
// Payment Link, so it still reaches Stripe if the script fails; no "confirming" line.
swap('<form id="join" novalidate>', `<form id="join" novalidate action="${link}" method="get">`);
swap(`<p class="fine" id="fine">Secure payment by Stripe. Full refund within 14 days, or if Stash doesn't launch. <a href="#terms">Terms</a> · <a href="https://stashai.co.uk/privacy">Privacy</a></p>`,
  `<p class="fine" id="fine">Secure payment by Stripe, charged in pounds (GBP). One-time payment: it doesn't start a subscription. Full refund within 14 days, or if Stash doesn't launch. <a href="#terms">Terms</a> · <a href="/privacy">Privacy</a></p>`);
swap('<p class="note confirming" id="confirming" role="status" hidden>Confirming your payment…</p>', '');
swap(`<p class="joined-place" id="joined-title" tabindex="-1">You're in. <span id="joined-number"></span></p>`,
  `<p class="joined-place" id="joined-title" tabindex="-1">You're <span>in.</span></p>`);

for (const leftover of ['/api/', '/assets/', 'id="confirming"', 'joined-number']) {
  if (html.includes(leftover)) throw new Error(`static page still mentions ${leftover}`);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);
copyFileSync(join(root, 'web', 'early-access.js'), join(out, 'page.js'));
copyFileSync(join(root, 'web', 'phone-countries.js'), join(out, 'phone.js'));
copyFileSync(join(root, 'web', 'waitlist-scene.js'), join(out, 'scene.js'));
cpSync(join(root, 'web', 'vendor'), join(out, 'vendor'), { recursive: true }); // three.js r170, MIT
cpSync(join(root, 'web', 'banks'), join(out, 'banks'), { recursive: true }); // bank logos for the looping strip
console.log(`wrote ${out}/{index.html,page.js,phone.js,scene.js,vendor/,banks/} with ${link}`);
