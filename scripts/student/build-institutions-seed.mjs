// Prints the seed rows for public.student_institutions from the MIT-licensed
// Hipo university-domains list, restricted to the suffixes the app accepts
// (.ac.uk and .edu). Re-run and paste into a new migration to refresh.
//   node scripts/student/build-institutions-seed.mjs [path-to-world_universities_and_domains.json]
import { readFile } from 'node:fs/promises';
const SOURCE = 'https://raw.githubusercontent.com/Hipo/university-domains-list/master/world_universities_and_domains.json';
const ACCEPTED = /\.(ac\.uk|edu)$/;
const raw = process.argv[2] ? await readFile(process.argv[2], 'utf8') : await (await fetch(SOURCE)).text();
const rows = new Map();
for (const uni of JSON.parse(raw)) {
  for (const domain of uni.domains) {
    const d = domain.toLowerCase().trim();
    if (!ACCEPTED.test(d) || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d) || rows.has(d)) continue;
    rows.set(d, [uni.name.trim().slice(0, 120), String(uni.alpha_two_code || 'XX').slice(0, 2).toUpperCase()]);
  }
}
const q = s => `'${s.replace(/'/g, "''")}'`;
const values = [...rows].sort(([x], [y]) => x < y ? -1 : 1).map(([d, [n, c]]) => `(${q(d)},${q(n)},${q(c)})`);
process.stdout.write(`insert into public.student_institutions(domain, name, country) values\n${values.join(',\n')}\non conflict (domain) do nothing;\n`);
process.stderr.write(`${values.length} rows\n`);
