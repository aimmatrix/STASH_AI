// Row/spec matching shared by the grader, the pipeline (UI actions that name a
// memory by entity) and the oracle self-test. Pure: no I/O.
//
// A SPEC is the label a case author writes for "a memory like this":
//   identity   entity (string | string[]: any word of entity_key/subject/aliases/fact), kind (string | string[])
//   fields     status, outcome, strength, condition, amount, amountNot, currency, basis, time, reason,
//              recurrence, certainty, occurrence, aliasesAll, factMatches, factNotMatches, factScript, suppressed
// Identity says WHICH memory; the fields say whether it was captured CORRECTLY.
// An omitted field is not checked.

export const norm = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();

const rxEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const wordRx = new Map();
function startsWord(hay, token) {
    let rx = wordRx.get(token);
    if (!rx) {
        rx = new RegExp(`(?<![\\p{L}\\p{N}])${rxEscape(token)}`, 'u');
        wordRx.set(token, rx);
    }
    return rx.test(hay);
}

/** Everything a row says about what it is, folded for matching. */
export function rowText(row) {
    return norm([row.entity_key, row.subject, ...(row.aliases ?? []), row.fact].join(' '));
}

const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** True when any listed word starts a word in the row's entity key, subject, aliases or fact. */
export function entityMatches(row, entity) {
    const hay = rowText(row);
    return asList(entity).some((e) => startsWord(hay, norm(e)));
}

export const FIELD_CATEGORY = {
    amount: 'amount', amountNot: 'amount', currency: 'currency_basis', basis: 'currency_basis',
    time: 'time', condition: 'condition', strength: 'strength',
};

const SCRIPTS = {
    arabic: /\p{Script=Arabic}/u, devanagari: /\p{Script=Devanagari}/u, latin: /\p{Script=Latin}/u, cyrillic: /\p{Script=Cyrillic}/u,
};

const sameOneOf = (actual, wanted) => asList(wanted).some((w) => w === actual);

function timeFails(row, t) {
    const fails = [];
    const a = row.time ?? { precision: 'none' };
    if (t === null || t === 'none') {
        if (a.precision !== 'none') fails.push({ field: 'time', expected: 'none', actual: `${a.precision} ${a.window_start ?? a.due_date ?? ''}` });
        return fails;
    }
    if (t.precision !== undefined && !sameOneOf(a.precision, t.precision)) fails.push({ field: 'time', expected: `precision ${asList(t.precision).join('|')}`, actual: a.precision });
    if (t.start !== undefined && (a.window_start ?? null) !== t.start) fails.push({ field: 'time', expected: `start ${t.start}`, actual: `start ${a.window_start}` });
    if (t.end !== undefined && (a.window_end ?? null) !== t.end) fails.push({ field: 'time', expected: `end ${t.end}`, actual: `end ${a.window_end}` });
    if (t.due_date !== undefined && (a.due_date ?? null) !== t.due_date) fails.push({ field: 'time', expected: `due ${t.due_date}`, actual: `due ${a.due_date}` });
    if (t.startAfter !== undefined && !((a.window_start ?? '') >= t.startAfter)) fails.push({ field: 'time', expected: `start >= ${t.startAfter}`, actual: `start ${a.window_start}` });
    if (t.within) {
        // The meaning must sit inside [from, to]: a lower bound or a window, never a day outside it.
        const [from, to] = t.within;
        const lo = a.due_date ?? a.window_start;
        const hi = a.due_date ?? a.window_end ?? a.window_start;
        if (!lo || lo < from || (hi && hi > to)) fails.push({ field: 'time', expected: `within ${from}..${to}`, actual: `${lo}..${hi}` });
    }
    return fails;
}

/** The fields of `spec` this row gets wrong ([] = captured correctly). */
export function specFieldFails(row, spec) {
    const f = [];
    const add = (field, expected, actual) => f.push({ field, expected, actual });
    if (spec.kind !== undefined && !sameOneOf(row.kind, spec.kind)) add('kind', asList(spec.kind).join('|'), row.kind);
    if (spec.status !== undefined && row.status !== spec.status) add('status', spec.status, row.status);
    if (spec.outcome !== undefined && !sameOneOf(row.outcome, spec.outcome)) add('outcome', asList(spec.outcome).join('|'), row.outcome);
    if (spec.strength !== undefined) {
        const ok = spec.strength === null ? row.intent_strength == null : sameOneOf(row.intent_strength, spec.strength);
        if (!ok) add('strength', spec.strength === null ? 'null' : asList(spec.strength).join('|'), row.intent_strength);
    }
    if (spec.condition !== undefined) {
        const c = row.condition_text;
        const ok = spec.condition === true ? c != null : spec.condition === false ? c == null : c != null && new RegExp(spec.condition, 'iu').test(c);
        if (!ok) add('condition', String(spec.condition), c);
    }
    if (spec.amount !== undefined) {
        const ok = spec.amount === null ? row.amount == null : row.amount != null && Math.abs(row.amount - spec.amount) < 0.005;
        if (!ok) add('amount', String(spec.amount), row.amount);
    }
    if (spec.amountNot !== undefined && row.amount != null && spec.amountNot.some((n) => Math.abs(row.amount - n) < 0.005)) add('amountNot', `not ${spec.amountNot.join('|')}`, row.amount);
    if (spec.currency !== undefined) {
        const ok = spec.currency === null ? row.currency_code == null : sameOneOf(row.currency_code, spec.currency);
        if (!ok) add('currency', String(spec.currency), row.currency_code);
    }
    if (spec.basis !== undefined) {
        const ok = spec.basis === null ? row.amount_basis == null : sameOneOf(row.amount_basis, spec.basis);
        if (!ok) add('basis', String(spec.basis), row.amount_basis);
    }
    if (spec.time !== undefined) f.push(...timeFails(row, spec.time));
    if (spec.reason !== undefined && (row.reason_text != null) !== spec.reason) add('reason', String(spec.reason), row.reason_text);
    if (spec.recurrence !== undefined) {
        const ok = spec.recurrence === null ? row.recurrence == null : sameOneOf(row.recurrence, spec.recurrence);
        if (!ok) add('recurrence', String(spec.recurrence), row.recurrence);
    }
    if (spec.certainty !== undefined && row.certainty !== spec.certainty) add('certainty', spec.certainty, row.certainty);
    if (spec.occurrence !== undefined) {
        const o = row.occurrence_key;
        const ok = spec.occurrence === true ? o != null : spec.occurrence === null ? o == null : o != null && norm(o).includes(norm(spec.occurrence));
        if (!ok) add('occurrence', String(spec.occurrence), o);
    }
    for (const a of spec.aliasesAll ?? []) {
        if (!startsWord(rowText(row), norm(a))) add('aliases', a, (row.aliases ?? []).join(','));
    }
    for (const rx of asList(spec.factMatches)) if (!new RegExp(rx, 'iu').test(row.fact)) add('factMatches', rx, row.fact);
    for (const rx of asList(spec.factNotMatches)) if (new RegExp(rx, 'iu').test(row.fact)) add('factNotMatches', rx, row.fact);
    if (spec.factScript !== undefined && !SCRIPTS[spec.factScript]?.test(row.fact)) add('factScript', spec.factScript, row.fact);
    if (spec.suppressed !== undefined && (row.callback_suppressed_at != null) !== spec.suppressed) add('suppressed', String(spec.suppressed), row.callback_suppressed_at);
    return f;
}

/** Identity only: does this row stand for the thing the spec names? */
export function identityMatches(row, spec) {
    if (spec.entity !== undefined && !entityMatches(row, spec.entity)) return false;
    if (spec.identityKind !== undefined) return sameOneOf(row.kind, spec.identityKind);
    return true;
}

/** Identity AND fields. */
export function rowMatchesSpec(row, spec) {
    return identityMatches(row, spec) && specFieldFails(row, spec).length === 0;
}

/** Assign each spec its own row (augmenting paths); `unmatched` are specs with no distinct row, `reasons` says why. */
export function assignDistinct(rows, specs) {
    const cand = specs.map((s) => rows.map((r, i) => (rowMatchesSpec(r, s) ? i : -1)).filter((i) => i >= 0));
    const rowOwner = new Map();
    const tryAssign = (si, seen) => {
        for (const ri of cand[si]) {
            if (seen.has(ri)) continue;
            seen.add(ri);
            if (!rowOwner.has(ri) || tryAssign(rowOwner.get(ri), seen)) {
                rowOwner.set(ri, si);
                return true;
            }
        }
        return false;
    };
    const unmatched = [];
    const collisions = [];
    specs.forEach((_, si) => {
        if (!tryAssign(si, new Set())) (cand[si].length === 0 ? unmatched : collisions).push(si);
    });
    return { unmatched, collisions };
}
