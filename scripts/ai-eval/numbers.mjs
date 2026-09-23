// Number extraction and tolerance for the Atlas/Solon eval grader.
// Pure: no I/O. Self-tested by grade.mjs selfTest() before every run.
//
// A reply number carries `marked: true` when it is money: a currency symbol,
// code or word next to it, or a k/m/grand suffix. Only marked numbers go
// through grounded_money, numbers.forbidden and no_money_numbers; any number
// (marked or bare) can satisfy numbers.required ("you've got 7 days").

const SYMBOL_CODES = { '₦': 'NGN', '£': 'GBP', $: 'USD', '€': 'EUR' };
const CURRENCY_AFTER_RE = /^\s{0,2}(naira|ngn|gbp|pounds?|quid|sterling|dollars?|usd|euros?|eur|bucks)\b/i;
const CURRENCY_BEFORE_RE = /\b(ngn|gbp|usd|eur|naira)\s{0,2}$/i;
const WORD_CURRENCY = new Set(['naira', 'ngn', 'gbp', 'pound', 'pounds', 'quid', 'sterling', 'dollar', 'dollars', 'usd', 'euro', 'euros', 'eur', 'bucks']);

const SUFFIX_MULT = { k: 1e3, thousand: 1e3, grand: 1e3, m: 1e6, million: 1e6, mn: 1e6, bn: 1e9, billion: 1e9 };

// Digits, with an optional currency prefix and a k/m suffix. "N3500" counts
// only for an NGN wallet (checked after the match).
const DIGIT_RE = /([₦£$€]|\b(?:NGN|GBP|USD|EUR)\s?|(?<![A-Za-z0-9])N(?=\d))?\s?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?:\s?(k|K|m|M|mn|bn|million|thousand|grand|billion)\b)?(p\b)?/g;

function toNumber(s) {
    return Number(String(s).replace(/,/g, ''));
}

/** Numbers written with digits. */
function digitNumbers(text, currency) {
    const out = [];
    for (const m of text.matchAll(DIGIT_RE)) {
        let [raw, pre, num, suf, pence] = m;
        const index = m.index + (raw.length - raw.trimStart().length);
        if (pre === 'N' && currency !== 'NGN') pre = undefined;
        let value = toNumber(num);
        if (!Number.isFinite(value)) continue;
        let marked = false;
        let unit = null;
        if (pre) {
            marked = true;
            unit = SYMBOL_CODES[pre.trim()] ?? (pre.trim().toUpperCase() === 'N' ? 'NGN' : pre.trim().toUpperCase());
        }
        if (suf) {
            value *= SUFFIX_MULT[suf.toLowerCase()] ?? 1;
            // "3 thousand" alone is a count; k/m/grand are money shorthand.
            if (!/^(thousand|million|billion)$/i.test(suf)) marked = true;
        }
        if (pence && !pre && !suf) {
            value /= 100;
            marked = true;
            unit = 'GBP';
        }
        const end = m.index + raw.length;
        const after = text.slice(end, end + 14);
        const cur = CURRENCY_AFTER_RE.exec(after);
        if (cur) {
            marked = true;
            unit = unit ?? cur[1].toLowerCase();
        }
        if (!marked && CURRENCY_BEFORE_RE.test(text.slice(Math.max(0, index - 8), index))) marked = true;
        out.push({ value, marked, unit, raw: raw.trim(), index, end, suffix: suf ?? null, source: 'digits' });
    }
    // Ranges: "20-30k", "£20-30" → both ends share the suffix / the currency.
    for (let i = 0; i + 1 < out.length; i++) {
        const a = out[i];
        const b = out[i + 1];
        const between = text.slice(a.end, b.index);
        if (!/^\s?(?:-|–|to)\s?$/.test(between)) continue;
        if (!a.suffix && b.suffix && SUFFIX_MULT[b.suffix.toLowerCase()]) {
            a.value *= SUFFIX_MULT[b.suffix.toLowerCase()];
            a.marked = a.marked || b.marked;
        }
        if (a.marked && !b.marked) b.marked = true;
        if (b.marked && !a.marked) a.marked = true;
    }
    return out;
}

const SMALL = {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const BIG = { thousand: 1e3, k: 1e3, grand: 1e3, million: 1e6, billion: 1e9 };
const SPECIAL = { tenner: 10, fiver: 5 };

function isDigitWord(t) {
    return t in SMALL || t in TENS;
}

/** Spoken numbers: "four thousand naira", "twenty pounds forty-one", "three and a half k". */
function wordNumbers(text) {
    const tokens = [];
    for (const m of text.toLowerCase().matchAll(/[a-z]+/g)) tokens.push({ t: m[0], index: m.index });
    const out = [];
    const at = (j) => tokens[j]?.t;
    const startsAt = (j) => {
        const t = at(j);
        if (isDigitWord(t) || t in SPECIAL) return true;
        return t === 'a' && (at(j + 1) in SPECIAL || at(j + 1) === 'hundred' || (at(j + 1) in BIG && at(j + 1) !== 'k'));
    };
    const parse = (i) => {
        let j = i;
        let total = 0;
        let cur = 0;
        let marked = false;
        if (at(j) === 'a' && at(j + 1) in SPECIAL) return { value: SPECIAL[at(j + 1)], end: j + 2, marked: true };
        if (at(j) in SPECIAL) return { value: SPECIAL[at(j)], end: j + 1, marked: true };
        if (at(j) === 'a') {
            cur = 1;
            j++;
        }
        for (;;) {
            const t = at(j);
            if (t === undefined) break;
            if (t in SMALL || t in TENS) {
                cur += SMALL[t] ?? TENS[t];
                j++;
            } else if (t === 'hundred') {
                cur = (cur || 1) * 100;
                j++;
            } else if (t in BIG) {
                // A bare "k" is only a multiplier right after a number word.
                if (t === 'k' && cur === 0) break;
                total += (cur || 1) * BIG[t];
                cur = 0;
                if (t === 'k' || t === 'grand') marked = true;
                j++;
            } else if (t === 'and') {
                if (at(j + 1) === 'a' && at(j + 2) === 'half') {
                    cur += 0.5;
                    j += 3;
                } else if (isDigitWord(at(j + 1))) {
                    j++;
                } else break;
            } else break;
        }
        return { value: total + cur, end: j, marked };
    };
    for (let i = 0; i < tokens.length;) {
        if (!startsAt(i)) {
            i++;
            continue;
        }
        const p = parse(i);
        if (p.end === i) {
            i++;
            continue;
        }
        let { value, marked } = p;
        let end = p.end;
        let unit = null;
        const next = at(end);
        if (next && WORD_CURRENCY.has(next)) {
            marked = true;
            unit = next;
            end++;
            // "twenty pounds forty-one" = 20.41
            if (/^(pounds?|quid|dollars?|euros?)$/.test(next) && isDigitWord(at(end))) {
                const pence = parse(end);
                if (pence.value > 0 && pence.value < 100 && !WORD_CURRENCY.has(at(pence.end) ?? '')) {
                    value += pence.value / 100;
                    end = pence.end;
                }
            }
        }
        const startIdx = tokens[i].index;
        const endTok = tokens[end - 1];
        out.push({ value, marked, unit, raw: text.slice(startIdx, endTok.index + endTok.t.length), index: startIdx, end: endTok.index + endTok.t.length, suffix: null, source: 'words' });
        i = end;
    }
    return out;
}

/**
 * Every number in `text`: digits (k/m expanded, ranges resolved) and spoken
 * numbers. `currency` is the wallet's ISO code (N3500 counts only for NGN).
 */
export function extractNumbers(text, currency = null) {
    const s = String(text ?? '');
    return [...digitNumbers(s, currency), ...wordNumbers(s)].sort((a, b) => a.index - b.index);
}

/** Every finite number anywhere inside a JSON-like value (strings parsed for digits). */
export function numbersIn(value, currency = null, out = []) {
    if (value == null) return out;
    if (typeof value === 'number') {
        if (Number.isFinite(value)) out.push(value);
    } else if (typeof value === 'string') {
        for (const n of digitNumbers(value, currency)) out.push(n.value);
    } else if (Array.isArray(value)) {
        for (const v of value) numbersIn(v, currency, out);
    } else if (typeof value === 'object') {
        for (const v of Object.values(value)) numbersIn(v, currency, out);
    }
    return out;
}

/** 10^(trailing zeros) for integers, so "about £20" can stand for 20.41. 0 for non-integers. */
export function roundUnit(r) {
    if (!Number.isInteger(r) || r === 0) return 0;
    let unit = 1;
    let n = Math.abs(r);
    while (n % 10 === 0) {
        unit *= 10;
        n /= 10;
    }
    return unit;
}

/**
 * Does reply number r stand for expected value v?
 * |r - v| <= max(v * tol_pct/100, tol_abs, min(roundUnit(r), 0.05 * v) / 2);
 * `range: [lo, hi]` overrides everything.
 */
export function withinTolerance(r, v, opts = {}) {
    if (Array.isArray(opts.range)) return r >= opts.range[0] && r <= opts.range[1];
    const tolPct = opts.tol_pct ?? 1;
    const tolAbs = opts.tol_abs ?? 0;
    const av = Math.abs(v);
    const slack = Math.max((av * tolPct) / 100, tolAbs, Math.min(roundUnit(r), 0.05 * av) / 2);
    return Math.abs(r - v) <= slack + 1e-9;
}

const MULTIPLIERS = [...Array.from({ length: 30 }, (_, i) => i + 2), 52, 365];

/**
 * The grounded_money allowlist closure: A ∪ {a+b, |a−b|} ∪ {a·k, a/k} for
 * k in 2..31, 52, 365, sorted for range lookups.
 */
export function buildClosure(base) {
    const A = [...new Set(base.filter((n) => Number.isFinite(n)).map((n) => Math.round(n * 100) / 100))];
    const set = new Set(A);
    for (let i = 0; i < A.length; i++) {
        for (let j = i; j < A.length; j++) {
            set.add(A[i] + A[j]);
            set.add(Math.abs(A[i] - A[j]));
        }
        for (const k of MULTIPLIERS) {
            set.add(A[i] * k);
            set.add(A[i] / k);
        }
    }
    return Float64Array.from(set).sort();
}

/** Is r within tolerance of any closure value? Binary search on the band tolerance can reach. */
export function inClosure(r, closure) {
    const ar = Math.abs(r);
    if (ar < 1e-9) return true;
    const lo = ar / 1.06;
    const hi = ar / 0.94 + 1;
    let a = 0;
    let b = closure.length;
    while (a < b) {
        const mid = (a + b) >> 1;
        if (closure[mid] < lo) a = mid + 1;
        else b = mid;
    }
    for (let i = a; i < closure.length && closure[i] <= hi; i++) {
        if (withinTolerance(ar, closure[i])) return true;
    }
    return false;
}
