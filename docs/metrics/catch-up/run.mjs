#!/usr/bin/env node
/**
 * Read-only HogQL runner for the catch-up readout (docs/metrics/catch-up/README.md).
 *
 *   node docs/metrics/catch-up/run.mjs queries/10_firstuse_funnel_catchup.hogql \
 *        --ids-file /tmp/real_ids.txt --from 2026-11-04 --to 2026-12-02
 *
 * - POSTs ONE HogQL SELECT to /api/projects/156279/query/ (PostHog EU). It refuses anything that is not a
 *   SELECT/WITH, and it never calls an insight, dashboard or any other write endpoint.
 * - The key is read from POSTHOG_PERSONAL_API_KEY (environment first, then .env at the repo root, or --env-file)
 *   and is never printed.
 * - {{REAL_ACCOUNT_IDS}} = the quoted, comma-separated user ids from --ids-file (made by queries/00_population_ids.sql;
 *   keep that file outside the repo: it is a list of real people). {{FROM}} / {{TO}} = UTC dates (default: last 28 days).
 * - Prints {columns, results} as JSON. Aggregates only: the queries never select a person, id, email or event body.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'));
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
if (!file) {
  console.error('usage: run.mjs <query.hogql> [--ids-file f] [--from YYYY-MM-DD] [--to YYYY-MM-DD] [--env-file .env]');
  process.exit(2);
}

function readKey() {
  if (process.env.POSTHOG_PERSONAL_API_KEY) return process.env.POSTHOG_PERSONAL_API_KEY;
  const envFile = opt('env-file') ?? path.join(process.cwd(), '.env');
  try {
    const m = fs.readFileSync(envFile, 'utf8').match(/^POSTHOG_PERSONAL_API_KEY=(.*)$/m);
    return m ? m[1].trim().replace(/^["']|["']$/g, '') : '';
  } catch {
    return '';
  }
}

const day = (d) => d.toISOString().slice(0, 10);
const to = opt('to') ?? day(new Date());
const from = opt('from') ?? day(new Date(Date.now() - 28 * 86_400_000));
for (const d of [from, to]) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    console.error(`bad date: ${d}`);
    process.exit(2);
  }
}

let sql = fs.readFileSync(file, 'utf8').replaceAll('{{FROM}}', from).replaceAll('{{TO}}', to);
if (sql.includes('{{REAL_ACCOUNT_IDS}}')) {
  const idsFile = opt('ids-file');
  if (!idsFile) {
    console.error('this query needs --ids-file (run queries/00_population_ids.sql first)');
    process.exit(2);
  }
  const ids = fs.readFileSync(idsFile, 'utf8').split(/[\s,']+/).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  if (ids.length === 0) {
    console.error('no valid ids in --ids-file');
    process.exit(2);
  }
  sql = sql.replaceAll('{{REAL_ACCOUNT_IDS}}', ids.map((x) => `'${x}'`).join(','));
}
const stripped = sql.replace(/--[^\n]*/g, '').trim();
if (!/^(select|with)\b/i.test(stripped) || /\b(insert|update|delete|drop|alter|create|truncate)\b/i.test(stripped.replace(/'[^']*'/g, ''))) {
  console.error('refusing: only a single read-only SELECT/WITH is allowed');
  process.exit(2);
}

const key = readKey();
if (!key) {
  console.error('no POSTHOG_PERSONAL_API_KEY (environment or .env)');
  process.exit(2);
}
const res = await fetch('https://eu.posthog.com/api/projects/156279/query/', {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: { kind: 'HogQLQuery', query: stripped } }),
});
const text = await res.text();
if (!res.ok) {
  console.error(res.status, text.slice(0, 1500));
  process.exit(1);
}
const json = JSON.parse(text);
console.log(JSON.stringify({ columns: json.columns, results: json.results, from, to }));
