// Lists everyone who paid for early access, from Stripe (read-only).
//
//   npx tsx scripts/early-access-buyers.ts            # summary + data/early-access-buyers.csv
//
// Needs STRIPE_SECRET_KEY in .env (a restricted, read-only key is enough).
// The CSV holds names, numbers and emails: it lands in data/, which is gitignored (or in EARLY_ACCESS_BUYERS_FILE when that is set,
// the same file the server reads founders from).
//
// The running server now does this by itself (src/server/foundersRefresh.ts: at start and about every ten minutes, when it has
// STRIPE_SECRET_KEY). This script is still the way to do it by hand, and the only one that writes an EMPTY list over a list that has
// buyers (the server keeps the last good list when Stripe answers with none).
import { listBuyers, summarise, toCsv } from '../src/server/earlyAccessBuyers';
import { buyersFile, writeBuyersFile } from '../src/server/foundersRefresh';

const key = process.env.STRIPE_SECRET_KEY?.trim();
if (!key) {
  console.error('Add STRIPE_SECRET_KEY to stash-assistant/.env (a restricted read-only key is enough).');
  process.exit(1);
}

const buyers = await listBuyers(key);
const out = buyersFile(process.env);
writeBuyersFile(out, toCsv(buyers)); // a temp file, then a rename: the server never reads half a list
console.log(summarise(buyers));
console.log(`Written to ${out}`);
