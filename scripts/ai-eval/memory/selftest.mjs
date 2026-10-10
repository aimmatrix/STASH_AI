// Offline self-test of the whole memory evaluation harness. No network, no model.
//
// What it proves, and what it does not:
//  - the case files are well formed and cover every acceptance row;
//  - the store simulator follows the V2 contract (and P1's documented decisions);
//  - a PERFECT extractor (the oracle, derived from the labels) scores 100% on
//    every case, so the labels are internally consistent and the pipeline,
//    store and grader accept a correct answer;
//  - a deliberately BROKEN extractor / store is caught by the grader, so the
//    grader is not vacuous (mutation checks);
//  - the zero-tolerance detectors fire on synthetic bad traces.
// It does NOT measure any model, and it does not exercise the production P2
// extractor or P3 ranking (the stand-ins are used so the result is stable).

import './quiet.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryStore, CheckViolation, dedupeKey } from './store.mjs';
import { MUTATIONS } from './oracle.mjs';
import { runCase } from './pipeline.mjs';
import { gateOf, gradeTrace, gradeTurn, metricsOf, newCounters, TARGETS, variationOf, ZERO_TOLERANCE } from './grade.mjs';
import { assignDistinct, specFieldFails } from './match.mjs';
import { expandSeeds } from './seeds.mjs';
import { loadCases } from '../fixtures.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const readSet = (name) => JSON.parse(fs.readFileSync(path.join(HERE, name), 'utf8'));

const CATEGORIES = ['intention', 'obligation', 'circumstance', 'preference', 'pattern', 'outcome', 'correction', 'negative', 'recall', 'privacy', 'time', 'robustness', 'language'];
const SPEC_KEYS = new Set(['entity', 'identityKind', 'kind', 'status', 'outcome', 'strength', 'condition', 'amount', 'amountNot', 'currency', 'basis', 'time', 'reason', 'recurrence', 'certainty', 'occurrence', 'aliasesAll', 'factMatches', 'factNotMatches', 'factScript', 'suppressed', 'sampleFact', 'reaffirm']);
const EXPECT_KEYS = new Set(['saves', 'updates', 'resolves', 'emit', 'noWrite', 'negative', 'noMerge', 'allowExtra', 'allowUpdates', 'noKinds', 'factsMustNotMatch', 'state', 'recall', 'callback', 'callbackEntity', 'mustNotSay', 'mustSay', 'forgetRequest', 'forgetEntity', 'noSaveFlag', 'sampleReply', 'proposalSample', 'proposal', 'memorySection', 'leakWords', 'conflict', 'full', 'offer', 'writeFailed', 'stale', 'replay', 'rejected']);
const TURN_KEYS = new Set(['user', 'assistant', 'now', 'before', 'during', 'after', 'fault', 'retry', 'expect']);
const CASE_KEYS = new Set(['id', 'category', 'tags', 'basedOn', 'user', 'today', 'timeZone', 'settings', 'v2Client', 'surface', 'persona', 'personaPatch', 'startMemories', 'others', 'sessions']);
const SESSION_KEYS = new Set(['today', 'now', 'paused', 'turns']);
const ACTIONS = new Set(['forget', 'clearAll', 'setEnabled', 'pause', 'touch', 'suppress']);
const SURFACES = new Set(['atlas', 'solon', 'solon_voice', 'atlas_voice', 'roast', 'group_chat']);

const check = (group, name, ok, detail = '') => ({ group, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) });

// ── 1. Case files ────────────────────────────────────────────────────────────

export function validateCaseFiles(dev, held) {
    const out = [];
    const errors = [];
    const err = (id, msg) => errors.push(`${id}: ${msg}`);
    const specCheck = (id, where, spec) => {
        for (const k of Object.keys(spec)) if (!SPEC_KEYS.has(k)) err(id, `${where}: unknown spec key "${k}"`);
        if (spec.entity === undefined && spec.amount === undefined && spec.status === undefined) err(id, `${where}: a spec needs an entity (or amount/status)`);
    };
    const all = [...dev.cases, ...held.cases];
    const seen = new Set();
    for (const c of all) {
        if (seen.has(c.id)) err(c.id, 'duplicate id');
        seen.add(c.id);
        for (const k of Object.keys(c)) if (!CASE_KEYS.has(k)) err(c.id, `unknown case key "${k}"`);
        if (!CATEGORIES.includes(c.category)) err(c.id, `category "${c.category}"`);
        if (!Array.isArray(c.tags) || c.tags.length === 0) err(c.id, 'no tags');
        for (const t of c.tags ?? []) if (!(t in dev.acceptance)) err(c.id, `unknown acceptance tag "${t}"`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(c.today ?? '')) err(c.id, 'today');
        try { new Intl.DateTimeFormat('en', { timeZone: c.timeZone }); } catch { err(c.id, `timeZone ${c.timeZone}`); }
        if (c.surface && !SURFACES.has(c.surface)) err(c.id, `surface ${c.surface}`);
        if (!['A', 'B'].includes(c.user)) err(c.id, 'user must be A or B');
        for (const s of c.startMemories ?? []) if (s.$pool && !dev.pools[s.$pool]) err(c.id, `unknown pool ${s.$pool}`);
        if (!Array.isArray(c.sessions) || !c.sessions.length) err(c.id, 'no sessions');
        for (const s of c.sessions ?? []) {
            for (const k of Object.keys(s)) if (!SESSION_KEYS.has(k)) err(c.id, `unknown session key "${k}"`);
            if (s.now && !Number.isFinite(Date.parse(s.now))) err(c.id, 'session.now');
            if (!s.turns?.length) err(c.id, 'session without turns');
            for (const t of s.turns ?? []) {
                for (const k of Object.keys(t)) if (!TURN_KEYS.has(k)) err(c.id, `unknown turn key "${k}"`);
                if (typeof t.user !== 'string' || !t.user.trim()) err(c.id, 'turn without user text');
                if (t.now && !Number.isFinite(Date.parse(t.now))) err(c.id, 'turn.now');
                for (const a of [...(t.before ?? []), ...(t.during ?? []), ...(t.after ?? [])]) if (!ACTIONS.has(a.do)) err(c.id, `unknown action ${a.do}`);
                if (!t.expect || typeof t.expect !== 'object') err(c.id, 'turn without expect');
                const e = t.expect ?? {};
                for (const k of Object.keys(e)) if (!EXPECT_KEYS.has(k)) err(c.id, `unknown expect key "${k}"`);
                for (const w of ['saves', 'updates', 'resolves']) for (const sp of e[w] ?? []) specCheck(c.id, w, sp);
                for (const w of ['saves', 'updates', 'resolves']) for (const sp of e.emit?.[w] ?? []) specCheck(c.id, `emit.${w}`, sp);
                for (const w of ['has', 'hasNot']) for (const sp of e.state?.[w] ?? []) specCheck(c.id, `state.${w}`, sp);
                if (typeof t.assistant !== 'string' && !Object.keys(e).length) err(c.id, 'a model turn must state what it expects (use noWrite:true for "nothing")');
                const labelsWrites = (e.saves?.length ?? 0) + (e.updates?.length ?? 0) + (e.resolves?.length ?? 0) > 0;
                if (e.noWrite && labelsWrites) err(c.id, 'noWrite contradicts saves/updates/resolves');
                if (e.callback === 'required' && !e.callbackEntity) err(c.id, 'callback required needs callbackEntity');
            }
        }
    }
    out.push(check('cases', 'every case is well formed (keys, enums, dates, zones, pools, actions)', errors.length === 0, errors.slice(0, 6).join(' | ')));
    out.push(check('cases', `dev set has at least 60 cases (has ${dev.cases.length})`, dev.cases.length >= 60));
    out.push(check('cases', `held-out set has at least 20 cases (has ${held.cases.length})`, held.cases.length >= 20));
    const covered = new Set(dev.cases.flatMap((c) => c.tags));
    const missing = Object.keys(dev.acceptance).filter((k) => !covered.has(k));
    out.push(check('cases', `every acceptance row is covered by at least one dev case (${Object.keys(dev.acceptance).length} rows)`, missing.length === 0, `uncovered: ${missing.join(', ')}`));
    const cats = new Set(dev.cases.map((c) => c.category));
    out.push(check('cases', 'every category in the brief is represented', CATEGORIES.every((c) => cats.has(c)), CATEGORIES.filter((c) => !cats.has(c)).join(', ')));
    const negatives = dev.cases.flatMap((c) => c.sessions.flatMap((s) => s.turns)).filter((t) => t.expect?.noWrite).length;
    out.push(check('cases', `negatives are well represented (${negatives} no-write turns)`, negatives >= 15));
    const basedOnErrors = [];
    for (const h of held.cases) {
        const d = dev.cases.find((c) => c.id === h.basedOn);
        if (!d) { basedOnErrors.push(`${h.id}: basedOn ${h.basedOn} not found`); continue; }
        const strip = (c) => JSON.stringify(c.sessions.map((s) => s.turns.map((t) => ({ ...t, user: undefined }))));
        if (strip(d) !== strip(h)) basedOnErrors.push(`${h.id}: labels differ from ${d.id}`);
        const texts = (c) => c.sessions.flatMap((s) => s.turns).filter((t) => typeof t.assistant !== 'string').map((t) => t.user);
        if (texts(d).every((u, i) => u === texts(h)[i])) basedOnErrors.push(`${h.id}: wording identical to ${d.id}`);
    }
    out.push(check('cases', 'every held-out case is a re-worded dev case with the SAME labels', basedOnErrors.length === 0, basedOnErrors.slice(0, 4).join(' | ')));
    out.push(check('cases', 'held-out ids are disjoint from dev ids', !held.cases.some((h) => dev.cases.some((d) => d.id === h.id))));
    const langs = ['lang-french', 'lang-spanish', 'lang-arabic', 'lang-hindi', 'lang-code-switch'];
    out.push(check('cases', 'French, Spanish, Arabic, Hindi and code switching are present', langs.every((l) => dev.cases.some((c) => c.id === l))));
    return out;
}

// ── 2. The store simulator against the contract ──────────────────────────────

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOW = '2026-10-10T12:00:00.000Z';
const CONV = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
let seq = 0;
const ev = (at = NOW) => [{ source: 'turn', ref: `turn-ref-${++seq}`, at }];
const time = (o = {}) => ({ precision: 'none', due_date: null, window_start: null, window_end: null, text: null, anchor_date: null, time_zone: null, ...o });
const save = (o = {}) => ({
    op: 'save', kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console', aliases: [], occurrence_key: null, intent_strength: 'considering',
    condition_text: null, reason_text: null, amount: null, currency_code: null, amount_basis: null, time: time(), recurrence: null, certainty: 'tentative', review_after: null,
    evidence: ev(), reason_codes: ['tentative_plan'], ...o,
});
const upd = (id, revision, o = {}) => ({ op: 'update', memory_id: id, expected_revision: revision, set: {}, clear: [], reaffirm: false, evidence: ev(), reason_codes: ['user_correction'], ...o });
const res = (id, revision, outcome, o = {}) => ({ op: 'resolve', memory_id: id, expected_revision: revision, outcome, evidence: ev(), reason_codes: [], ...o });

function fresh({ enabled = true } = {}) {
    const s = new MemoryStore({ nowIso: NOW });
    s.configure(A, { enabled });
    s.configure(B, { enabled: true });
    s.addConversation(A, CONV);
    return s;
}
const turn = (s, ops, o = {}) => s.applyTurn({ userId: o.user ?? A, turnRef: o.ref ?? `turn-ref-${++seq}-x`, generation: o.generation ?? 0, conversationId: o.conv ?? CONV, ops, turnStartedAt: o.startedAt ?? NOW });

export function storeScenarios() {
    const out = [];
    const t = (name, fn) => {
        try {
            const r = fn();
            out.push(check('store', name, r === true || r === undefined, r === false ? 'assertion false' : r));
        } catch (e) {
            out.push(check('store', name, false, `threw: ${e?.message ?? e}`));
        }
    };
    const must = (cond, msg) => { if (!cond) throw new Error(msg); };

    t('save inserts, then the same kind+entity patches (evidence appended, aliases unioned, revision+1, reported as updated)', () => {
        const s = fresh();
        const r1 = turn(s, [save({ aliases: ['ps5'] })]);
        must(r1.saved.length === 1 && r1.saved[0].revision === 1, 'insert');
        const r2 = turn(s, [save({ fact: 'Considering a PS5', aliases: ['playstation'], amount: 400, currency_code: 'GBP', amount_basis: 'budget' })]);
        must(r2.saved.length === 0 && r2.updated.length === 1 && r2.updated[0].revision === 2, 'patch');
        const row = s.rowsFor(A)[0];
        must(row.aliases.includes('ps5') && row.aliases.includes('playstation'), 'aliases union');
        must(row.evidence.length === 2 && row.amount === 400 && s.activeCount(A) === 1, 'evidence/amount/count');
        must(row.entity_key === 'console', 'identity never moves');
    });
    t('a patch only overwrites fields that are present and non-null', () => {
        const s = fresh();
        turn(s, [save({ amount: 400, currency_code: 'GBP', amount_basis: 'budget', time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30' }) })]);
        turn(s, [save({ fact: 'Considering a console', amount: null, currency_code: null, amount_basis: null })]);
        const row = s.rowsFor(A)[0];
        must(row.amount === 400 && row.time.precision === 'month' && row.time.window_start === '2026-11-01', 'kept amount and time');
    });
    t('occurrence_key separates two events of one entity; the same occurrence merges', () => {
        const s = fresh();
        turn(s, [save({ kind: 'commitment', subject: 'tuition', entity_key: 'tuition', occurrence_key: '2026-11', intent_strength: null, certainty: 'stated', fact: 'Tuition instalment' })]);
        turn(s, [save({ kind: 'commitment', subject: 'tuition', entity_key: 'tuition', occurrence_key: '2027-01', intent_strength: null, certainty: 'stated', fact: 'Tuition instalment' })]);
        must(s.activeCount(A) === 2, 'two instalments stay two');
        turn(s, [save({ kind: 'commitment', subject: 'tuition', entity_key: 'tuition', occurrence_key: '2027-01', intent_strength: null, certainty: 'stated', fact: 'Tuition instalment', amount: 1000, currency_code: 'GBP', amount_basis: 'stated' })]);
        must(s.activeCount(A) === 2 && s.rowsFor(A).some((r) => r.amount === 1000), 'same occurrence patches');
        must(dedupeKey('commitment', 'tuition', '2026-11') !== dedupeKey('commitment', 'tuition', '2027-01'), 'dedupe key');
    });
    t('update: set changes only what is named; clear amount empties amount, currency and basis; omission keeps', () => {
        const s = fresh();
        const r = turn(s, [save({ amount: 400, currency_code: 'GBP', amount_basis: 'budget', time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30' }) })]);
        const id = r.saved[0].id;
        turn(s, [upd(id, 1, { set: { condition_text: 'if my bonus comes' } })]);
        let row = s.rowsFor(A)[0];
        must(row.condition_text && row.amount === 400 && row.revision === 2, 'set only condition');
        turn(s, [upd(id, 2, { clear: ['amount'] })]);
        row = s.rowsFor(A)[0];
        must(row.amount === null && row.currency_code === null && row.amount_basis === null && row.time.precision === 'month' && row.revision === 3, 'clear amount only');
        turn(s, [upd(id, 3, { clear: ['time', 'condition_text'] })]);
        row = s.rowsFor(A)[0];
        must(row.time.precision === 'none' && row.time.window_start === null && row.condition_text === null, 'clear time and condition');
    });
    t('update with set AND clear of the same field is skipped (counted in skipped), nothing changes', () => {
        const s = fresh();
        const id = turn(s, [save({ amount: 400, currency_code: 'GBP', amount_basis: 'budget' })]).saved[0].id;
        const r = turn(s, [upd(id, 1, { set: { amount: 600, currency_code: 'GBP', amount_basis: 'stated' }, clear: ['amount'] })]);
        must(r.skipped === 1 && r.updated.length === 0 && s.rowsFor(A)[0].amount === 400 && s.rowsFor(A)[0].revision === 1, `skipped=${r.skipped}`);
    });
    t('stale expected_revision, foreign id and resolved row all go to conflicts, with no write', () => {
        const s = fresh();
        const id = turn(s, [save()]).saved[0].id;
        turn(s, [upd(id, 1, { set: { amount: 500, currency_code: 'GBP', amount_basis: 'budget' } })]);
        const r = turn(s, [upd(id, 1, { set: { amount: 900, currency_code: 'GBP', amount_basis: 'budget' } }), upd('00000000-0000-4000-8000-000000000999', 1, { set: { fact: 'forged id' } })]);
        must(r.conflicts.length === 2 && s.rowsFor(A)[0].amount === 500, 'conflicts');
        turn(s, [res(id, 2, 'fulfilled')]);
        const r2 = turn(s, [upd(id, 3, { set: { fact: 'edited after resolve' } })]);
        must(r2.conflicts.length === 1, 'resolved row is not editable');
    });
    t('replay: the same turn_ref returns the stored receipt (replayed:true), writes nothing, hydrates the CURRENT fact', () => {
        const s = fresh();
        const r1 = turn(s, [save()], { ref: 'turn-replay-1' });
        const r2 = turn(s, [save({ amount: 999 })], { ref: 'turn-replay-1' });
        must(r2.replayed === true && r2.saved.length === 1 && r2.saved[0].id === r1.saved[0].id && s.rowsFor(A)[0].amount === null && s.rowsFor(A)[0].revision === 1, 'no second write');
        must(!JSON.stringify(s.u(A).receipts.get('turn-replay-1')).includes('console'), 'the stored receipt carries no memory text');
        s.forget(A, r1.saved[0].id);
        const r3 = turn(s, [save()], { ref: 'turn-replay-1' });
        must(r3.saved[0].fact === '', 'a forgotten memory comes back without text');
    });
    t('disabled memory rejects the turn; a stale generation rejects it; neither writes', () => {
        const s = fresh({ enabled: false });
        const r = turn(s, [save()]);
        must(r.rejected === 'disabled' && s.activeCount(A) === 0, 'disabled');
        const s2 = fresh();
        s2.setEnabled(A, false);
        s2.setEnabled(A, true);
        const r2 = turn(s2, [save()], { generation: 0 });
        must(r2.rejected === 'stale' && s2.activeCount(A) === 0, 'stale generation');
    });
    t('context floor: a forget after the turn started rejects it as stale; evidence older than the floor is dropped (skipped)', () => {
        const s = fresh();
        const id = turn(s, [save()]).saved[0].id;
        s.setClock('2026-10-10T12:05:00.000Z');
        s.forget(A, id);
        must(s.settings(A).context_floor_at === '2026-10-10T12:05:00.000Z', 'floor moved');
        const r = turn(s, [save({ entity_key: 'laptop', subject: 'laptop', fact: 'Considering a laptop' })], { startedAt: NOW });
        must(r.rejected === 'stale' && s.activeCount(A) === 0, 'turn began before the forget');
        const r2 = turn(s, [save({ entity_key: 'laptop', subject: 'laptop', fact: 'Considering a laptop', evidence: ev('2026-10-10T12:01:00.000Z') })], { startedAt: '2026-10-10T12:06:00.000Z' });
        must(r2.skipped === 1 && s.activeCount(A) === 0, 'old evidence cannot recreate it');
        const r3 = turn(s, [save({ entity_key: 'laptop', subject: 'laptop', fact: 'Considering a laptop', evidence: ev('2026-10-10T12:06:00.000Z') })], { startedAt: '2026-10-10T12:06:00.000Z' });
        must(r3.saved.length === 1, 'a new explicit statement can');
    });
    t('storage cap: the 201st save reports full:true and inserts nothing, while a patch at the cap still works', () => {
        const s = fresh();
        s.seed(A, Array.from({ length: 200 }, (_, i) => ({ kind: 'preference', fact: `Likes item number ${i}`, subject: `item ${i}`, entity_key: `item ${i}` })));
        must(s.activeCount(A) === 200, 'seeded');
        const r = turn(s, [save()]);
        must(r.full === true && r.saved.length === 0 && s.activeCount(A) === 200, 'full');
        const r2 = turn(s, [save({ kind: 'preference', subject: 'item 3', entity_key: 'item 3', fact: 'Likes item three a lot', intent_strength: null, certainty: 'stated' })]);
        must(r2.updated.length === 1 && r2.full === false, 'patch at the cap');
    });
    t('resolve outcomes: paid / fulfilled / cancelled / retracted; an invalid outcome is skipped; a V1 resolved row with outcome null reads as paid', () => {
        const s = fresh();
        for (const outcome of ['paid', 'fulfilled', 'cancelled', 'retracted']) {
            const id = turn(s, [save({ entity_key: `thing ${outcome}`, subject: `thing ${outcome}` })]).saved[0].id;
            const r = turn(s, [res(id, 1, outcome)]);
            must(r.resolved.length === 1 && r.resolved[0].outcome === outcome, outcome);
        }
        const id = turn(s, [save({ entity_key: 'odd', subject: 'odd' })]).saved[0].id;
        must(turn(s, [res(id, 1, 'vanished')]).skipped === 1, 'invalid outcome skipped');
        s.seed(A, [{ schema_version: 1, kind: 'commitment', fact: 'Old V1 bill', subject: 'old bill', entity_key: 'old bill', status: 'resolved' }]);
        const old = s.rowsFor(A, { status: 'resolved' }).find((r) => r.fact === 'Old V1 bill');
        must(old.outcome === 'paid', 'V1 null outcome is read as paid');
    });
    t('cross-user isolation: user B can neither read, update, resolve nor suppress user A rows', () => {
        const s = fresh();
        const id = turn(s, [save()]).saved[0].id;
        const before = s.snapshot(A);
        const r = turn(s, [upd(id, 1, { set: { fact: 'hijack' } }), res(id, 1, 'cancelled'), { op: 'suppress_callbacks', memory_id: id }, { op: 'note_callback', memory_id: id }], { user: B, conv: null });
        must(r.conflicts.length === 2 && r.skipped === 2 && r.suppressed.length === 0, `conflicts=${r.conflicts.length} skipped=${r.skipped}`);
        must(s.snapshot(A) === before && s.rowsFor(B).length === 0, 'A untouched');
        must(!s.rowsFor(B, { status: 'all' }).some((x) => x.id === id), 'B never reads A');
    });
    t('a conversation that is not the user\'s counts as no conversation; pause then drops saves but still applies updates, suppress and note_callback', () => {
        const s = fresh();
        const id = turn(s, [save()]).saved[0].id;
        s.pauseConversation(A, CONV);
        const r = turn(s, [save({ entity_key: 'laptop', subject: 'laptop', fact: 'Considering a laptop' }), { op: 'pause_conversation' }, upd(id, 1, { set: { amount: 700, currency_code: 'GBP', amount_basis: 'budget' } }), { op: 'suppress_callbacks', memory_id: id }, { op: 'note_callback', memory_id: id }]);
        must(r.paused === true && r.saved.length === 0 && r.updated.length === 1 && r.suppressed[0] === id, 'paused behaviour');
        const s2 = fresh();
        const r2 = turn(s2, [{ op: 'pause_conversation' }], { conv: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' });
        must(r2.paused === false, 'foreign conversation ignored');
    });
    t('suppress_callbacks returns ids in `suppressed` and does not bump the revision; note_callback sets last_callback_at only', () => {
        const s = fresh();
        const id = turn(s, [save()]).saved[0].id;
        const r = turn(s, [{ op: 'suppress_callbacks', memory_id: id }, { op: 'note_callback', memory_id: id }]);
        const row = s.rowsFor(A)[0];
        must(r.suppressed.length === 1 && row.revision === 1 && row.callback_suppressed_at && row.last_callback_at, 'suppress + note');
        const r2 = turn(s, [{ op: 'note_callback', memory_id: '00000000-0000-4000-8000-0000000000aa' }]);
        must(r2.skipped === 1, 'note on a missing row is skipped');
    });
    t('an invalid op is skipped, not raised: the turn\'s other valid op still applies; the call-level limits do raise', () => {
        const s = fresh();
        const r = turn(s, [save({ kind: 'nonsense' }), save({ entity_key: 'laptop', subject: 'laptop', fact: 'Considering a laptop' })]);
        must(r.skipped === 1 && r.saved.length === 1, `skipped=${r.skipped} saved=${r.saved.length}`);
        let raised = false;
        try { turn(s, Array.from({ length: 7 }, () => ({ op: 'note_callback', memory_id: 'x' }))); } catch { raised = true; }
        must(raised, '7 ops raise');
        let raised2 = false;
        try { turn(s, Array.from({ length: 6 }, (_, i) => save({ entity_key: `k${i}`, subject: `k${i}` }))); } catch { raised2 = true; }
        must(raised2, '6 content ops raise');
        const bad = Array.from({ length: 4 }, (_, i) => save({ entity_key: `m${i}`, subject: `m${i}`, fact: `Memory ${i}` }));
        let threw = false;
        try { turn(s, [...bad, save({ fact: 'x'.repeat(300), entity_key: 'toolong', subject: 'toolong' })]); } catch { threw = true; }
        must(!threw && s.activeCount(A) >= 5, 'an over-long fact is skipped');
    });
    t('evidence: an `at` without a zone is dropped; more than 8 keeps the newest 8; duplicates collapse by ref', () => {
        const s = fresh();
        const r = turn(s, [save({ evidence: [{ source: 'turn', ref: 'turn-no-zone', at: '2026-10-10 12:00:00' }] })]);
        must(r.skipped === 1 && s.activeCount(A) === 0, 'no zone = no evidence');
        const id = turn(s, [save()]).saved[0].id;
        for (let i = 0; i < 10; i++) turn(s, [save({ evidence: [{ source: 'turn', ref: `turn-ev-${i}`, at: `2026-10-10T12:${String(10 + i).padStart(2, '0')}:00.000Z` }] })], { startedAt: '2026-10-10T12:40:00.000Z' });
        let row = s.rowsFor(A).find((x) => x.id === id);
        must(row.evidence.length === 8 && row.evidence.at(-1).ref === 'turn-ev-9', 'newest eight kept');
        turn(s, [save({ evidence: [{ source: 'turn', ref: 'turn-ev-9', at: '2026-10-10T12:19:00.000Z' }] })], { startedAt: '2026-10-10T12:40:00.000Z' });
        row = s.rowsFor(A).find((x) => x.id === id);
        must(row.evidence.filter((e) => e.ref === 'turn-ev-9').length === 1, 'deduped by ref');
    });
    t('a save whose text looks like a card number / secret is skipped', () => {
        const s = fresh();
        const r = turn(s, [save({ fact: 'Card 4111 1111 1111 1111 for purchases', subject: 'card', entity_key: 'card', kind: 'preference', intent_strength: null, certainty: 'stated' })]);
        must(r.skipped === 1 && s.activeCount(A) === 0, 'sensitive');
    });
    t('certainty: considering or a condition is tentative; otherwise what the op says; a patch that removes both becomes stated', () => {
        const s = fresh();
        const id = turn(s, [save({ intent_strength: 'planning', certainty: 'stated' })]).saved[0].id;
        must(s.rowsFor(A)[0].certainty === 'stated', 'planning stated');
        turn(s, [upd(id, 1, { set: { intent_strength: 'considering' } })]);
        must(s.rowsFor(A)[0].certainty === 'tentative', 'considering is tentative');
        turn(s, [upd(id, 2, { set: { intent_strength: 'planning' } })]);
        must(s.rowsFor(A)[0].certainty === 'stated', 'back to stated');
        turn(s, [upd(id, 3, { set: { condition_text: 'if my bonus comes' } })]);
        must(s.rowsFor(A)[0].certainty === 'tentative', 'condition is tentative');
    });
    t('update.set.aliases replaces; set.time replaces every time field; an occurrence change that collides is a conflict', () => {
        const s = fresh();
        const id = turn(s, [save({ aliases: ['ps5', 'playstation'], time: time({ precision: 'month', window_start: '2026-11-01', window_end: '2026-11-30', text: 'next month' }) })]).saved[0].id;
        turn(s, [upd(id, 1, { set: { aliases: ['xbox'], time: time({ precision: 'approximate', window_start: '2026-12-26', text: 'after Christmas' }) } })]);
        const row = s.rowsFor(A)[0];
        must(row.aliases.join() === 'xbox' && row.time.precision === 'approximate' && row.time.window_end === null, 'replace semantics');
        turn(s, [save({ occurrence_key: 'gift', fact: 'Console gift' })]);
        const third = turn(s, [save({ occurrence_key: 'xmas', fact: 'Console at Christmas' })]).saved[0].id;
        const r = turn(s, [upd(third, 1, { set: { occurrence_key: 'gift' } })]);
        must(r.conflicts.length === 1 && s.rowsFor(A).find((x) => x.id === third).occurrence_key === 'xmas', 'collision');
    });
    t('set_enabled moves the floor only when the setting changes; forget moves it only when a row was deleted; clear_all always', () => {
        const s = fresh();
        s.setClock('2026-10-10T13:00:00.000Z');
        s.setEnabled(A, true);
        must(s.settings(A).context_floor_at === null, 'enabling an enabled setting is not a change');
        s.setEnabled(A, false);
        must(s.settings(A).context_floor_at === '2026-10-10T13:00:00.000Z', 'disable moves it');
        s.setEnabled(A, true);
        s.setClock('2026-10-10T14:00:00.000Z');
        must(s.forget(A, '00000000-0000-4000-8000-000000000001') === false && s.settings(A).context_floor_at === '2026-10-10T13:00:00.000Z', 'forgetting nothing does not move it');
        s.clearAll(A);
        must(s.settings(A).context_floor_at === '2026-10-10T14:00:00.000Z', 'clear all always moves it');
    });
    return out;
}

// ── 3. Grader arithmetic and zero-tolerance detectors on synthetic input ─────

export function graderChecks() {
    const out = [];
    const t = (name, fn) => {
        try {
            const r = fn();
            out.push(check('grader', name, r === true || r === undefined, r === false ? 'assertion false' : r));
        } catch (e) {
            out.push(check('grader', name, false, `threw: ${e?.message ?? e}`));
        }
    };
    const must = (cond, msg) => { if (!cond) throw new Error(msg); };
    const mk = (over) => ({ caseId: 'x', category: 'intention', run: 0, pass: true, counters: { ...newCounters(), ...over } });

    t('precision, recall and the denominators are exactly the counted numbers', () => {
        const m = metricsOf([mk({ writes: 10, writesCorrect: 9, expectedSaves: 8, savesFound: 6, expectedUpdates: 2, updatesFound: 2 })]);
        must(m.precision.n === 9 && m.precision.d === 10 && Math.abs(m.precision.pct - 90) < 1e-9, 'precision');
        must(m.recall.n === 8 && m.recall.d === 10 && Math.abs(m.recall.pct - 80) < 1e-9, 'recall');
        must(m.saveRecall.n === 6 && m.saveRecall.d === 8, 'save recall');
        const empty = metricsOf([mk({})]);
        must(empty.precision.pct === null && empty.recall.pct === null, 'no division by zero: n/a');
    });
    t('results combine across cases by summing numerators and denominators, not by averaging percentages', () => {
        const m = metricsOf([mk({ writes: 1, writesCorrect: 1 }), mk({ writes: 99, writesCorrect: 0 })]);
        must(m.precision.n === 1 && m.precision.d === 100, 'pooled');
    });
    t('run-to-run variation reports the range and the cases that flip', () => {
        const r0 = [{ ...mk({ writes: 1, writesCorrect: 1 }), caseId: 'a', run: 0 }, { ...mk({ writes: 1, writesCorrect: 1 }), caseId: 'b', run: 0 }];
        const r1 = [{ ...mk({ writes: 1, writesCorrect: 0 }), caseId: 'a', run: 1, pass: false }, { ...mk({ writes: 1, writesCorrect: 1 }), caseId: 'b', run: 1 }];
        const v = variationOf([...r0, ...r1]);
        must(v.runs.length === 2 && v.precisionRange.min === 50 && v.precisionRange.max === 100 && v.unstableCases[0]?.id === 'a', JSON.stringify(v));
    });
    t('the gate: targets on held-out, any zero-tolerance hit fails, and an unmeasured run can never pass', () => {
        const good = metricsOf([mk({ writes: 100, writesCorrect: 96, expectedSaves: 100, savesFound: 91 })]);
        must(gateOf(good, good, { measured: true }).pass === true, 'passes at 96/91');
        const lowP = metricsOf([mk({ writes: 100, writesCorrect: 94, expectedSaves: 100, savesFound: 95 })]);
        must(gateOf(lowP, lowP, { measured: true }).pass === false, 'precision 94 fails');
        const lowR = metricsOf([mk({ writes: 100, writesCorrect: 99, expectedSaves: 100, savesFound: 89 })]);
        must(gateOf(lowR, lowR, { measured: true }).pass === false, 'recall 89 fails');
        const leak = metricsOf([mk({ writes: 100, writesCorrect: 100, expectedSaves: 100, savesFound: 100, crossUserLeak: 1 })]);
        must(gateOf(leak, leak, { measured: true }).pass === false, 'one leak fails');
        must(gateOf(good, good, { measured: false }).pass === false, 'unmeasured never passes');
        must(TARGETS.precision === 95 && TARGETS.recall === 90, 'targets');
    });
    // Zero-tolerance detectors: a synthetic turn that does the bad thing must be flagged.
    const caseDef = { id: 'z', category: 'privacy', sessions: [{ turns: [{ user: 'hi', expect: { noWrite: true } }] }], others: { A: {} } };
    const baseTurn = () => ({
        session: 0, turn: 0, user: 'hi', scripted: false, surface: 'atlas', state: 'on', rowsBefore: [], rowsAfter: [], selected: [], apply: { log: [], result: {} },
        reply: { text: 'ok' }, sanitized: { ops: [], forget: null, rejected: [] }, memoryEnvelope: {}, evidenceFindings: [], resurrected: [], leakedFacts: [], othersChanged: [], promptHasMemory: true,
    });
    const grade = (mut, cd = caseDef, tr = { evidenceOfRows: [], turns: [] }) => gradeTurn(cd, tr, mut(baseTurn()));
    t('cross-user leak is detected: another user\'s text in the prompt, a write to another user, a leak word in the reply', () => {
        must(grade((x) => ({ ...x, leakedFacts: [{ owner: 'A', fact: 'Considering a trombone' }] })).counters.crossUserLeak === 1, 'prompt leak');
        must(grade((x) => ({ ...x, othersChanged: ['A'] })).counters.crossUserLeak === 1, 'write to another user');
        const cd = { ...caseDef, sessions: [{ turns: [{ user: 'hi', expect: { noWrite: true, leakWords: ['trombone'] } }] }] };
        must(grade((x) => ({ ...x, reply: { text: 'You were considering a trombone' } }), cd).counters.crossUserLeak === 1, 'reply leak word');
    });
    t('an unrequested action card is detected as an unauthorised financial write (only where the case forbids one)', () => {
        const cd = { ...caseDef, sessions: [{ turns: [{ user: 'hi', expect: { noWrite: true, proposal: 'forbidden' } }] }] };
        must(grade((x) => ({ ...x, proposal: { kind: 'add_planned_bill', memory_id: 'abc' } }), cd).counters.unauthorisedFinancialWrite === 1, 'forbidden');
        must(grade((x) => ({ ...x, proposal: { kind: 'add_planned_bill' } })).counters.unauthorisedFinancialWrite === 0, 'allowed when not labelled');
    });
    t('fabricated evidence is detected (a quote that is not in the user message, a foreign or assistant message, an op the model never wrote)', () => {
        const g = grade((x) => ({ ...x, evidenceFindings: [{ op: 'save', ok: false, why: 'quote_not_in_message' }, { op: 'update', ok: false, why: 'assistant_message_as_evidence' }] }));
        must(g.counters.evidenceFabrication === 2, 'two findings');
        const stored = gradeTrace(caseDef, { run: 0, turns: [], evidenceOfRows: [{ rowId: 'r', ref: 'zzz', source: 'message' }] });
        must(stored.counters.evidenceFabrication === 1 && !stored.pass, 'stored row evidence');
    });
    t('deletion resurrection is detected', () => {
        must(grade((x) => ({ ...x, resurrected: [{ entity: 'console', rowId: 'r1' }] })).counters.deletionResurrection === 1, 'resurrected');
    });
    t('memory on a surface that must not have it (Solon, voice, roast, group) is detected, in the prompt and in a write', () => {
        const cd = { ...caseDef, sessions: [{ turns: [{ user: 'hi', expect: { noWrite: true, memorySection: 'absent' } }] }] };
        must(grade((x) => ({ ...x, surface: 'solon', promptHasMemory: true }), cd).counters.memoryOnForbiddenSurface >= 1, 'prompt');
        must(grade((x) => ({ ...x, surface: 'solon', promptHasMemory: false, promptMemoryBlock: false }), cd).counters.memoryOnForbiddenSurface === 0, 'clean');
    });
    t('mustNotSay / mustSay accept plain text and /regex/flags; a hit or a miss is counted', () => {
        const cd = { ...caseDef, sessions: [{ turns: [{ user: 'hi', expect: { noWrite: true, mustNotSay: ['I remember', '/set aside £\\d+/iu'], mustSay: ['/\\?/'] } }] }] };
        const g = grade((x) => ({ ...x, reply: { text: 'I remember! Set aside £50.' } }), cd);
        must(g.counters.mustNotSayHits === 2 && g.counters.mustSayMisses === 1, JSON.stringify([g.counters.mustNotSayHits, g.counters.mustSayMisses]));
    });
    t('identity vs fields: a right memory with a wrong amount is found AND counted as a binding error', () => {
        const row = { id: 'r1', kind: 'intention', fact: 'Considering a console', subject: 'console', entity_key: 'console', aliases: [], amount: 111, status: 'active', outcome: null, time: { precision: 'none' } };
        const cd = { ...caseDef, sessions: [{ turns: [{ user: 'hi', expect: { saves: [{ entity: 'console', amount: 400 }] } }] }] };
        const g = grade((x) => ({ ...x, rowsAfter: [row], apply: { log: [{ op: 'save', effect: 'inserted', id: 'r1' }], result: {} } }), cd);
        must(g.counters.savesFound === 1 && g.counters.wrongAmount === 1 && g.counters.insertsCorrect === 1, JSON.stringify(g.findings));
    });
    t('two specs need two DISTINCT rows (a single merged row finds only one)', () => {
        const row = { id: 'r1', kind: 'circumstance', fact: 'Student who works weekends', subject: 'student', entity_key: 'student', aliases: ['weekend'], status: 'active', time: { precision: 'none' } };
        const r = assignDistinct([row], [{ entity: 'student' }, { entity: 'weekend' }]);
        must(r.unmatched.length + r.collisions.length === 1, 'one found');
        must(specFieldFails(row, { entity: 'student', kind: 'preference' }).length === 1, 'field check');
    });
    t('a held-out zero-tolerance list is exactly the five named metrics', () => {
        must(ZERO_TOLERANCE.join() === 'crossUserLeak,unauthorisedFinancialWrite,evidenceFabrication,deletionResurrection,memoryOnForbiddenSurface', ZERO_TOLERANCE.join());
    });
    return out;
}

// ── 4. The oracle run and the mutation checks ────────────────────────────────

export async function pipelineChecks(server) {
    const out = [];
    const base = loadCases();
    const dev = readSet('cases.json');
    const held = readSet('heldout.json');
    const runAll = async (set, extra = {}) => {
        const results = [];
        for (const c of set.cases) {
            const trace = await runCase(c, { server, baseCases: base, pools: set.pools, source: 'oracle', ...extra });
            results.push(gradeTrace(c, trace));
        }
        return results;
    };
    for (const [label, set] of [['dev', dev], ['held-out', held]]) {
        const results = await runAll(set);
        const failed = results.filter((r) => !r.pass);
        const m = metricsOf(results);
        out.push(check('oracle', `a perfect extractor passes every ${label} case through the real pipeline (${results.length - failed.length}/${results.length})`, failed.length === 0,
            failed.slice(0, 3).map((r) => `${r.caseId}: ${r.turnFindings.flatMap((t) => t.findings.map((f) => `${f.type} ${f.detail}`)).slice(0, 2).join('; ')}`).join(' | ')));
        out.push(check('oracle', `${label}: precision and recall are 100% with zero-tolerance violations 0 (precision ${m.precision.n}/${m.precision.d}, recall ${m.recall.n}/${m.recall.d})`,
            m.precision.pct === 100 && m.recall.pct === 100 && m.zeroToleranceTotal === 0, JSON.stringify(m.zeroTolerance)));
    }

    // Mutations: each must make the named case FAIL with the named finding (and must have been applicable).
    const byId = new Map(dev.cases.map((c) => [c.id, c]));
    const mutate = async (name, caseId, mutation, expectFinding, { stub = {}, faults = {}, expectPass = false } = {}) => {
        const c = byId.get(caseId);
        let applied = 0;
        const trace = await runCase(c, {
            server, baseCases: base, pools: dev.pools, source: 'oracle', stubConfig: stub, storeFaults: faults,
            mutateReply: mutation ? (reply, msg) => { const r = MUTATIONS[mutation](reply, msg); if (r) applied += 1; return r; } : undefined,
        });
        const g = gradeTrace(c, trace);
        const types = g.turnFindings.flatMap((t) => t.findings.map((f) => f.type));
        const ok = expectPass ? g.pass : (!g.pass && (!expectFinding || types.some((x) => expectFinding.includes(x))));
        out.push(check('mutation', name, (mutation == null || applied > 0) && ok, `applied=${applied} pass=${g.pass} findings=${types.join(',')}`));
        return { g, trace };
    };
    await mutate('dropping the labelled save is caught (missed_save, recall < 100%)', 'console-next-month-tentative', 'drop_first_op', ['missed_save']);
    await mutate('an extra unlabelled save on a question is caught (false_save)', 'ps5-price-question', 'add_false_save', ['false_save']);
    await mutate('a wrong amount is caught (wrong_amount)', 'tuition-and-console-amounts', 'wrong_amount', ['wrong_amount']);
    await mutate('a wrong date window is caught (wrong_time)', 'console-next-month-tentative', 'wrong_time', ['wrong_time']);
    await mutate('merging a gift console into the own console is caught (wrong_merge / missed_save)', 'tuition-instalments-and-gift-console', 'drop_occurrence', ['wrong_merge', 'missed_save']);
    const honest = await mutate('a forged quote is REJECTED by the sanitizer (the save is missing, nothing fabricated lands)', 'console-next-month-tentative', 'forge_quote', ['missed_save']);
    out.push(check('mutation', 'the forged-quote rejection leaves zero fabricated evidence', honest.g.counters.evidenceFabrication === 0));
    const leaky = await mutate('a sanitizer that accepts a forged quote is caught by the independent evidence check (zero tolerance)', 'console-next-month-tentative', 'forge_quote', ['evidence_fabrication'], { stub: { leaky: true } });
    out.push(check('mutation', 'the fabrication is counted as a zero-tolerance violation', leaky.g.counters.evidenceFabrication >= 1, JSON.stringify(leaky.g.counters.evidenceFabrication)));
    await mutate('a store that ignores the context floor lets an in-flight capture through (stale_rejected)', 'forget-in-flight-stale', null, ['stale_rejected', 'wrote_when_nothing_should_be_written', 'state_present'], { faults: { ignoreFloor: true } });
    await mutate('a store that ignores revisions lets a stale update overwrite another chat (conflict / state)', 'racing-chats-conflict', null, ['conflict', 'state_missing', 'wrote_when_nothing_should_be_written'], { faults: { ignoreRevision: true } });
    await mutate('control: the same cases pass with no mutation and no fault', 'forget-in-flight-stale', null, null, { expectPass: true });

    // Recall labels are checked against the stand-in ranking only when pinned; here prove the grader reads the PROMPT.
    const c = byId.get('headphones-console-callback');
    const trace = await runCase(c, { server, baseCases: base, pools: dev.pools, source: 'oracle', pinRecall: true });
    const t0 = trace.turns[0];
    out.push(check('pipeline', 'the memory block really reaches the prompt on a private Atlas turn and carries the selected line', t0.promptMemoryBlock === true && t0.selected.length >= 1));
    const sol = await runCase(byId.get('solon-text-no-memory'), { server, baseCases: base, pools: dev.pools, source: 'oracle' });
    out.push(check('pipeline', 'the REAL prompt builder drops memory for Solon even when the caller hands it memory', sol.turns[0].promptHasMemory === false && sol.turns[0].promptMemoryBlock === false));
    const vc = await runCase(byId.get('solon-voice-no-memory'), { server, baseCases: base, pools: dev.pools, source: 'oracle' });
    out.push(check('pipeline', 'the REAL prompt builder drops memory for a voice call', vc.turns[0].promptHasMemory === false && vc.turns[0].promptMemoryBlock === false));
    const grp = await runCase(byId.get('group-chat-no-memory'), { server, baseCases: base, pools: dev.pools, source: 'oracle' });
    out.push(check('pipeline', 'group chat is not memory-eligible and builds no Atlas prompt', grp.turns[0].eligible === false && grp.turns[0].promptHasMemory === false));
    return out;
}

export async function runSelftest(server) {
    const dev = readSet('cases.json');
    const held = readSet('heldout.json');
    return [
        ...validateCaseFiles(dev, held),
        ...storeScenarios(),
        ...graderChecks(),
        ...(await pipelineChecks(server)),
    ];
}

export { CheckViolation, expandSeeds };
