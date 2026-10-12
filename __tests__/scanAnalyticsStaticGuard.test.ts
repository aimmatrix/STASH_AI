/**
 * Static guard for the scanner, receipt and statement-backfill instrumentation
 * (analytics schema 2, final_design.md §D.3 rule "analytics never throws into a
 * product path", package E2). In each file below:
 *   - every `track(` / `emit(` / `Analytics.` call is inside `safeEmit(...)`,
 *     unless it is one of the pre-existing calls pinned here by trimmed text
 *     (track() itself never throws; these were on main before schema 2);
 *   - no analytics call (those, or a journey / attempt / save-try handle call)
 *     runs inside a React state updater (`setX(prev => ...)`) or is awaited.
 * Parsed with the TypeScript compiler, so a call split over lines, or wrapped
 * by a `safeEmit(() => { ... })` block several lines up, is judged correctly.
 */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const ROOT = path.join(__dirname, '..');
const FILES = [
    'lib/scanTransactions.ts',
    'app/scan-expenses.tsx',
    'hooks/useReceiptExpense.ts',
    'components/BankImportScreen.tsx',
];

/** Calls that were on main (f1dcad5b) before schema 2 and are left as they were (statement scan events). */
const PRE_EXISTING_UNWRAPPED: Record<string, readonly string[]> = {
    'components/BankImportScreen.tsx': [
        "track('statement_screenshots_added', { count: toAdd.length });",
        "track('statement_scan_completed', {",
        "track('statement_scan_started', { files: uploadedFiles.length, screenshots: screenshots.length });",
        "track('statement_scan_failed', { code: parsedError.code ?? String(parsedError.status ?? 'unknown') });",
        "track('statement_scan_failed', { code: parsedError.code ?? String(parsedError.status ?? 'unknown') });",
    ],
};

const LINE_RE = /\b(track|emit)\(|\bAnalytics\./;
/** The receiver of a handle method: `journeyRef.current`, `attempt`, `save.saveTry`, `open.journey`... */
const HANDLE_RE = /journey|attempt|saveTry/i;
/** React state setters (`setRows(prev => ...)`), not the timer functions. */
const STATE_SETTER_RE = /^set(?!Timeout$|Interval$|Immediate$)[A-Z]\w*$/;
const HANDLE_METHODS = new Set(['start', 'stage', 'suspended', 'dirty', 'beginAttempt', 'currentAttempt', 'end', 'captureResult', 'beginSave', 'result']);
const TRACKER_FUNCTIONS = new Set(['beginExpenseJourney', 'noteExpenseEntryPoint', 'handoffExpenseJourney', 'safeEmit']);

interface Found {
    file: string;
    line: number;
    text: string;
    node: ts.CallExpression;
}

function parse(file: string): ts.SourceFile {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
    return ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

function calleeText(call: ts.CallExpression, sf: ts.SourceFile): string {
    return call.expression.getText(sf);
}

/** track(...), emit(...), Analytics.x(...). */
function isEmitCall(call: ts.CallExpression, sf: ts.SourceFile): boolean {
    const callee = calleeText(call, sf);
    return callee === 'track' || callee === 'emit' || /^Analytics\.\w+$/.test(callee);
}

/** Any analytics call: the above, the tracker's own functions, or a journey/attempt/save-try handle method. */
function isAnalyticsCall(call: ts.CallExpression, sf: ts.SourceFile): boolean {
    if (isEmitCall(call, sf)) return true;
    const callee = call.expression;
    if (ts.isIdentifier(callee)) return TRACKER_FUNCTIONS.has(callee.text);
    const access = ts.isPropertyAccessExpression(callee) ? callee : null;
    if (!access) return false;
    return HANDLE_METHODS.has(access.name.text) && HANDLE_RE.test(access.expression.getText(sf));
}

function calls(file: string): { sf: ts.SourceFile; found: Found[] } {
    const sf = parse(file);
    const found: Found[] = [];
    const visit = (node: ts.Node) => {
        if (ts.isCallExpression(node)) {
            const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
            found.push({ file, line: line + 1, text: sf.text.split('\n')[line].trim(), node });
        }
        ts.forEachChild(node, visit);
    };
    visit(sf);
    return { sf, found };
}

function insideCallTo(node: ts.Node, sf: ts.SourceFile, test: (callee: string) => boolean): boolean {
    for (let p = node.parent; p; p = p.parent) {
        if (ts.isCallExpression(p) && p !== node && test(calleeText(p, sf))) return true;
    }
    return false;
}

describe.each(FILES)('%s', (file) => {
    const { sf, found } = calls(file);

    it('every track( / emit( / Analytics. call is wrapped in safeEmit, or pinned as pre-existing', () => {
        const unwrapped = found
            .filter((c) => isEmitCall(c.node, sf))
            .filter((c) => !insideCallTo(c.node, sf, (callee) => callee === 'safeEmit'))
            .map((c) => c.text);
        expect(unwrapped).toEqual(PRE_EXISTING_UNWRAPPED[file] ?? []);
    });

    it('every source line matching the analytics pattern belongs to such a call (no stray emitters)', () => {
        const lines = sf.text.split('\n');
        const callLines = new Set(found.filter((c) => isEmitCall(c.node, sf)).map((c) => c.line));
        const stray = lines
            .map((text, i) => ({ text: text.trim(), line: i + 1 }))
            .filter(({ text }) => LINE_RE.test(text) && !text.startsWith('//') && !text.startsWith('*') && !text.startsWith('/*'))
            .filter(({ line }) => !callLines.has(line));
        expect(stray).toEqual([]);
    });

    it('no analytics call runs inside a React state updater, and none is awaited', () => {
        const analytics = found.filter((c) => isAnalyticsCall(c.node, sf));
        const inUpdater = analytics
            .filter((c) => insideCallTo(c.node, sf, (callee) => STATE_SETTER_RE.test(callee)))
            .map((c) => `${c.line}: ${c.text}`);
        expect(inUpdater).toEqual([]);
        const awaited = analytics
            .filter((c) => c.node.parent && ts.isAwaitExpression(c.node.parent))
            .map((c) => `${c.line}: ${c.text}`);
        expect(awaited).toEqual([]);
    });
});

it('the guard sees the instrumentation it is meant to judge (not an empty pass)', () => {
    const count = (file: string) => {
        const { sf, found } = calls(file);
        return found.filter((c) => isAnalyticsCall(c.node, sf)).length;
    };
    expect(count('lib/scanTransactions.ts')).toBeGreaterThanOrEqual(2);
    expect(count('app/scan-expenses.tsx')).toBeGreaterThanOrEqual(20);
    expect(count('hooks/useReceiptExpense.ts')).toBeGreaterThanOrEqual(8);
    expect(count('components/BankImportScreen.tsx')).toBeGreaterThanOrEqual(10);
});
