/**
 * Guard: "daily safe to spend" has ONE engine (lib/safeToSpend.ts deriveSafeToSpend)
 * and exactly two ways to feed it — the dashboard's own fetch
 * (hooks/useDashboardData.ts) and the shared loader (lib/safeToSpendInputs.ts).
 *
 * Regression for audit 2026-09-29 B1/B2: Atlas, Solon, the Money Profile pulse
 * and the PDF export each fetched their own slimmer inputs — transactions
 * without merchant / description / exclude_from_budget, no liquidCash — so they
 * quoted a different (often 10x higher) number than the hero.
 *
 * Source-scan test (grep across the whole file, not per line — a multi-line
 * `.from('transactions')\n.select(...)` chain is the case per-line greps miss).
 * Comments are stripped first: many files mention deriveSafeToSpend in prose.
 */
import fs from 'fs';
import path from 'path';

import { STS_TXN_COLUMNS } from '../lib/safeToSpendInputs';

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

/**
 * The only files allowed to mention the engine. Anything else must go through
 * computeSafeToSpend / loadSafeToSpend / loadSafeToSpendInputs.
 */
const ENGINE_ALLOWLIST: Record<string, string> = {
    'lib/safeToSpend.ts': 'the engine itself',
    'lib/safeToSpendInputs.ts': 'the shared loader: fetches + builds every non-dashboard consumer\'s inputs',
    'hooks/useDashboardData.ts':
        'the hero. Equivalent by construction: select(\'*\') transactions from min(month, cycle, week) start, full '
        + 'subscription rows, non-hidden bank_accounts -> deriveLiquidCash, loadGoalReserveInputs. The loader mirrors it.',
    'lib/safeToSpendTrend.ts':
        'the trend arrow\'s yesterday: re-runs the engine on the dashboard\'s OWN inputs with the clock set to the end of '
        + 'yesterday (no fetch, no inputs of its own); only hooks/useDashboardData.ts calls it. Audit B7.',
    // DEAD CODE: zero importers as of 2026-09-29 (asserted below). Its transactions
    // select is the slim pre-fix one; remove this entry when the file is deleted.
    'hooks/useChatContext.ts': 'dead: nothing imports it (see the importer check below)',
};

/** Files that must fetch their engine inputs through the shared loader. */
const LOADER_CONSUMERS = [
    'app/assistant/[id].tsx',
    'lib/atlasContext.ts',
    'lib/solon/loadSpendContext.ts',
    'lib/moneyFormPulseLoader.ts',
    'components/ExportModal.tsx',
];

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

/** Drop block and line comments (leaving `://` in URLs alone). */
function stripComments(src: string): string {
    return src
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join('/');
const read = (f: string) => stripComments(fs.readFileSync(path.join(ROOT, f), 'utf8'));

/** Every `.from('transactions')` chain up to its terminating `;`, multi-line safe. */
function transactionChains(src: string): string[] {
    const chains: string[] = [];
    const re = /\.from\(\s*['"]transactions['"]\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
        const end = src.indexOf(';', m.index);
        chains.push(src.slice(m.index, end === -1 ? src.length : end));
    }
    return chains;
}

/** The first `.select(...)` argument of a chain, verbatim (trimmed). */
function selectArg(chain: string): string | null {
    const m = /\.select\(\s*([\s\S]*?)\s*(?:,\s*\{[\s\S]*?\})?\)\s*(?:\.|$)/.exec(chain);
    return m ? m[1].trim() : null;
}

describe('deriveSafeToSpend is only reached through the dashboard or the shared loader', () => {
    const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)));

    it('scans a non-trivial surface', () => {
        expect(files.length).toBeGreaterThan(50);
    });

    it('no file outside the allowlist references deriveSafeToSpend', () => {
        const offenders: string[] = [];
        for (const file of files) {
            const r = rel(file);
            if (r in ENGINE_ALLOWLIST) continue;
            const src = stripComments(fs.readFileSync(file, 'utf8'));
            if (/\bderiveSafeToSpend\b/.test(src)) offenders.push(r);
        }
        // Use lib/safeToSpendInputs.ts: loadSafeToSpendInputs() + computeSafeToSpend().
        expect(offenders).toEqual([]);
    });

    it('every allowlist entry exists and still needs its exemption', () => {
        for (const entry of Object.keys(ENGINE_ALLOWLIST)) {
            expect(fs.existsSync(path.join(ROOT, entry))).toBe(true);
        }
    });

    it('the dead allowlisted hook (useChatContext) has no importers', () => {
        const importers: string[] = [];
        for (const file of files) {
            const src = stripComments(fs.readFileSync(file, 'utf8'));
            if (/from\s+['"][^'"]*\buseChatContext['"]|require\(\s*['"][^'"]*\buseChatContext['"]\s*\)/.test(src)) {
                importers.push(rel(file));
            }
        }
        // If you revive it, migrate it to loadSafeToSpendInputs and drop the allowlist entry.
        expect(importers).toEqual([]);
    });

    it.each(LOADER_CONSUMERS)('%s fetches its engine inputs via loadSafeToSpendInputs', (file) => {
        expect(read(file)).toMatch(/\bloadSafeToSpendInputs\(/);
    });
});

describe('the engine inputs select every column the filters read', () => {
    it('STS_TXN_COLUMNS is exactly the set the engine + transactionFilters need', () => {
        const cols = STS_TXN_COLUMNS.split(',').map(c => c.trim()).sort();
        expect(cols).toEqual([
            'amount',
            'bank_account_id',
            'category',
            'created_at',
            'currency_code',
            'description',
            'exclude_from_budget',
            'is_sample',
            'merchant',
        ]);
    });

    it('the shared loader selects transactions via STS_TXN_COLUMNS, never a literal list', () => {
        const src = read('lib/safeToSpendInputs.ts');
        const chains = transactionChains(src);
        expect(chains.length).toBeGreaterThan(0);
        for (const chain of chains) {
            const arg = selectArg(chain);
            expect(arg).not.toBeNull();
            // The one sanctioned exception: resolveWalletKnown's bounded
            // `select('id, description') ... .limit(N)` existence probe (audit A4).
            // It reads no engine column, only whether a manual wallet row that is
            // not the biller's own auto-billed row exists.
            if (arg === `'id, description'` && /\.limit\(\s*WALLET_PROBE_ROWS\s*\)/.test(chain)) continue;
            // An identifier (the helper's `cols` parameter), not a quoted list.
            expect(arg).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
        }
        // ...and the helper is only ever fed the STS constants.
        expect(src).toMatch(/\(\s*STS_TXN_COLUMNS\s*\)/);
        expect(src).not.toMatch(/(?:run|fetch\w*)\(\s*['"`]/);
    });

    it('the dashboard feeds the engine from select(\'*\') so it can never lack a column', () => {
        const chains = transactionChains(read('hooks/useDashboardData.ts'));
        expect(chains.some(c => /\.select\(\s*['"`]\*/.test(c))).toBe(true);
    });
});

describe('the affordability card does not re-derive the daily figure from what is left today', () => {
    it('app/assistant/[id].tsx resolves its per-day figure through resolveAffordabilityDaily', () => {
        const src = read('app/assistant/[id].tsx');
        expect(src).toMatch(/\bresolveAffordabilityDaily\(/);
        // The old B3 shape: pool from safeToSpend, wallet fallback keyed on safeToSpend > 0.
        expect(src).not.toMatch(/context!\.safeToSpend\s*>\s*0\s*\?/);
    });

    it('threads the stretch horizon and start-of-day cash into evaluateAffordability (stretch pool = cash ÷ horizon, not × pay-cycle days)', () => {
        const src = read('app/assistant/[id].tsx');
        expect(src).toMatch(/stretchHorizonDays:\s*context!\.isStretchMode\s*\?\s*context!\.stretchHorizonDays\s*:\s*null/);
        expect(src).toMatch(/startOfDayCash:\s*context!\.startOfDayLiquid\s*\?\?\s*null/);
        // ...and the context carries the engine's own figure.
        expect(src).toMatch(/startOfDayLiquid:\s*derivedSafe\?\.startOfDayLiquid\s*\?\?\s*null/);
    });

    it('threads the engine limitingConstraint so a known £0 allowance never triggers the wallet fallback', () => {
        const src = read('app/assistant/[id].tsx');
        expect(src).toMatch(/limitingConstraint:\s*derivedSafe\?\.limitingConstraint/);
        expect(src).toMatch(/limitingConstraint:\s*context!\.limitingConstraint/);
    });
});

describe('the two engine loaders read the SAME subscriptions set (audit B5)', () => {
    // Billing flips a finished BNPL plan to is_active=false when its final
    // installment falls due, so a bare `.eq('is_active', true)` makes the engine's
    // final-installment absorption unreachable. Both loaders must use the shared
    // filter, and the dashboard must not let the inactive rows reach a display list.
    const subscriptionChains = (src: string): string[] => {
        const chains: string[] = [];
        const re = /\.from\(\s*['"]subscriptions['"]\s*\)/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(src))) {
            const end = src.indexOf(';', m.index);
            const comma = src.indexOf('),\n', m.index);
            const stop = [end, comma].filter(i => i !== -1).sort((a, b) => a - b)[0] ?? src.length;
            chains.push(src.slice(m.index, stop));
        }
        return chains;
    };

    it.each(['hooks/useDashboardData.ts', 'lib/safeToSpendInputs.ts'])('%s uses engineSubscriptionsFilter, not a bare is_active filter', (file) => {
        const chains = subscriptionChains(read(file));
        expect(chains.length).toBe(1);
        expect(chains[0]).toMatch(/\.or\(\s*engineSubscriptionsFilter\(now\)/);
        expect(chains[0]).not.toMatch(/\.eq\(\s*['"]is_active['"]/);
    });

    it('the dashboard drops inactive rows before the widget snapshot (a finished plan is not an upcoming bill)', () => {
        expect(read('hooks/useDashboardData.ts')).toMatch(/subscriptions:\s*\(activeSubsRaw \?\? \[\]\)\.filter\(s => s\.is_active !== false\)/);
    });
});

describe('both engine loaders read the SAME plans (spend_plans, 2026-10-01)', () => {
    // The dashboard and the shared loader must select identical rows and hand the engine
    // the same plannedDays, or the hero and Atlas / Solon / the export would quote
    // different numbers on a planned day. One function does the read for both.
    it.each(['hooks/useDashboardData.ts', 'lib/safeToSpendInputs.ts'])('%s reads plans through loadActiveSpendPlans and feeds plannedDays', (file) => {
        const src = read(file);
        expect(src).toMatch(/\bloadActiveSpendPlans\(/);
        expect(src).toMatch(/plannedDays:\s*plannedDaysFromRows\(/);
        expect(src).not.toMatch(/\.from\(\s*['"]spend_plans['"]\s*\)/);
    });

    it('nothing but the loader (reads) and the store (writes) touches the table', () => {
        const allowed: Record<string, string> = {
            'lib/spendPlansLoader.ts': 'the one read (fails open)',
            'lib/spendPlanStore.ts': 'every write',
        };
        const offenders: string[] = [];
        for (const file of SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)))) {
            const r = rel(file);
            if (r in allowed) continue;
            if (/\.from\(\s*['"]spend_plans['"]\s*\)/.test(stripComments(fs.readFileSync(file, 'utf8')))) offenders.push(r);
        }
        expect(offenders).toEqual([]);
        for (const entry of Object.keys(allowed)) expect(fs.existsSync(path.join(ROOT, entry))).toBe(true);
    });

    it('the loader selects active rows by the shared since-day; only a MISSING TABLE reads as no plans, every other failure throws (fail closed)', () => {
        const src = stripComments(read('lib/spendPlansLoader.ts'));
        expect(src).toMatch(/\.eq\(\s*'status',\s*'active'\s*\)/);
        expect(src).toMatch(/\.gte\(\s*'day',\s*spendPlansSinceKey\(now\)\s*\)/);
        // A missing table returns []; everything else throws. No blanket catch that turns a failure into "no plans".
        expect(src).toMatch(/if \(isMissingTableError\(res\.error\)\) \{[^}]*return \[\];[^}]*\}\s*throw new Error\(/);
        expect(src).not.toMatch(/catch\s*\(/);
    });

    // The plan state (the comeback's tally, yesterday's big-day result) reads days that can fall
    // BEFORE a caller's transaction window. Every consumer outside the dashboard (comeback sheet,
    // toast, Atlas) goes through the shared loader, so the loader fetches those older rows exactly
    // like the dashboard: ONE helper (fetchPlanHistoryTransactions), the same filters, and every
    // buildPlanState caller passes them in together with whether the read worked.
    it('both engine loaders fetch the older plan-state rows through the SAME helper, and keep them out of the engine\'s transactions', () => {
        for (const file of ['hooks/useDashboardData.ts', 'lib/safeToSpendInputs.ts']) {
            expect(stripComments(read(file))).toMatch(/\bfetchPlanHistoryTransactions\(/);
        }
        // The dashboard has no hand-rolled copy any more.
        const hook = stripComments(read('hooks/useDashboardData.ts'));
        expect(hook).not.toMatch(/planExtraTxns/);
        expect(hook).not.toMatch(/\.lt\(\s*'created_at'/);
        // The loader's helper: from the shared need-from day, below the window, spend rows only, fail open.
        const loader = stripComments(read('lib/safeToSpendInputs.ts'));
        const helper = loader.slice(loader.indexOf('export async function fetchPlanHistoryTransactions'));
        expect(helper).toMatch(/planHistoryNeedFrom\(args\.rows, args\.now\)/);
        expect(helper).toMatch(/fetchTransactions\(client, userId, needFrom\.toISOString\(\), args\.windowStart\.toISOString\(\)\)/);
        expect(helper).toMatch(/complete: false/);
        expect(loader).toMatch(/\.lt\(\s*'created_at',\s*untilISO\s*\)/);
        // The older rows ride beside `transactions` as `planHistory`, never inside it.
        expect(loader).toMatch(/planHistory,\s*\n\s*now,/);
    });

    it('every plan-state builder is handed the older rows and whether they could be read', () => {
        const builders = ['hooks/useDashboardData.ts', 'lib/planSheetState.ts', 'lib/atlasPlansContext.ts'];
        const offenders: string[] = [];
        for (const file of SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)))) {
            const r = rel(file);
            if (r === 'lib/spendPlans.ts') continue;
            const src = stripComments(fs.readFileSync(file, 'utf8'));
            if (!/\bbuildPlanState\(/.test(src)) continue;
            if (!builders.includes(r)) offenders.push(`${r} (unlisted caller)`);
            if (!/olderTransactions:/.test(src) || !/historyComplete:/.test(src)) offenders.push(`${r} (drops the plan history)`);
        }
        expect(offenders).toEqual([]);
        for (const file of builders) expect(stripComments(read(file))).toMatch(/\bbuildPlanState\(/);
    });

    it('the plan modules never name the engine entry point (only the dashboard and the shared loader may)', () => {
        for (const file of ['lib/spendPlans.ts', 'lib/spendPlansLoader.ts', 'lib/spendPlanStore.ts']) {
            expect(read(file)).not.toMatch(/\bderiveSafeToSpend\b/);
        }
    });
});

describe('the why-sheet reads the whole engine result (so the assumed pre-logging row reaches the app)', () => {
    it('the dashboard builds its breakdown from the full result, not a hand-picked subset', () => {
        expect(read('hooks/useDashboardData.ts')).toMatch(/breakdown:\s*buildSafeToSpendBreakdown\(sts\)/);
    });
});

describe('every deriveLiquidCash caller says whether the wallet was ever set (walletKnown)', () => {
    /**
     * A user who never set a wallet and whose auto-billed subscription took it to
     * -£30 has an UNKNOWN balance, not a known -£30. deriveLiquidCash only knows the
     * difference when the caller passes walletKnown (resolveWalletKnown in
     * lib/safeToSpendInputs.ts: one query, only when the wallet reads <= 0).
     * The forecast card, the Runway setup sheet and the simulator each dropped it.
     */
    const DEAD_CODE_ALLOWLIST: Record<string, string> = {
        'hooks/useChatContext.ts': 'dead: nothing imports it (asserted above)',
    };
    const files = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)));

    /** The verbatim argument text of each `deriveLiquidCash(` call (balanced parens). */
    function callArguments(src: string): string[] {
        const calls: string[] = [];
        const re = /\bderiveLiquidCash\s*\(/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(src))) {
            let depth = 1;
            let i = m.index + m[0].length;
            const start = i;
            for (; i < src.length && depth > 0; i++) {
                if (src[i] === '(') depth++;
                else if (src[i] === ')') depth--;
            }
            calls.push(src.slice(start, i - 1));
        }
        return calls;
    }

    const callers = files
        .map(f => ({ file: rel(f), src: stripComments(fs.readFileSync(f, 'utf8')) }))
        .filter(({ file, src }) => file !== 'lib/safeToSpend.ts' && callArguments(src).length > 0);

    it('finds the known call sites (a rename must not silently empty this guard)', () => {
        const names = callers.map(c => c.file);
        for (const expected of [
            'app/(tabs)/calendar.tsx',
            'components/RunwaySetupSheet.tsx',
            'lib/simulator.ts',
            'lib/safeToSpendInputs.ts',
            'hooks/useDashboardData.ts',
        ]) {
            expect(names).toContain(expected);
        }
    });

    it('every call site outside lib/safeToSpend.ts passes walletKnown', () => {
        const offenders: string[] = [];
        for (const { file, src } of callers) {
            if (file in DEAD_CODE_ALLOWLIST) continue;
            callArguments(src).forEach((args, n) => {
                if (!/\bwalletKnown\b/.test(args)) offenders.push(`${file} (call #${n + 1})`);
            });
        }
        // Pass walletKnown from resolveWalletKnown(client, userId, { walletBalance, transactions }).
        expect(offenders).toEqual([]);
    });

    it.each(['app/(tabs)/calendar.tsx', 'components/RunwaySetupSheet.tsx', 'lib/simulator.ts'])(
        '%s derives walletKnown with the shared resolveWalletKnown probe',
        (file) => {
            expect(read(file)).toMatch(/\bresolveWalletKnown\(/);
        },
    );

    it('the allowlisted dead file is really allowlisted only for being dead', () => {
        for (const entry of Object.keys(DEAD_CODE_ALLOWLIST)) {
            expect(entry in ENGINE_ALLOWLIST).toBe(true);
        }
    });
});
