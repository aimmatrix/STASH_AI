// npm run metrics
// Prints activation and the week-2 reply rate from the stored analytics events (src/metrics.ts). Reads the database read-only,
// with no key and no lock, so it is safe while the server runs. It reads events only (never a user record). DATA_DB (from .env) is
// the database; the default is data/stash.sqlite. Optional first argument: a database path.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { metricsReport } from '../src/metricsReport';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const source = process.argv[2] || process.env.DATA_DB?.trim() || join(ROOT, 'data', 'stash.sqlite');
if (!existsSync(source)) {
  console.error(`There is no database at ${source}.`);
  process.exit(1);
}
try {
  console.log(metricsReport(source));
} catch (e) {
  console.error(e instanceof Error ? e.message : 'The metrics could not be worked out.');
  process.exit(1);
}
