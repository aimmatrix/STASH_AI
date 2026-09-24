/**
 * bank_connections is read-only to clients (migration 20260827120000). That
 * audit checked for client writes one line at a time and missed
 * `.from('bank_connections')` with `.delete()` on the next line, so two buttons
 * failed with "permission denied" for a month (fixed 2026-09-24). This scan
 * crosses lines. Account writes refreshing the dashboard are guarded in
 * dashboardWritersInvalidate.test.ts.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(__dirname, '..');

function sourceFiles(dir: string): string[] {
    return readdirSync(dir).flatMap(name => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sourceFiles(path);
        return /\.tsx?$/.test(name) ? [path] : [];
    });
}

const FILES = ['app', 'components', 'hooks', 'lib', 'context']
    .flatMap(dir => sourceFiles(join(ROOT, dir)))
    .map(path => ({ file: relative(ROOT, path), text: readFileSync(path, 'utf8') }));

/** file → how many client writes it may keep, and why. Anything else fails. */
const KNOWN_CONNECTION_WRITES: Record<string, { count: number; reason: string }> = {
    'app/connected-accounts.tsx': {
        count: 1,
        reason: 'Enable Banking "Disconnect" still deletes the row client-side and always fails: it needs a server route (edge function or SECURITY DEFINER RPC).',
    },
};

it('no client code writes bank_connections', () => {
    const writes = /from\(\s*['"]bank_connections['"]\s*\)\s*\.\s*(delete|update|insert|upsert)\b/g;
    const unexpected = FILES.flatMap(({ file, text }) => {
        const count = [...text.matchAll(writes)].length;
        return count > (KNOWN_CONNECTION_WRITES[file]?.count ?? 0) ? [`${file}: ${count}`] : [];
    });
    expect(unexpected).toEqual([]);
});

it('the allowance for known writes is still needed', () => {
    const writes = /from\(\s*['"]bank_connections['"]\s*\)\s*\.\s*(delete|update|insert|upsert)\b/g;
    for (const [file, known] of Object.entries(KNOWN_CONNECTION_WRITES)) {
        const text = FILES.find(f => f.file === file)?.text ?? '';
        expect({ file, count: [...text.matchAll(writes)].length }).toEqual({ file, count: known.count });
    }
});
