// Lists everyone who paid for early access, from Stripe (read-only).
//
//   npx tsx scripts/early-access-buyers.ts            # summary + data/early-access-buyers.csv
//
// Needs STRIPE_SECRET_KEY in .env (a restricted, read-only key is enough).
// The CSV holds names, numbers and emails: it lands in data/, which is gitignored.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listBuyers, summarise, toCsv } from '../src/server/earlyAccessBuyers';

const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error('Add STRIPE_SECRET_KEY to stash-assistant/.env (a restricted read-only key is enough).');
  process.exit(1);
}

const buyers = await listBuyers(key);
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'early-access-buyers.csv');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, toCsv(buyers));
console.log(summarise(buyers));
console.log(`Written to ${out}`);
