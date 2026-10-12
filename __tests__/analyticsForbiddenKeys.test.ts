/**
 * __tests__/analyticsForbiddenKeys.test.ts
 *
 * The privacy guard for every event the app can send (final_design.md §B.5,
 * §C; design/platform.md §3.7).
 *
 * 1. STATIC. Every `track('…', …)` / `emit('…', …)` in lib, app, components,
 *    hooks and context, including what a builder spreads in and the type
 *    literal of a builder that passes its argument straight through, is
 *    checked for forbidden keys and patterns (lib/analyticsPolicy.ts), outside
 *    the reviewed LEGACY_EXEMPTIONS. A failure names the file and line.
 *
 * 2. RUNTIME POISON. With lib/posthog mocked and the test tap installed, every
 *    `Analytics.*` builder, `markActivatedOnce`, `markSignUpOnce` and one valid
 *    instance of every canonical event is called with a Proxy whose own keys
 *    are every forbidden key plus the builder's own keys. Money keys read as
 *    1234.56; every other key reads as a poison string tagged with its key
 *    (`… #merchant`) so each value's origin is known. Every builder runs with
 *    BOTH poison strings: the PII-shaped one, and innocuous free text the
 *    sanitiser cannot recognise ('Tesco Express Leeds birthday').
 *
 *    On the builder's own output, BEFORE the sanitiser (the tap): it creates no
 *    forbidden key, no nested object (`$set_once` on activated / sign_up
 *    aside), no exact amount under any key, and never moves content from a
 *    forbidden or money key into another key. A caller's value forwarded
 *    under its own declared key is the caller's typed contract, and is checked
 *    on the way out instead (a runtime Proxy cannot tell a typed enum string
 *    from free text).
 *
 *    On what reaches posthog.capture: no forbidden key, no nested object, no
 *    value with '@', '://', a run of 8+ digits, a JWT or '1234.56', no string
 *    over 120 chars, nothing that came from a forbidden key (exemptions aside),
 *    and `$set_once` only on activated / sign_up.
 *
 *    SKIP_RUNTIME lists the builders that cannot be poisoned, each with its
 *    reason; its exact size is pinned and it may never exceed 10.
 */
import fs from 'fs';
import path from 'path';

jest.mock('../lib/posthog', () => ({
    posthog: {
        capture: jest.fn(),
        identify: jest.fn(),
        reset: jest.fn(),
        screen: jest.fn(),
        setPersonProperties: jest.fn(),
        getDistinctId: jest.fn(() => 'user-1'),
        ready: jest.fn(async () => undefined),
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { randomUUID } from 'crypto';
import { Analytics, __setAnalyticsTestTap, emit, markActivatedOnce, markSignUpOnce } from '../lib/analytics';
import { CANONICAL_EVENTS, validateCanonical, type CanonicalEventName, type PropSpec } from '../lib/analyticsCatalogue';
import {
    FORBIDDEN_KEYS,
    FORBIDDEN_KEY_PATTERNS,
    LEGACY_EXEMPTIONS,
    getPolicyViolations,
    isUuid,
    resetPolicyViolations,
} from '../lib/analyticsPolicy';

const { posthog } = require('../lib/posthog') as { posthog: { capture: jest.Mock } };

const ROOT = path.join(__dirname, '..');

function isExempt(event: string, key: string): boolean {
    return LEGACY_EXEMPTIONS.some((x) => x.event === event && x.key === key);
}

// ─── 1. Static scan ──────────────────────────────────────────────────────────

function sourceFiles(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
                walk(full);
            } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) {
                out.push(full);
            }
        }
    };
    for (const d of ['lib', 'app', 'components', 'hooks', 'context']) walk(path.join(ROOT, d));
    return out;
}

/** Index of the bracket closing the one at `open` (strings, template literals and comments skipped). */
function matchClose(src: string, open: number): number {
    let depth = 0;
    let quote: string | null = null;
    for (let i = open; i < src.length; i += 1) {
        const c = src[i];
        if (quote) {
            if (c === '\\') i += 1;
            else if (c === quote) quote = null;
            continue;
        }
        if (c === '/' && src[i + 1] === '/') {
            const nl = src.indexOf('\n', i);
            i = nl < 0 ? src.length : nl;
            continue;
        }
        if (c === '/' && src[i + 1] === '*') {
            const end = src.indexOf('*/', i + 2);
            i = end < 0 ? src.length : end + 1;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') quote = c;
        else if (c === '{' || c === '(' || c === '[') depth += 1;
        else if (c === '}' || c === ')' || c === ']') {
            depth -= 1;
            if (depth === 0) return i;
        }
    }
    return -1;
}

function stripComments(s: string): string {
    let out = '';
    let quote: string | null = null;
    for (let i = 0; i < s.length; i += 1) {
        const c = s[i];
        if (quote) {
            out += c;
            if (c === '\\') {
                out += s[i + 1] ?? '';
                i += 1;
            } else if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') {
            quote = c;
            out += c;
            continue;
        }
        if (c === '/' && s[i + 1] === '/') {
            const nl = s.indexOf('\n', i);
            i = (nl < 0 ? s.length : nl) - 1;
            continue;
        }
        if (c === '/' && s[i + 1] === '*') {
            const end = s.indexOf('*/', i + 2);
            i = end < 0 ? s.length : end + 1;
            continue;
        }
        out += c;
    }
    return out;
}

/** Split on separators at bracket depth 0 (strings skipped). */
function splitTop(s: string, seps: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let quote: string | null = null;
    let start = 0;
    for (let i = 0; i < s.length; i += 1) {
        const c = s[i];
        if (quote) {
            if (c === '\\') i += 1;
            else if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') quote = c;
        else if ('{(['.includes(c)) depth += 1;
        else if ('})]'.includes(c)) depth -= 1;
        else if (depth === 0 && seps.includes(c) && !(c === '>' && s[i - 1] === '=')) {
            parts.push(s.slice(start, i));
            start = i + 1;
        }
    }
    parts.push(s.slice(start));
    return parts.map((p) => p.trim()).filter(Boolean);
}

/** First index at depth 0 matching `pred` (strings skipped). */
function topIndex(s: string, pred: (s: string, i: number) => boolean, last = false): number {
    let depth = 0;
    let quote: string | null = null;
    let found = -1;
    for (let i = 0; i < s.length; i += 1) {
        const c = s[i];
        if (quote) {
            if (c === '\\') i += 1;
            else if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') quote = c;
        else if ('{(['.includes(c)) depth += 1;
        else if ('})]'.includes(c)) depth -= 1;
        else if (depth === 0 && pred(s, i)) {
            if (!last) return i;
            found = i;
        }
    }
    return found;
}

type Emitted = { key: string; value: string; kind: 'value' | 'type'; declaredType?: string };

/** Keys an argument expression can put on the event (object literals, spreads, ternaries, `&&`, helper calls). */
function scanExpr(expr: string, src: string, at: number, out: Emitted[], unresolved: string[]): void {
    let e = stripComments(expr).trim();
    while (e.startsWith('(') && matchClose(e, 0) === e.length - 1) e = e.slice(1, -1).trim();
    if (!e) return;
    const q = topIndex(e, (s, i) => s[i] === '?' && s[i + 1] !== '.' && s[i + 1] !== '?' && s[i - 1] !== '?');
    if (q > 0) {
        const rest = e.slice(q + 1);
        const colon = topIndex(rest, (s, i) => s[i] === ':');
        if (colon > 0) {
            scanExpr(rest.slice(0, colon), src, at, out, unresolved);
            scanExpr(rest.slice(colon + 1), src, at, out, unresolved);
            return;
        }
    }
    const and = topIndex(e, (s, i) => s[i] === '&' && s[i + 1] === '&', true);
    if (and > 0) {
        scanExpr(e.slice(and + 2), src, at, out, unresolved);
        return;
    }
    if (e.startsWith('{')) {
        scanLiteral(e.slice(1, matchClose(e, 0)), src, at, out, unresolved);
        return;
    }
    const call = e.match(/^([A-Za-z_$][\w$.]*)\(/);
    if (call && matchClose(e, call[0].length - 1) === e.length - 1) {
        for (const arg of splitTop(e.slice(call[0].length, -1), ',')) scanExpr(arg, src, at, out, unresolved);
        return;
    }
    const ident = e.match(/^([A-Za-z_$][\w$]*)$/);
    if (ident) {
        resolveIdentifier(ident[1], src, at, out, unresolved);
        return;
    }
    unresolved.push(e.slice(0, 60));
}

function scanLiteral(inner: string, src: string, at: number, out: Emitted[], unresolved: string[]): void {
    for (const entry of splitTop(stripComments(inner), ',')) {
        if (entry.startsWith('...')) {
            scanExpr(entry.slice(3), src, at, out, unresolved);
            continue;
        }
        const m = entry.match(/^(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$]*))\s*(?::\s*([\s\S]*))?$/);
        if (!m) continue;
        const value = m[4] === undefined ? m[3] ?? '' : m[4].trim();
        out.push({ key: m[1] ?? m[2] ?? m[3], value, kind: 'value', declaredType: memberType(value, src, at) });
    }
}

/** The declared type of `x.y` / `x?.y` when `x` is a parameter with an inline type literal before `at`. */
function memberType(value: string, src: string, at: number): string | undefined {
    const m = value.match(/^([A-Za-z_$][\w$]*)\??\.([A-Za-z_$][\w$]*)(?:\s*\?\?\s*[\s\S]*)?$/);
    if (!m) return undefined;
    const param = [...src.slice(0, at).matchAll(new RegExp(`[(,]\\s*${m[1]}\\??\\s*:\\s*\\{`, 'g'))].pop();
    if (!param || param.index === undefined) return undefined;
    const open = param.index + param[0].length - 1;
    const field = typeLiteralKeys(src.slice(open + 1, matchClose(src, open))).find((e) => e.key === m[2]);
    return field?.value;
}

/** A type literal `{ a: T; b?: U }`: its keys with their type text. */
function typeLiteralKeys(inner: string): Emitted[] {
    const out: Emitted[] = [];
    for (const entry of splitTop(stripComments(inner), ';,')) {
        const m = entry.match(/^(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*:\s*([\s\S]*)$/);
        if (m) out.push({ key: m[1], value: m[2].trim(), kind: 'type' });
    }
    return out;
}

/**
 * A pass-through identifier: the nearest earlier `ident: { … }` / `ident?: { … }`
 * parameter type literal, or `const ident = { … }` object literal, in the same file.
 */
function resolveIdentifier(ident: string, src: string, at: number, out: Emitted[], unresolved: string[]): void {
    const before = src.slice(0, at);
    const param = [...before.matchAll(new RegExp(`[(,]\\s*${ident}\\??\\s*:\\s*\\{`, 'g'))].pop();
    const literal = [...before.matchAll(new RegExp(`(?:const|let)\\s+${ident}\\s*(?::[^=]+)?=\\s*\\{`, 'g'))].pop();
    const pick = [param, literal].filter(Boolean).sort((a, b) => (b!.index ?? 0) - (a!.index ?? 0))[0];
    if (!pick) {
        unresolved.push(ident);
        return;
    }
    const open = (pick.index ?? 0) + pick[0].length - 1;
    const close = matchClose(src, open);
    const inner = src.slice(open + 1, close);
    if (pick === param) out.push(...typeLiteralKeys(inner));
    else scanLiteral(inner, src, open, out, unresolved);
}

const CALL = /(?:\btrack|(?<![\w.])emit)\(\s*(['"])([a-z0-9_]+)\1\s*,/g;

/** Statically, can this value be a boolean? (`has_email: true`, `!!x`, comparisons.) */
function looksBoolean(e: Emitted): boolean {
    if (e.kind === 'type') return /^boolean\b/.test(e.value);
    return /^(true|false|!|Boolean\()/.test(e.value) || /(===|!==|>=|<=|\s[<>]\s)/.test(e.value);
}

/**
 * Statically, can this value be a number? A declared type decides when there is
 * one (a builder's type literal, or `x.y` where `x` is a parameter with an
 * inline type in the same file); otherwise only an evidently numeric expression
 * (a literal, arithmetic, Math/Number/parse, `.length`) counts. The runtime
 * sanitiser still drops a numeric money value whatever the source says.
 */
function looksNumeric(e: Emitted): boolean {
    if (e.kind === 'type') return /\bnumber\b/.test(e.value);
    if (e.declaredType !== undefined) return /\bnumber\b/.test(e.declaredType);
    if (/^['"`]/.test(e.value) || /^(amountBand|countBand|currencyIso)\(/.test(e.value) || looksBoolean(e)) return false;
    return /^-?\d/.test(e.value) || /\bMath\.|\bNumber\(|\bparse(?:Float|Int)\(|\.length\b|\s[-+*/]\s/.test(e.value);
}

/** final_design.md §B.5 forbidden keys/patterns, judged on the key and (statically) its value. */
function staticViolation(e: Emitted): string | null {
    if (FORBIDDEN_KEYS.has(e.key)) return 'forbidden key';
    if (FORBIDDEN_KEY_PATTERNS[0](e.key, 'x') && !looksBoolean(e)) return 'contact/credential key with a non-boolean value';
    if (FORBIDDEN_KEY_PATTERNS[1](e.key, 1) && looksNumeric(e)) return 'money key with a numeric value';
    if (e.key.endsWith('_hash') && !looksBoolean(e)) return '*_hash value';
    return null;
}

function staticScan(): { offenders: string[]; checked: number; unresolved: string[] } {
    const offenders: string[] = [];
    const unresolved: string[] = [];
    let checked = 0;
    for (const file of sourceFiles()) {
        const src = fs.readFileSync(file, 'utf8');
        const rel = path.relative(ROOT, file);
        for (const m of src.matchAll(CALL)) {
            const open = src.indexOf('(', m.index ?? 0);
            const close = matchClose(src, open);
            const args = splitTop(src.slice(open + 1, close), ',');
            if (args.length < 2) continue;
            const line = src.slice(0, m.index).split('\n').length;
            const emitted: Emitted[] = [];
            const missing: string[] = [];
            scanExpr(args[1], src, m.index ?? 0, emitted, missing);
            unresolved.push(...missing.map((x) => `${m[2]} at ${rel}:${line} (${x})`));
            for (const e of emitted) {
                checked += 1;
                if (isExempt(m[2], e.key)) continue;
                const why = staticViolation(e);
                if (why) offenders.push(`${m[2]} sends '${e.key}' at ${rel}:${line} (${why})`);
            }
        }
    }
    return { offenders, checked, unresolved };
}

describe('static scan of every track/emit call', () => {
    const scan = staticScan();

    it('finds no forbidden key or pattern outside the reviewed exemptions', () => {
        expect(scan.offenders).toEqual([]);
    });

    it('actually reads the calls (literals, spreads and pass-through builder types)', () => {
        expect(scan.checked).toBeGreaterThan(500);
    });

    it('would catch the schema-1 leaks it exists for', () => {
        const flagged = (snippet: string) => {
            const out: Emitted[] = [];
            const call = snippet.indexOf('track(');
            const open = snippet.indexOf('(', call);
            const args = splitTop(snippet.slice(open + 1, matchClose(snippet, open)), ',');
            scanExpr(args[1], snippet, call, out, []);
            return out.filter((e) => staticViolation(e)).map((e) => e.key);
        };
        expect(flagged("track('checkin_opened', { checkin_id: row.id, merchant: row.merchant })")).toEqual(['merchant']);
        expect(flagged("const f = (props: { invite_code: string }) => track('goal_invite_shared', props)")).toEqual(['invite_code']);
        expect(flagged("track('x', { ...(a ? { est_monthly_saving: advice.est } : {}) })")).toEqual(['est_monthly_saving']);
        expect(flagged("track('x', { scan_hash: hashOf(m), user_email: e, has_email: true, amount_band: amountBand(a) })"))
            .toEqual(['scan_hash', 'user_email']);
        // Money keys are judged by their (declared or evident) type: numbers are leaks, flags are not.
        expect(flagged("const f = (p: { reserved_amount: number; income_mode: string }) => track('x', { reserved_amount: p.reserved_amount, income_mode: p.income_mode, filled_amount: true })"))
            .toEqual(['reserved_amount']);
        expect(flagged("track('x', { saving_amount: a * 12, amount_band: amountBand(a) })")).toEqual(['saving_amount']);
    });
});

// ─── 2. Runtime poison ───────────────────────────────────────────────────────

const PII_POISON = 'POISON Tesco alice@example.com 4111 1111 1111 1111 https://x.y/z eyJabc.def';
const TEXT_POISON = 'Tesco Express Leeds birthday';
const AMOUNT = 1234.56;

/** Money-looking keys read as an exact amount; every other key as tagged poison text. */
const MONEY_KEY = /(^|_)(amount|price|balance|saving|savings|salary|income|unclaimed|per_day)(_|$)/;
function isMoneyKey(key: string): boolean {
    return (MONEY_KEY.test(key) && !/(_band|_bucket|_pct|_count|_mode)$/.test(key)) || key === 'hourly_rate';
}

const TAG = /#([A-Za-z_$][\w$]*)$/;
function sourceOf(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const m = value.match(TAG);
    return m ? m[1] : null;
}

function poisonValue(key: string, poison: string): unknown {
    return isMoneyKey(key) ? AMOUNT : `${poison} #${key}`;
}

/** The Proxy argument: own keys = every forbidden key plus the builder's own. */
function poisonProxy(ownKeys: string[], poison: string): Record<string, unknown> {
    const keys = [...new Set([...FORBIDDEN_KEYS, ...ownKeys])];
    return new Proxy({} as Record<string, unknown>, {
        ownKeys: () => keys,
        has: (_t, k) => typeof k === 'string' && keys.includes(k),
        getOwnPropertyDescriptor: (_t, k) =>
            typeof k === 'string' && keys.includes(k)
                ? { enumerable: true, configurable: true, writable: true, value: poisonValue(k, poison) }
                : undefined,
        get: (_t, k) => (typeof k === 'string' && keys.includes(k) ? poisonValue(k, poison) : undefined),
    });
}

type Param = { name: string; objectKeys: string[] | null };
type Builder = { name: string; params: Param[] };

const ANALYTICS_SRC = fs.readFileSync(path.join(ROOT, 'lib', 'analytics.ts'), 'utf8');

/** Keys of a named interface / object type alias in lib/analytics.ts. */
function namedTypeKeys(name: string): string[] | null {
    const m = ANALYTICS_SRC.match(new RegExp(`(?:interface\\s+${name}\\s*\\{|type\\s+${name}\\s*=\\s*\\{)`));
    if (!m || m.index === undefined) return null;
    const open = m.index + m[0].length - 1;
    return typeLiteralKeys(ANALYTICS_SRC.slice(open + 1, matchClose(ANALYTICS_SRC, open))).map((e) => e.key);
}

/** Every builder of `export const Analytics = { … }` with its parameter shapes, from the source. */
function parseBuilders(): Builder[] {
    const start = ANALYTICS_SRC.indexOf('export const Analytics = {');
    const open = ANALYTICS_SRC.indexOf('{', start);
    const body = ANALYTICS_SRC.slice(open + 1, matchClose(ANALYTICS_SRC, open));
    const builders: Builder[] = [];
    for (const entry of splitTop(stripComments(body), ',')) {
        const m = entry.match(/^([A-Za-z_$][\w$]*)\s*:\s*\(/) ?? entry.match(/^([A-Za-z_$][\w$]*)\s*\(/);
        if (!m) continue;
        const pOpen = entry.indexOf('(', m[1].length);
        const paramsText = entry.slice(pOpen + 1, matchClose(entry, pOpen));
        const params: Param[] = [];
        for (const p of splitTop(paramsText, ',')) {
            const pm = p.match(/^([A-Za-z_$][\w$]*)\??\s*:\s*([\s\S]*)$/);
            if (!pm) continue;
            const type = pm[2].trim();
            let keys: string[] | null = null;
            for (const part of splitTop(type, '&')) {
                const t = part.trim();
                const more = t.startsWith('{')
                    ? typeLiteralKeys(t.slice(1, matchClose(t, 0))).map((e) => e.key)
                    : /^[A-Z][\w$]*$/.test(t) ? namedTypeKeys(t) : null;
                if (more) keys = [...(keys ?? []), ...more];
            }
            params.push({ name: pm[1], objectKeys: keys });
        }
        builders.push({ name: m[1], params });
    }
    return builders;
}

/** Builders that cannot be poisoned. Every entry needs a reason; the map is pinned below. */
const SKIP_RUNTIME: Record<string, string> = {
    setOnboardingFlowVariant: 'sets module state (the onboarding variant); it sends no event',
};

type Captured = { event: string; props: Record<string, unknown> };
type Tapped = { event: string; raw: Record<string, unknown> | undefined };

let tapped: Tapped[] = [];

function snapshotRaw(raw: Record<string, unknown> | undefined): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const key of Object.keys(raw)) out[key] = raw[key];
    return out;
}

function capturedSince(index: number): Captured[] {
    return posthog.capture.mock.calls.slice(index).map(([event, props]) => ({ event, props: props as Record<string, unknown> }));
}

/** final_design.md §B.5 / §C on the builder's own output (pre-sanitise). */
function rawProblems(t: Tapped, inputKeys: Set<string>): string[] {
    const problems: string[] = [];
    const raw = snapshotRaw(t.raw);
    for (const [key, value] of Object.entries(raw)) {
        const src = sourceOf(value);
        const verbatim = (src !== null && src === key) || (value === AMOUNT && inputKeys.has(key));
        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            if (key === '$set_once' && (t.event === 'activated' || t.event === 'sign_up')) {
                for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
                    const s = sourceOf(v);
                    if (s && (FORBIDDEN_KEYS.has(s) || isMoneyKey(s))) problems.push(`$set_once.${k} carries '${s}'`);
                    if (v === AMOUNT) problems.push(`$set_once.${k} carries an exact amount`);
                }
                continue;
            }
            problems.push(`nested object under '${key}'`);
            continue;
        }
        if (verbatim) continue;
        if (FORBIDDEN_KEYS.has(key) && !isExempt(t.event, key)) problems.push(`creates forbidden key '${key}'`);
        if (value === AMOUNT || (typeof value === 'string' && value.includes(String(AMOUNT)))) problems.push(`exact amount under '${key}'`);
        if (src && src !== key && (FORBIDDEN_KEYS.has(src) || isMoneyKey(src))) problems.push(`moves '${src}' into '${key}'`);
        if (typeof value === 'string' && value.length > 120) problems.push(`string over 120 chars under '${key}'`);
    }
    return problems;
}

const PII_MARKERS: [RegExp, string][] = [
    [/@/, "'@'"],
    [/:\/\//, "'://'"],
    [/\d(?:[ -]?\d){7,}/, '8+ digits'],
    [/eyJ[A-Za-z0-9_-]+\./, 'a JWT'],
];

/** What reaches posthog.capture. */
function capturedProblems(c: Captured): string[] {
    const problems: string[] = [];
    for (const [key, value] of Object.entries(c.props)) {
        if (key === '$set_once' || key === '$set') {
            if (c.event !== 'activated' && c.event !== 'sign_up') problems.push(`${key} on ${c.event}`);
            if (key === '$set_once' && value && typeof value === 'object') {
                for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
                    if (k.endsWith('_at')) continue; // generated ISO timestamps
                    if (typeof v === 'string') {
                        for (const [re, label] of PII_MARKERS) if (re.test(v)) problems.push(`$set_once.${k} contains ${label}`);
                        const src = sourceOf(v);
                        if (src && (FORBIDDEN_KEYS.has(src) || isMoneyKey(src))) problems.push(`$set_once.${k} carries '${src}'`);
                    }
                }
            }
            continue;
        }
        // A reviewed exemption carries a static value by contract (the sanitiser passes it through).
        if (isExempt(c.event, key)) continue;
        if (FORBIDDEN_KEYS.has(key) && !isExempt(c.event, key)) problems.push(`forbidden key '${key}'`);
        if (value !== null && typeof value === 'object' && !(Array.isArray(value) && value.every((v) => v === null || typeof v !== 'object'))) {
            problems.push(`nested object under '${key}'`);
        }
        const values = Array.isArray(value) ? value : [value];
        for (const v of values) {
            if (v === AMOUNT || (typeof v === 'string' && v.includes(String(AMOUNT)))) problems.push(`exact amount under '${key}'`);
            if (typeof v !== 'string') continue;
            // A client uuid (journey_id, prompt_id, legacy checkin_id) passes the sanitiser by design.
            if (!isUuid(v)) for (const [re, label] of PII_MARKERS) if (re.test(v)) problems.push(`'${key}' contains ${label}`);
            if (v.length > 120) problems.push(`'${key}' is over 120 chars`);
            const src = sourceOf(v);
            if (src && FORBIDDEN_KEYS.has(src) && !isExempt(c.event, src)) problems.push(`'${key}' carries '${src}'`);
            if (v.includes(TEXT_POISON) && src && (FORBIDDEN_KEYS.has(src) || isMoneyKey(src)) && !isExempt(c.event, src)) {
                problems.push(`'${key}' carries free text from '${src}'`);
            }
        }
    }
    return problems;
}

/** A valid value for one canonical prop spec. */
function validValue(spec: PropSpec): unknown {
    switch (spec.t) {
        case 'enum':
            return spec.values[0];
        case 'enum_list':
            return [spec.values[0]];
        case 'bool':
            return true;
        case 'int':
            return spec.min;
        case 'local_id':
            return randomUUID();
        case 'code':
            return 'quick_expense';
        default:
            return undefined;
    }
}

/** Canonical props: every spec key valid, plus every forbidden key poisoned. */
function canonicalPoison(event: CanonicalEventName, poison: string): { proxy: Record<string, unknown>; valid: Record<string, unknown> } {
    const specProps = (CANONICAL_EVENTS[event] as { props: Record<string, PropSpec> }).props;
    const valid: Record<string, unknown> = {};
    for (const [key, spec] of Object.entries(specProps)) valid[key] = validValue(spec);
    const keys = [...new Set([...FORBIDDEN_KEYS, ...Object.keys(valid)])];
    const value = (k: string) => (k in valid ? valid[k] : poisonValue(k, poison));
    const proxy = new Proxy({} as Record<string, unknown>, {
        ownKeys: () => keys,
        has: (_t, k) => typeof k === 'string' && keys.includes(k),
        getOwnPropertyDescriptor: (_t, k) =>
            typeof k === 'string' && keys.includes(k) ? { enumerable: true, configurable: true, writable: true, value: value(k) } : undefined,
        get: (_t, k) => (typeof k === 'string' && keys.includes(k) ? value(k) : undefined),
    });
    return { proxy, valid };
}

describe('runtime poison', () => {
    const builders = parseBuilders();
    const analytics = Analytics as unknown as Record<string, unknown>;

    beforeEach(async () => {
        posthog.capture.mockClear();
        resetPolicyViolations();
        tapped = [];
        __setAnalyticsTestTap((event, raw) => tapped.push({ event, raw }));
        await AsyncStorage.clear();
    });

    afterEach(() => {
        __setAnalyticsTestTap(null);
        // Poisoned canonical builders trip canonical_* rules on purpose.
        resetPolicyViolations();
    });

    it('reads every Analytics builder from the source, and SKIP_RUNTIME is pinned and small', () => {
        const runtimeNames = Object.keys(analytics).filter((k) => typeof analytics[k] === 'function').sort();
        expect(builders.map((b) => b.name).sort()).toEqual(runtimeNames);
        expect(runtimeNames.length).toBeGreaterThan(200);
        expect(Object.keys(SKIP_RUNTIME)).toHaveLength(1);
        expect(Object.keys(SKIP_RUNTIME).length).toBeLessThanOrEqual(10);
        for (const [name, why] of Object.entries(SKIP_RUNTIME)) {
            expect(runtimeNames).toContain(name);
            expect(why.length).toBeGreaterThan(10);
        }
    });

    it.each([
        ['PII-shaped text', PII_POISON],
        ['innocuous free text', TEXT_POISON],
    ])('no Analytics builder leaks (%s)', (_label, poison) => {
        const failures: string[] = [];
        let emitted = 0;
        for (const builder of builders) {
            if (SKIP_RUNTIME[builder.name]) continue;
            const inputKeys = new Set<string>(FORBIDDEN_KEYS);
            const args = builder.params.map((p) => {
                if (p.objectKeys) {
                    p.objectKeys.forEach((k) => inputKeys.add(k));
                    return poisonProxy(p.objectKeys, poison);
                }
                inputKeys.add(p.name);
                return poisonValue(p.name, poison);
            });
            tapped = [];
            const before = posthog.capture.mock.calls.length;
            try {
                (analytics[builder.name] as (...a: unknown[]) => unknown)(...args);
            } catch (err) {
                failures.push(`${builder.name} threw on poison input: ${(err as Error).message}`);
                continue;
            }
            const captured = capturedSince(before);
            if (captured.length === 0) failures.push(`${builder.name} sent nothing`);
            emitted += captured.length;
            for (const t of tapped) for (const p of rawProblems(t, inputKeys)) failures.push(`${builder.name} (builder output): ${p}`);
            for (const c of captured) for (const p of capturedProblems(c)) failures.push(`${builder.name} → ${c.event}: ${p}`);
            resetPolicyViolations();
        }
        expect(failures).toEqual([]);
        expect(emitted).toBeGreaterThan(200);
    });

    it.each([
        ['PII-shaped text', PII_POISON],
        ['innocuous free text', TEXT_POISON],
    ])('markActivatedOnce and markSignUpOnce do not leak (%s)', async (_label, poison) => {
        const failures: string[] = [];
        for (const [name, fn, param] of [
            ['markActivatedOnce', markActivatedOnce, 'firstAction'],
            ['markSignUpOnce', markSignUpOnce, 'method'],
        ] as const) {
            await AsyncStorage.clear();
            tapped = [];
            const before = posthog.capture.mock.calls.length;
            await fn(poisonValue(param, poison) as string);
            const captured = capturedSince(before);
            expect(captured).toHaveLength(1);
            for (const t of tapped) for (const p of rawProblems(t, new Set([param]))) failures.push(`${name} (builder output): ${p}`);
            for (const c of captured) for (const p of capturedProblems(c)) failures.push(`${name} → ${c.event}: ${p}`);
            expect(captured[0].props).toHaveProperty('$set_once');
        }
        expect(failures).toEqual([]);
    });

    it.each(Object.keys(CANONICAL_EVENTS) as CanonicalEventName[])(
        'canonical %s: valid props pass, every poisoned extra key is dropped',
        (event) => {
            for (const poison of [PII_POISON, TEXT_POISON]) {
                const { proxy, valid } = canonicalPoison(event, poison);
                const before = posthog.capture.mock.calls.length;
                tapped = [];
                emit(event, proxy);
                const captured = capturedSince(before);
                expect(captured).toHaveLength(1);
                const props = captured[0].props;
                expect(capturedProblems(captured[0])).toEqual([]);
                for (const t of tapped) expect(rawProblems(t, new Set([...FORBIDDEN_KEYS, ...Object.keys(valid)]))).toEqual([]);
                const { feature: _f, feature_area: _a, policy_edits: edits, ...own } = props;
                expect(own).toEqual(valid);
                expect(edits).toBe(FORBIDDEN_KEYS.size);
                // Only the poisoned extras were dropped: each as an unknown key.
                expect(
                    getPolicyViolations()
                        .filter((v) => v.rule.startsWith('canonical_'))
                        .every((v) => v.rule === 'canonical_unknown_key' && FORBIDDEN_KEYS.has(v.key)),
                ).toBe(true);
                resetPolicyViolations();
                // What was sent passes the catalogue on its own, independent of track().
                expect(validateCanonical(event, own).edits).toBe(0);
                expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_'))).toEqual([]);
            }
        },
    );
});
