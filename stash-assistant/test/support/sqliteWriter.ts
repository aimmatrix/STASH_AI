// Child process for the kill-mid-write test (test/sqliteStore.spec.ts): writes users in a tight loop and reports each
// one on stdout (fs.writeSync, so the line is out before the next write starts) ONLY AFTER store.put has returned.
// The parent SIGKILLs it at a random point. Usage: node --import tsx sqliteWriter.ts <db> <first index>
//
// LOCK MODE (node --import tsx sqliteWriter.ts <db> lock <hold ms | forever>): prints "ready", waits for a line on stdin, then tries to
// open the store and prints "opened" or "refused"; when it opened it holds the store for <hold ms> (or until killed) and closes it.
import { writeSync } from 'node:fs';
import { createSqliteStore } from '../../src/store/sqlite';
import { newUserState } from '../../src/store/store';

const [file, first, holdArg] = process.argv.slice(2);
if (first === 'lock') {
  writeSync(1, 'ready\n');
  process.stdin.once('data', () => {
    let held: ReturnType<typeof createSqliteStore> | undefined;
    try { held = createSqliteStore({ file, env: process.env as Record<string, string | undefined> }); } catch { /* refused */ }
    writeSync(1, held ? 'opened\n' : 'refused\n');
    if (!held) process.exit(0);
    if (holdArg !== 'forever') setTimeout(() => { held!.close(); process.exit(0); }, Number(holdArg));
  });
  await new Promise(() => {}); // the stdin handler decides when this process ends
}
const store = createSqliteStore({ file, env: process.env as Record<string, string | undefined> });
writeSync(1, 'ready\n');
for (let i = Number(first); i < 1_000_000; i += 1) {
  const u = newUserState({
    userId: `u_k${i}`, name: `Kill ${i}`, phone: `+4477009${String(i).padStart(5, '0')}`, personaId: 'sam', tz: 'Europe/London',
    dailyReminders: false, paused: false, consentAt: '2026-11-09T09:00:00.000Z', joinedAt: '2026-11-09T09:00:00.000Z',
  }, Array.from({ length: 40 }, (_, k) => ({ id: `t${i}_${k}`, date: '2026-11-08', amount: -(k + 1) * 100, description: `SHOP ${i} ${k}`, type: 'card' as const })));
  u.outbox.push({ id: `m${i}`, userId: u.profile.userId, kind: 'reply', text: `Hello number ${i}`, at: '2026-11-09T09:00:00.000Z' });
  store.put(u);
  if (i % 5 === 0) store.setMeta({ clockIso: new Date(Date.UTC(2026, 10, 10) + i * 1000).toISOString() }); // i, as seconds
  writeSync(1, `${i}\n`);
}
