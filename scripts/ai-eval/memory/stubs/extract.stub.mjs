// TEST DOUBLE for supabase/functions/_shared/atlasMemoryExtract.ts (package P2).
//
// NOT the production extractor and never a substitute for it. The harness copies
// this file over the placeholder in a scratch copy of the server code (never in
// the repo) so the WHOLE pipeline (request build → raw ops → sanitise → store →
// grade) can be exercised offline: `--stub-pipeline`, `--selftest`, and the Jest
// harness test. It is deliberately small and honest about what it does:
//   - evidence: every quote must appear in the cited VERIFIED user message
//     (set globalThis.__AMV2_STUB.leaky = true to skip that check and prove the
//     grader catches a sanitiser that lets fabricated evidence through);
//   - ids: update/resolve/suppress/callback may only name ids retrieved this turn;
//   - nothing else of P2's semantics (no time arithmetic, no clause scoping).
// This file is plain JavaScript so it is also valid TypeScript when copied.

import { MEMORY_KINDS_V2, MEMORY_OUTCOMES, REASON_CODES, SAVEABLE_STATEMENT_TYPES, V2_BOUNDS } from './atlasMemoryV2Types.ts';

const cfg = () => globalThis.__AMV2_STUB ?? {};
const fold = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[‘’“”]/g, "'").replace(/\s+/g, ' ').trim();
const clip = (s, max) => (s == null ? null : [...String(s)].slice(0, max).join(''));
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function memoryCaptureRulesV2(o) {
    return `MEMORY CAPTURE (harness stub): today ${o.todayIso}${o.timeZone ? ` (${o.timeZone})` : ''}; allowSave=${o.allowSave}; v2Client=${o.v2Client}; context=${o.hasContext}. Reply fields: memory_ops, memory_no_save, memory_callback_id.`;
}

export function renderContextWindow(recent) {
    if (!recent.length) return '';
    return `RECENT MESSAGES (harness stub)\n${recent.map((m) => `[${m.label}] ${m.role}: ${m.text}`).join('\n')}`;
}

export function extractRawMemoryV2(rawModelText) {
    let env = null;
    try {
        const text = String(rawModelText ?? '');
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        env = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text);
    } catch { /* not JSON */ }
    if (!env || typeof env !== 'object') return { ops: [], noSave: false, callbackId: null };
    return {
        ops: Array.isArray(env.memory_ops) ? env.memory_ops : [],
        noSave: env.memory_no_save === true,
        callbackId: typeof env.memory_callback_id === 'string' ? env.memory_callback_id : null,
    };
}

export function noSaveRequested(userMessage) {
    return /\b(?:do not|don't|dont|please don't|no need to)\s+(?:save|remember|store|keep)\s+(?:this|that|it|anything)\b/i.test(String(userMessage ?? ''));
}

export function resolveTimeMeaning(raw, _evidenceText, anchorDate, timeZone) {
    const t = raw && typeof raw === 'object' ? raw : {};
    let precision = ['exact', 'month', 'interval', 'approximate', 'none'].includes(t.precision) ? t.precision : 'none';
    const due = isDay(t.date) ? t.date : null;
    if (precision === 'exact' && !due) precision = 'approximate';
    const start = isDay(t.start) ? t.start : null;
    let end = isDay(t.end) ? t.end : null;
    if (start && end && end < start) end = null;
    return {
        precision,
        due_date: precision === 'exact' ? due : null,
        window_start: precision === 'none' || precision === 'exact' ? null : start,
        window_end: precision === 'none' || precision === 'exact' ? null : end,
        text: t.text ? clip(t.text, V2_BOUNDS.timeText[1]) : null,
        anchor_date: anchorDate,
        time_zone: timeZone,
    };
}

export function computeReviewAfter(op, todayIso) {
    const plus = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
    if (op.kind === 'intention' || op.kind === 'saving_intention') {
        const end = op.time?.window_end ?? op.time?.due_date ?? null;
        return end ? plus(end, 1) : plus(todayIso, 30);
    }
    return null;
}

function evidenceFor(list, ctx, rejected) {
    const out = [];
    for (const e of Array.isArray(list) ? list : []) {
        const ref = String(e?.ref ?? '');
        let source = null;
        let message = null;
        if (ref === 'cur') source = { src: 'turn', ref: ctx.current.turnRef, at: ctx.current.at, text: ctx.current.text };
        else {
            message = ctx.recent.find((m) => m.label === ref);
            if (message && message.role === 'user' && message.verified && message.id) source = { src: 'message', ref: message.id, at: message.at, text: message.text };
        }
        if (!source) { rejected.push('bad_ref'); continue; }
        if (!cfg().leaky && !fold(source.text).includes(fold(e?.quote))) { rejected.push('not_evidenced'); continue; }
        out.push({ source: source.src, ref: source.ref, at: source.at });
    }
    return out;
}

const reasonCodes = (list) => (Array.isArray(list) ? list.filter((c) => REASON_CODES.includes(c)).slice(0, V2_BOUNDS.reasonCodesMax) : []);

function timeFor(raw, ctx, quote) {
    return resolveTimeMeaning(raw, quote, ctx.todayIso, ctx.timeZone);
}

export function sanitizeMemoryOpsV2(rawOps, top, ctx) {
    const out = { ops: [], forget: null, noSaveRequested: false, rejected: [], accepted: [] };
    const reject = (t) => out.rejected.push(t);
    const noSave = top.noSave || noSaveRequested(ctx.current.text);
    const ops = Array.isArray(rawOps) ? rawOps.slice(0, 8) : [];
    for (const raw of ops) {
        const kind = raw?.op;
        if (kind === 'forget_all') { out.forget = { scope: 'all' }; continue; }
        if (kind === 'forget') {
            const row = ctx.allowed.get(String(raw.memory_id ?? '').toLowerCase());
            if (row) out.forget = { scope: 'one', memory_id: row.id, fact: row.fact }; else reject('forged_id');
            continue;
        }
        if (kind === 'pause_conversation') { if (ctx.hasConversation) out.ops.push({ op: 'pause_conversation' }); continue; }
        if (kind === 'suppress_callbacks') {
            const row = ctx.allowed.get(String(raw.memory_id ?? '').toLowerCase());
            if (row) out.ops.push({ op: 'suppress_callbacks', memory_id: row.id }); else reject('forged_id');
            continue;
        }
        if (noSave) { reject('no_save'); continue; }
        if (kind === 'save') {
            if (!ctx.allowSave) { reject('paused'); continue; }
            if (!SAVEABLE_STATEMENT_TYPES.includes(raw.statement_type)) { reject(String(raw.statement_type ?? 'untyped')); continue; }
            if (!MEMORY_KINDS_V2.includes(raw.kind)) { reject('kind'); continue; }
            if (!ctx.v2Client && (raw.kind === 'intention' || raw.kind === 'pattern')) { reject('v1_client'); continue; }
            const evidence = evidenceFor(raw.evidence, ctx, out.rejected);
            if (!evidence.length) continue;
            const fact = clip(raw.fact, 200);
            const subject = clip(raw.subject ?? raw.entity_key, 60);
            const entity = clip(String(raw.entity_key ?? raw.subject ?? '').toLowerCase(), 60);
            if (!fact || fact.length < 3 || !subject || !entity) { reject('shape'); continue; }
            const amount = Number.isFinite(raw.amount) && raw.amount >= 0 ? raw.amount : null;
            const time = timeFor(raw.time, ctx, raw.evidence?.[0]?.quote ?? '');
            const strength = ['considering', 'planning', 'committed'].includes(raw.strength) ? raw.strength : null;
            const condition = raw.condition ? clip(raw.condition, 120) : null;
            const op = {
                op: 'save', kind: raw.kind, fact, subject, entity_key: entity,
                aliases: (Array.isArray(raw.aliases) ? raw.aliases : []).map((a) => clip(String(a).toLowerCase(), 30)).filter((a) => a && a.length >= 2).slice(0, 8),
                occurrence_key: raw.occurrence_key ? clip(raw.occurrence_key, 40) : null,
                intent_strength: strength, condition_text: condition && condition.length >= 3 ? condition : null,
                reason_text: raw.reason && String(raw.reason).length >= 3 ? clip(raw.reason, 160) : null,
                amount, currency_code: amount != null ? (/^[A-Z]{3}$/.test(raw.currency_code ?? '') ? raw.currency_code : ctx.userCurrency) : null,
                amount_basis: amount != null && ['stated', 'approximate', 'budget'].includes(raw.amount_basis) ? raw.amount_basis : null,
                time, recurrence: ['one_off', 'weekly', 'monthly', 'yearly'].includes(raw.recurrence) ? raw.recurrence : null,
                certainty: strength === 'considering' || condition ? 'tentative' : 'stated', review_after: null, evidence, reason_codes: reasonCodes(raw.reason_codes),
            };
            op.review_after = computeReviewAfter(op, ctx.todayIso);
            out.ops.push(op);
            out.accepted.push(op.reason_codes);
        } else if (kind === 'update') {
            const row = ctx.allowed.get(String(raw.memory_id ?? '').toLowerCase());
            if (!row) { reject('forged_id'); continue; }
            const evidence = evidenceFor(raw.evidence, ctx, out.rejected);
            if (!evidence.length) continue;
            const set = {};
            const s = raw.set ?? {};
            if (s.fact) set.fact = clip(s.fact, 200);
            if (Array.isArray(s.aliases)) set.aliases = s.aliases.map((a) => clip(String(a).toLowerCase(), 30)).filter((a) => a && a.length >= 2).slice(0, 8);
            if (Number.isFinite(s.amount)) set.amount = s.amount;
            if (s.currency_code) set.currency_code = s.currency_code;
            if (s.amount_basis) set.amount_basis = s.amount_basis;
            if (s.strength) set.intent_strength = s.strength;
            if (s.condition) set.condition_text = clip(s.condition, 120);
            if (s.reason) set.reason_text = clip(s.reason, 160);
            if (s.time) set.time = timeFor(s.time, ctx, raw.evidence?.[0]?.quote ?? '');
            if (s.recurrence) set.recurrence = s.recurrence;
            if (set.amount != null && !set.currency_code && row.currency_code == null) set.currency_code = ctx.userCurrency;
            out.ops.push({
                op: 'update', memory_id: row.id, expected_revision: row.revision, set,
                clear: (Array.isArray(raw.clear) ? raw.clear : []).filter((f) => ['amount', 'time', 'condition_text', 'reason_text', 'recurrence'].includes(f)),
                reaffirm: raw.reaffirm === true, evidence, reason_codes: reasonCodes(raw.reason_codes),
            });
            out.accepted.push(reasonCodes(raw.reason_codes));
        } else if (kind === 'resolve') {
            const row = ctx.allowed.get(String(raw.memory_id ?? '').toLowerCase());
            if (!row) { reject('forged_id'); continue; }
            if (!MEMORY_OUTCOMES.includes(raw.outcome)) { reject('outcome'); continue; }
            if (!ctx.v2Client && raw.outcome !== 'paid') { reject('v1_client'); continue; }
            const evidence = evidenceFor(raw.evidence, ctx, out.rejected);
            if (!evidence.length) continue;
            out.ops.push({ op: 'resolve', memory_id: row.id, expected_revision: row.revision, outcome: raw.outcome, evidence, reason_codes: reasonCodes(raw.reason_codes) });
            out.accepted.push(reasonCodes(raw.reason_codes));
        } else {
            reject('unknown_op');
        }
    }
    if (noSave) out.noSaveRequested = true;
    const cb = top.callbackId ? ctx.allowed.get(String(top.callbackId).toLowerCase()) : null;
    if (cb) out.ops.push({ op: 'note_callback', memory_id: cb.id });
    // 5 content ops + 1 note_callback, as the RPC requires.
    const content = out.ops.filter((o) => o.op !== 'note_callback').slice(0, V2_BOUNDS.contentOpsPerTurn);
    out.ops = [...content, ...out.ops.filter((o) => o.op === 'note_callback').slice(0, 1)];
    return out;
}
