/**
 * Guard: every client insert into public.transactions says which currency the
 * amount is in.
 *
 * Regression for 2026-09-22: transactions.currency_code defaults to 'GBP' and
 * none of the 22 client insert paths set it, so every expense from an NGN wallet
 * (and EUR, USD, AED, EGP, CAD, TRY) was tagged GBP. lib/spendingReview.ts
 * (Atlas's spending review) and app/money-plan.tsx then dropped those rows as
 * foreign currency — 592 live rows when this was found.
 *
 * Rule: the insert payload spreads `currencyCodeField(...)` from
 * lib/walletCurrency.ts, or sets `currency_code` itself. Offline-queue rows are
 * stamped inside enqueue()/flushQueue() (lib/offlineQueue.ts).
 *
 * Source scan, because the default only bites against the live column, which
 * jest cannot reach. A payload held in a variable is followed back to its
 * in-scope declaration, and through `.push(...)` / `.currency_code =` on the way.
 * Not covered: `.from(variable)`, a query builder split across statements,
 * RPC inserts and edge functions — server writers are what
 * supabase/migrations/20260922234020_transactions_currency_stamp_trigger.sql covers.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const SCAN_DIRS = ['app', 'components', 'lib', 'hooks', 'context', 'utils', 'services'];
// A currency that can't be known is fine (the field is then omitted), but a
// literal empty/null one is no evidence at all.
const EVIDENCE = /currencyCodeField\((?!\s*(?:undefined|null)?\s*\))|\bcurrency_code\s*:(?!\s*(?:null|undefined)\b)/;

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

/** Text from `start` up to the bracket that closes the one before it. */
function balancedFrom(src: string, start: number): string {
    let depth = 1;
    for (let i = start; i < src.length; i++) {
        const ch = src[i];
        if (ch === '(' || ch === '{' || ch === '[') depth++;
        else if (ch === ')' || ch === '}' || ch === ']') {
            depth--;
            if (depth === 0) return src.slice(start, i);
        }
    }
    return src.slice(start);
}

/** One statement (or enclosing expression) from `start` to its `;` or closing bracket. */
function statementFrom(src: string, start: number): string {
    let depth = 0;
    for (let i = start; i < src.length; i++) {
        const ch = src[i];
        if (ch === '(' || ch === '{' || ch === '[') depth++;
        else if (ch === ')' || ch === '}' || ch === ']') {
            if (--depth < 0) return src.slice(start, i);
        } else if (ch === ';' && depth === 0) return src.slice(start, i);
    }
    return src.slice(start);
}

const esc = (s: string) => s.replace(/\$/g, '\\$');

/** A declaration at `declAt` is in scope at `at` unless its block closes in between. */
function inScope(src: string, declAt: number, at: number): boolean {
    let depth = 0;
    for (let i = declAt; i < at; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}' && --depth < 0) return false;
    }
    return true;
}

/** Does `text` (at `at` in `src`) carry currency evidence, following variables? */
function carriesCurrency(src: string, text: string, at: number, depth = 0): boolean {
    if (EVIDENCE.test(text)) return true;
    if (depth > 3) return false;
    const ids = new Set(text.match(/\b[A-Za-z_$][\w$]*\b/g) ?? []);
    for (const id of ids) {
        const decl = new RegExp(`\\b(?:const|let|var)\\s+${esc(id)}\\b`, 'g');
        const found: number[] = [];
        let m: RegExpExecArray | null;
        while ((m = decl.exec(src)) && m.index < at) found.push(m.index);
        const declAt = found.reverse().find((i) => inScope(src, i, at)) ?? -1;
        if (declAt === -1) continue;
        const between = src.slice(declAt, at);
        if (new RegExp(`\\b${esc(id)}\\.currency_code\\s*=`).test(between)) return true;
        const push = new RegExp(`\\b${esc(id)}\\.push\\(`, 'g');
        while ((m = push.exec(between))) {
            if (EVIDENCE.test(balancedFrom(between, m.index + m[0].length))) return true;
        }
        if (carriesCurrency(src, statementFrom(src, declAt), declAt, depth + 1)) return true;
    }
    return false;
}

/** Every `.from('transactions')…insert(…)` / `…upsert(…)` in a file. */
function transactionWrites(src: string): { at: number; payload: string }[] {
    const out: { at: number; payload: string }[] = [];
    const re = /\.from\(\s*['"`]transactions['"`]\s*\)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
        const chain = statementFrom(src, m.index);
        const write = /\.(?:insert|upsert)\(/.exec(chain);
        if (!write) continue;
        const open = m.index + write.index + write[0].length;
        out.push({ at: m.index, payload: balancedFrom(src, open) });
    }
    return out;
}

describe('client inserts into transactions carry currency_code', () => {
    const files = SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d)));
    const writes = files.flatMap((file) => {
        const src = fs.readFileSync(file, 'utf8');
        return transactionWrites(src).map((w) => ({ file, src, ...w }));
    });

    // 22 sites on 2026-09-22; 21 since the Atlas action card logs through the
    // log_manual_transaction RPC (stamped by the currency trigger) instead.
    it('finds the insert surface (21 sites on 2026-09-23)', () => {
        expect(writes.length).toBeGreaterThanOrEqual(21);
    });

    it('every insert payload sets currency_code', () => {
        const offenders = writes
            .filter((w) => !carriesCurrency(w.src, w.payload, w.at))
            .map((w) => `${path.relative(ROOT, w.file)}:${w.src.slice(0, w.at).split('\n').length}`);
        expect(offenders).toEqual([]);
    });

    it('catches a payload that forgets it', () => {
        const src = "const row = { user_id: u, amount: -5 };\nawait supabase.from('transactions').insert(row);";
        const [w] = transactionWrites(src);
        expect(carriesCurrency(src, w.payload, w.at)).toBe(false);
        const fixed = src.replace('amount: -5', 'amount: -5, ...currencyCodeField(code)');
        const [f] = transactionWrites(fixed);
        expect(carriesCurrency(fixed, f.payload, f.at)).toBe(true);
    });

    it('is not fooled by a same-named variable in another function, or an empty currency', () => {
        const other = "function a() { const row = { currency_code: 'EUR' }; }\n"
            + "function b() { await supabase.from('transactions').insert({ amount: row.x }); }";
        const [w] = transactionWrites(other);
        expect(carriesCurrency(other, w.payload, w.at)).toBe(false);
        for (const empty of ['currencyCodeField(undefined)', 'currencyCodeField()', 'currency_code: null']) {
            const src = `await supabase.from('transactions').insert({ amount: -5, ${empty.startsWith('currency_code') ? empty : `...${empty}`} });`;
            const [e] = transactionWrites(src);
            expect(carriesCurrency(src, e.payload, e.at)).toBe(false);
        }
    });

    it('the offline queue stamps rows at enqueue and at flush', () => {
        const src = fs.readFileSync(path.join(ROOT, 'lib', 'offlineQueue.ts'), 'utf8');
        const start = src.indexOf('export async function enqueue(');
        const enqueue = src.slice(start, src.indexOf('\nexport ', start + 1));
        expect(enqueue).toMatch(/knownWalletCurrency\(txn\.user_id\)/);
        expect(src).toMatch(/insertPayload\.currency_code = currency/);
    });
});
