// payer-report: classify every account with a Pro signal as paid / trial /
// promotional-or-gifted / sandbox / expired-but-still-flagged / unexplained and
// print counts + normalised MRR. Read-only; reads files, prints, writes nothing.
//
//   node scripts/ops/payer-report.ts <payer-signals.json|.tsv> \
//        [--events payer-events.json] [--rc revenuecat-export.csv] [--rc-facts rc-reconcile.json] \
//        [--rc-mrr 25] [--rc-subs 4] [--fx USD=0.74 --fx NGN=0.00056] [--json] [--now 2026-10-10]
//
// <payer-signals>: output of scripts/ops/sql/payer-signals.sql saved as JSON (array
//   of rows, or {"rows": [...]}), or the data pack's profiles-pro-signals.tsv.
// --events:  output of scripts/ops/sql/payer-events.sql (optional; needs the ledger migration).
// --rc:      the owner's RevenueCat customer/transactions CSV export (optional; strongest evidence).
//            Our user ids in it are hashed here, never printed.
// --rc-facts: output of scripts/ops/rc-reconcile.ts (a live production-aware RevenueCat lookup per
//            account; already hashed). Use instead of, or on top of, --rc.
// Node 22+ runs this file directly (type stripping). Same classification code as
// __tests__/payerReport.test.ts.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  buildReport, DEFAULT_FX_TO_GBP, normaliseRow, parseRevenueCatCsv, renderReport,
  type RevenueCatFacts, type SignalRow, type WebhookFacts,
} from './lib/payerClassification.ts';

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const all = (name: string): string[] => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const input = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && !['--json'].includes(args[i - 1])));

if (!input) {
  console.error('usage: node scripts/ops/payer-report.ts <payer-signals.json|.tsv> [--events f.json] [--rc export.csv] [--rc-facts f.json] [--rc-mrr N] [--rc-subs N] [--fx CCY=rate] [--json]');
  process.exit(2);
}

function readRows(path: string): Record<string, unknown>[] {
  const text = readFileSync(path, 'utf8');
  if (path.endsWith('.tsv')) {
    const [header, ...lines] = text.split(/\r?\n/).filter((l) => l.trim());
    const cols = header.split('\t');
    return lines.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v])));
  }
  const parsed = JSON.parse(text);
  const rows = Array.isArray(parsed) ? parsed : parsed.rows;
  if (!Array.isArray(rows)) throw new Error(`${path}: expected a JSON array of rows or {"rows": [...]}`);
  return rows;
}

const hash = (id: string) => createHash('md5').update(id).digest('hex').slice(0, 10);
const fx: Record<string, number> = { ...DEFAULT_FX_TO_GBP };
for (const pair of all('--fx')) {
  const [ccy, rate] = pair.split('=');
  if (!ccy || !Number.isFinite(Number(rate))) throw new Error(`--fx expects CCY=rate, got ${pair}`);
  fx[ccy.toUpperCase()] = Number(rate);
}

const rows: SignalRow[] = readRows(input).map(normaliseRow);
const eventsPath = flag('--events');
const rcPath = flag('--rc');
const webhook: WebhookFacts[] | undefined = eventsPath
  ? readRows(eventsPath).map((r) => ({
    uid: String(r.uid),
    production_events: Number(r.production_events ?? 0),
    sandbox_events: Number(r.sandbox_events ?? 0),
    last_event_type: (r.last_event_type as string | null) ?? null,
    last_environment: (r.last_environment as string | null) ?? null,
    last_period_type: (r.last_period_type as string | null) ?? null,
    last_event_at: (r.last_event_at as string | null) ?? null,
    last_expiry_event_at: (r.last_expiry_event_at as string | null) ?? null,
    last_start_or_renewal_at: (r.last_start_or_renewal_at as string | null) ?? null,
  }))
  : undefined;
const rcFactsPath = flag('--rc-facts');
const revenuecat = rcPath || rcFactsPath
  ? [
    ...(rcPath ? parseRevenueCatCsv(readFileSync(rcPath, 'utf8'), hash) : []),
    ...(rcFactsPath ? (readRows(rcFactsPath) as unknown as RevenueCatFacts[]) : []),
  ]
  : undefined;
const nowArg = flag('--now');

const report = buildReport(rows, {
  fx,
  webhook,
  revenuecat,
  now: nowArg ? Date.parse(nowArg) : Date.now(),
  rcMrrGbp: flag('--rc-mrr') ? Number(flag('--rc-mrr')) : null,
  rcActiveSubscriptions: flag('--rc-subs') ? Number(flag('--rc-subs')) : null,
});
console.log(args.includes('--json') ? JSON.stringify(report, null, 2) : renderReport(report));
