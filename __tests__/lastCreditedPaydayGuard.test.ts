/**
 * Guard: profiles.last_credited_payday (migration 20260929180000, may not be
 * applied when the app ships) is NEVER part of a primary profile select list.
 *
 * Why: hooks/useDashboardData.ts and lib/safeToSpendInputs.ts fall back to a
 * degraded profile select (no pay_day / next_payday / working_days_only) when the
 * full select errors. A missing column errors the full select, so ONE extra
 * column on a pre-migration database would degrade every user's pay cycle. The
 * column is read only through lib/lastCreditedPayday.ts (a separate, error-
 * tolerant `select('last_credited_payday')`), or the edge function's own copy.
 *
 * Source-scan test: comments are stripped, every `.select('<literal>')` argument
 * naming the column must be exactly the bare column.
 */
import fs from 'fs';
import path from 'path';

import { STS_PROFILE_COLUMNS } from '../lib/safeToSpendInputs';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(),
}));

const ROOT = path.join(__dirname, '..');
const SCAN_DIRS = ['app', 'components', 'lib', 'hooks', 'context', 'services', 'utils'];

/** Files that legitimately name the column in a select, and why. */
const ALLOWLIST: Record<string, string> = {
    'lib/paydayTrigger.ts':
        'the income processor is the WRITER: its reads go through CREDITED_MARKER_COLUMN with its own '
        + 'missing-column retry (markerSupported / fetchStoredPaydayState), not a shared degraded fallback',
};

function walk(dir: string, out: string[] = []): string[] {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
            walk(full, out);
        } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
            out.push(full);
        }
    }
    return out;
}

function stripComments(src: string): string {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join('/');
const read = (f: string) => stripComments(fs.readFileSync(path.join(ROOT, f), 'utf8'));

/** Every string-literal argument of `.select(...)` that names the column. */
function selectsNamingColumn(src: string): string[] {
    const found: string[] = [];
    const re = /\.select\(\s*(['"`])([\s\S]*?)\1/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
        if (/last_credited_payday/.test(m[2])) found.push(m[2].trim());
    }
    return found;
}

describe('last_credited_payday is never in a primary profile select list', () => {
    const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)));

    it('scans a non-trivial surface', () => {
        expect(files.length).toBeGreaterThan(50);
    });

    it('STS_PROFILE_COLUMNS does not name it', () => {
        expect(STS_PROFILE_COLUMNS).not.toMatch(/last_credited_payday/);
    });

    it('every select naming it in app/ lib/ hooks/ components/ is the bare, separate read', () => {
        const offenders: string[] = [];
        for (const file of files) {
            const r = rel(file);
            if (r in ALLOWLIST) continue;
            for (const arg of selectsNamingColumn(stripComments(fs.readFileSync(file, 'utf8')))) {
                if (arg !== 'last_credited_payday') offenders.push(`${r}: select('${arg.slice(0, 80)}')`);
            }
        }
        // Read it through lib/lastCreditedPayday.ts (fetchLastCreditedPayday) instead.
        expect(offenders).toEqual([]);
    });

    it('the allowlist only names files that exist', () => {
        for (const entry of Object.keys(ALLOWLIST)) expect(fs.existsSync(path.join(ROOT, entry))).toBe(true);
    });

    it('the shared helper reads it as its own tiny, error-tolerant select', () => {
        const src = read('lib/lastCreditedPayday.ts');
        expect(selectsNamingColumn(src)).toEqual(['last_credited_payday']);
        expect(src).toMatch(/\.maybeSingle\(\)/);
        expect(src).toMatch(/catch\s*\{\s*return null/);
    });

    it.each([
        'hooks/useDashboardData.ts',
        'lib/safeToSpendInputs.ts',
        'app/(tabs)/calendar.tsx',
        'app/assistant/[id].tsx',
    ])('%s gets the marker via fetchLastCreditedPayday, and merges it with withLastCreditedPayday', (file) => {
        const src = read(file);
        expect(src).toMatch(/\bfetchLastCreditedPayday\(/);
        expect(src).toMatch(/\bwithLastCreditedPayday\(/);
    });

    it('the edge function reads it with its own select and never in the main profile select', () => {
        const src = read('supabase/functions/cashflow-summary/index.ts');
        const selects = selectsNamingColumn(src);
        expect(selects).toEqual(['last_credited_payday']);
        // ...and a failed read is swallowed, never a 500.
        expect(src).toMatch(/async function readLastCreditedPayday[\s\S]*?catch\s*\{\s*return null/);
    });
});
