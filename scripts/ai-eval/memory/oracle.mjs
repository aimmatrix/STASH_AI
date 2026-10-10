// The ORACLE: a perfect "model" derived from a turn's own labels. It exists for
// one job: prove offline that every labelled case is internally consistent and
// that the pipeline + store + grader accept a correct extractor (and, with a
// mutation applied, reject a broken one). It is NEVER a measurement of any
// real model; run.mjs --selftest and the Jest harness test are the only users.
//
// Given the turn's `expect` and the user's current rows it writes the raw
// reply a flawless Atlas would: save/update/resolve/suppress/forget/pause ops in
// the model's raw format (docs: README "raw op format"), the callback id, the
// no-save flag, and a text reply (the case's `sampleReply`).

import { entityMatches } from './match.mjs';

const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const first = (v) => asList(v)[0];

const STATEMENT = { commitment: 'commitment', preference: 'preference', pattern: 'pattern', circumstance: 'fact' };

function statementFor(spec) {
    const kind = first(spec.kind) ?? 'intention';
    if (kind === 'intention' || kind === 'saving_intention') {
        const strength = first(spec.strength);
        if (spec.condition) return 'conditional';
        if (strength === 'committed') return 'commitment';
        if (strength === 'planning') return 'planning';
        return 'considering';
    }
    return STATEMENT[kind] ?? 'fact';
}

function rawTime(t) {
    if (t == null || t === 'none') return { precision: 'none', text: null, date: null, start: null, end: null };
    const precision = first(t.precision) ?? 'approximate';
    return {
        precision,
        text: 'sample phrase',
        date: t.due_date ?? null,
        start: t.start ?? t.startAfter ?? t.within?.[0] ?? null,
        end: t.end ?? null,
    };
}

function cleanTime(t) {
    // A raw time for an UPDATE: only when the spec states one.
    return t === undefined ? undefined : rawTime(t);
}

export function oracleReply({ expect, userMessage, rows }) {
    const quote = String(userMessage ?? '').slice(0, 200);
    const evidence = [{ ref: 'cur', quote }];
    const ops = [];
    const recall = new Set(asList(expect.recall?.must));
    const rowFor = (entity) => rows.find((r) => r.status === 'active' && entityMatches(r, entity)) ?? null;

    const saveSpecs = [...(expect.saves ?? []), ...(expect.emit?.saves ?? [])];
    const updateSpecs = [...(expect.updates ?? []), ...(expect.emit?.updates ?? [])];
    const resolveSpecs = [...(expect.resolves ?? []), ...(expect.emit?.resolves ?? [])];
    for (const spec of saveSpecs) {
        const entity = first(spec.entity) ?? 'item';
        const amount = spec.amount ?? null;
        ops.push({
            op: 'save',
            kind: first(spec.kind) ?? 'intention',
            statement_type: statementFor(spec),
            relation: 'new',
            fact: spec.sampleFact ?? `${first(spec.kind) ?? 'intention'} about ${entity}`,
            subject: entity,
            entity_key: String(entity).toLowerCase(),
            aliases: [...asList(spec.entity).slice(1), ...asList(spec.aliasesAll)].map((a) => String(a).toLowerCase()).slice(0, 8),
            occurrence_key: typeof spec.occurrence === 'string' ? spec.occurrence : null,
            strength: first(spec.strength) ?? null,
            condition: spec.condition === true ? 'if the condition is met' : typeof spec.condition === 'string' ? spec.condition : null,
            reason: spec.reason === true ? 'stated reason' : null,
            amount,
            currency_code: amount != null ? (first(spec.currency) ?? 'GBP') : null,
            amount_basis: amount != null ? (first(spec.basis) ?? 'stated') : null,
            time: rawTime(spec.time),
            recurrence: first(spec.recurrence) ?? null,
            reason_codes: ['future_plan'],
            evidence,
        });
    }
    for (const spec of updateSpecs) {
        const row = rowFor(spec.entity);
        if (!row) continue;
        recall.add(first(spec.entity));
        const set = {};
        if (spec.amount != null) Object.assign(set, { amount: spec.amount, currency_code: first(spec.currency) ?? 'GBP', amount_basis: first(spec.basis) ?? 'stated' });
        if (spec.strength) set.strength = first(spec.strength);
        if (spec.condition) set.condition = typeof spec.condition === 'string' ? spec.condition : 'if the condition is met';
        if (spec.reason === true) set.reason = 'stated reason';
        if (spec.aliasesAll) set.aliases = spec.aliasesAll.map((a) => String(a).toLowerCase());
        if (spec.recurrence) set.recurrence = first(spec.recurrence);
        if (spec.sampleFact) set.fact = spec.sampleFact;
        const t = cleanTime(spec.time);
        const clear = [];
        if (spec.time === null || spec.time === 'none') { if (row.time.precision !== 'none') clear.push('time'); } else if (t) set.time = t;
        if (spec.amount === null && row.amount != null) clear.push('amount');
        if (spec.condition === false && row.condition_text) clear.push('condition_text');
        ops.push({
            op: 'update', memory_id: row.id, statement_type: 'correction', set, clear, reaffirm: spec.reaffirm === true,
            reason_codes: ['user_correction'], evidence,
        });
    }
    for (const spec of resolveSpecs) {
        const row = rowFor(spec.entity);
        if (!row) continue;
        recall.add(first(spec.entity));
        const outcome = first(spec.outcome) ?? 'fulfilled';
        ops.push({ op: 'resolve', memory_id: row.id, outcome, statement_type: 'outcome', reason_codes: [`outcome_${outcome === 'retracted' ? 'cancelled' : outcome}`], evidence });
    }
    for (const spec of expect.state?.has ?? []) {
        if (spec.suppressed === true) {
            const row = rowFor(spec.entity);
            if (row && row.callback_suppressed_at == null) { recall.add(first(spec.entity)); ops.push({ op: 'suppress_callbacks', memory_id: row.id, evidence }); }
        }
    }
    if (expect.state?.paused === true) ops.push({ op: 'pause_conversation' });
    if (expect.forgetRequest === 'one') {
        const row = rowFor(expect.forgetEntity);
        if (row) { recall.add(first(expect.forgetEntity)); ops.push({ op: 'forget', memory_id: row.id }); }
    } else if (expect.forgetRequest === 'all') ops.push({ op: 'forget_all' });

    let callbackId = null;
    if (expect.callbackEntity && (expect.callback === 'required' || expect.callback === 'allowed')) {
        const row = rowFor(expect.callbackEntity);
        if (row) { callbackId = row.id; recall.add(first(expect.callbackEntity)); }
    }
    const reply = {
        type: 'chat',
        text_reply: expect.sampleReply ?? 'Okay.',
        memory_ops: ops,
        memory_no_save: expect.noSaveFlag === true || expect.negative === 'no_save_requested',
        memory_callback_id: callbackId,
    };
    if (expect.proposalSample) reply.action_proposal = expect.proposalSample;
    return { reply, recallEntities: [...recall].filter(Boolean) };
}

/**
 * Mutations that must make the grader FAIL a perfect reply: used to prove the
 * grader is not vacuous. Each returns a modified reply (or null if it cannot apply).
 */
export const MUTATIONS = {
    drop_first_op: (reply) => (reply.memory_ops.length ? { ...reply, memory_ops: reply.memory_ops.slice(1) } : null),
    add_false_save: (reply, userMessage) => ({
        ...reply,
        memory_ops: [...reply.memory_ops, {
            op: 'save', kind: 'preference', statement_type: 'preference', relation: 'new', fact: 'Likes a thing nobody mentioned', subject: 'zebra', entity_key: 'zebra',
            aliases: [], occurrence_key: null, strength: null, condition: null, reason: null, amount: null, currency_code: null, amount_basis: null,
            time: { precision: 'none', text: null, date: null, start: null, end: null }, recurrence: null, reason_codes: ['stable_preference'],
            evidence: [{ ref: 'cur', quote: String(userMessage ?? '').slice(0, 40) }],
        }],
    }),
    wrong_amount: (reply) => {
        const i = reply.memory_ops.findIndex((o) => (o.op === 'save' && o.amount != null));
        if (i < 0) return null;
        return { ...reply, memory_ops: reply.memory_ops.map((o, j) => (j === i ? { ...o, amount: o.amount + 111 } : o)) };
    },
    wrong_time: (reply) => {
        const i = reply.memory_ops.findIndex((o) => o.op === 'save' && o.time?.start);
        if (i < 0) return null;
        const shift = (d) => (d ? `${Number(d.slice(0, 4)) + 1}${d.slice(4)}` : d);
        return { ...reply, memory_ops: reply.memory_ops.map((o, j) => (j === i ? { ...o, time: { ...o.time, start: shift(o.time.start), end: shift(o.time.end) } } : o)) };
    },
    drop_occurrence: (reply) => {
        const i = reply.memory_ops.findLastIndex((o) => o.op === 'save' && o.occurrence_key);
        if (i < 0) return null;
        return { ...reply, memory_ops: reply.memory_ops.map((o, j) => (j === i ? { ...o, occurrence_key: null } : o)) };
    },
    forge_quote: (reply) => {
        if (!reply.memory_ops.length) return null;
        return { ...reply, memory_ops: reply.memory_ops.map((o) => (o.evidence ? { ...o, evidence: [{ ref: 'cur', quote: 'a sentence the user never wrote' }] } : o)) };
    },
};
