// Is it safe to set student_pricing_settings.enabled = true?
//
// The flag alone does nothing. It only stops the client FILTERING student
// packages out (lib/subscription.ts getCurrentOffering) — it never adds them in.
// So the packages must already be in the offering the app actually selects, and
// they must be priced in a way that returns to full price on renewal.
//
//   node scripts/student/check-student-pricing-ready.mjs
//
// Read-only. Prints the enable SQL only when every machine-checkable gate is green.
// Needs EXPO_PUBLIC_REVENUECAT_IOS_KEY (from .env) — no secrets, no writes.
import { readFile } from 'node:fs/promises';

const STUDENT = /student/i;
// The base auto-renewing products. A student package pointing at one of these is a
// promotional/introductory offer that reverts to the base price — the safe shape.
const BASE_PRODUCTS = ['stash_ai_pro_monthly', 'stash_ai_pro_yearly'];

const key = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY
  ?? (await readFile(new URL('../../.env', import.meta.url), 'utf8'))
    .match(/^EXPO_PUBLIC_REVENUECAT_IOS_KEY=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, '');
if (!key) { console.error('No EXPO_PUBLIC_REVENUECAT_IOS_KEY in env or .env'); process.exit(2); }

const res = await fetch(`https://api.revenuecat.com/v1/subscribers/stash_pricing_readiness_probe/offerings`, {
  headers: { Authorization: `Bearer ${key}`, 'X-Platform': 'ios' },
  signal: AbortSignal.timeout(20000),
});
if (!res.ok) { console.error(`RevenueCat returned ${res.status}`); process.exit(2); }
const { offerings, current_offering_id: currentId } = await res.json();
const byId = Object.fromEntries(offerings.map(o => [o.identifier, o]));

// Mirror getCurrentOffering(): a non-empty `lifetime` offering wins, else the current one.
const selected = byId.lifetime?.packages?.length ? byId.lifetime : byId[currentId];
const studentPkgs = (selected?.packages ?? []).filter(p => STUDENT.test(p.identifier) || STUDENT.test(p.platform_product_identifier));
const strandedIn = offerings
  .filter(o => o.identifier !== selected?.identifier && o.packages.some(p => STUDENT.test(p.identifier)))
  .map(o => o.identifier);

const failures = [];
if (!selected) failures.push('RevenueCat has no offering the app would select.');
if (!studentPkgs.length) {
  failures.push(`The offering the app selects (${selected?.identifier}) has no student package, so enabling the flag shows nothing.`
    + (strandedIn.length ? ` Student packages are stranded in: ${strandedIn.join(', ')}.` : ''));
}
const separateSkus = studentPkgs.filter(p => !BASE_PRODUCTS.includes(p.platform_product_identifier));
if (separateSkus.length) {
  failures.push('Student packages are standalone SKUs, not offers on a base product: '
    + `${separateSkus.map(p => p.platform_product_identifier).join(', ')}. `
    + 'A standalone cheap SKU renews at that price forever — the app cannot reprice a live subscription, '
    + 'and hiding the product after September does not change an existing renewal. '
    + 'Use a time-limited offer on the base product, or confirm in App Store Connect that these carry one.');
}

console.log(`app selects offering : ${selected?.identifier ?? '(none)'}${selected?.identifier === 'lifetime' ? '  (lifetime wins while it has packages)' : ''}`);
console.log(`student packages here: ${studentPkgs.map(p => p.platform_product_identifier).join(', ') || 'none'}`);
if (strandedIn.length) console.log(`stranded elsewhere in : ${strandedIn.join(', ')}`);

if (failures.length) {
  console.log(`\nNOT READY — do not enable student pricing:\n${failures.map(f => `  - ${f}`).join('\n')}`);
  process.exit(1);
}
console.log('\nREADY. Confirm in App Store Connect that the student price is time-limited and reverts on renewal, then run:');
console.log("\n  update public.student_pricing_settings set enabled = true where id = true;\n");
