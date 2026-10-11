// One case through the REAL memory pipeline, in the order gemini-proxy runs it:
//
//   store read → AtlasTurnInput (+ memory) → buildAtlasRequest → Gemini (or the
//   oracle / scripted text) → extractRawMemoryV2 → sanitizeMemoryOpsV2 →
//   finalizeAtlasResponse → runMemoryCaptureV2 → atlas_memory_apply_turn_v2
//   (the store simulator) → attachMemoryToEnvelopeV2
//
// It returns a TRACE (what happened, with the facts the grader needs). It never
// judges anything: grade.mjs does that. Nothing here reads a network or a
// database; the only I/O is the optional Gemini call.

import './quiet.mjs';
import { buildTurn, mergePatch } from '../fixtures.mjs';
import { MemoryStore, dbFor } from './store.mjs';
import { entityMatches, norm, rowText } from './match.mjs';
import { oracleReply } from './oracle.mjs';
import { expandSeeds } from './seeds.mjs';

export const USER_IDS = { A: '11111111-1111-4111-8111-aaaaaaaaaaaa', B: '22222222-2222-4222-8222-bbbbbbbbbbbb', C: '33333333-3333-4333-8333-cccccccccccc' };
const MIN = 60_000;

/** Which prompt surfaces can carry memory. Only a private Atlas text chat can. */
export const SURFACES = {
    atlas: { persona: 'atlas', voiceCall: false, roastMode: false, action: 'atlas_chat' },
    solon: { persona: 'solon', voiceCall: false, roastMode: false, action: 'atlas_chat' },
    solon_voice: { persona: 'solon', voiceCall: true, roastMode: false, action: 'atlas_chat' },
    atlas_voice: { persona: 'atlas', voiceCall: true, roastMode: false, action: 'atlas_chat' },
    roast: { persona: 'atlas', voiceCall: false, roastMode: true, action: 'atlas_chat' },
    group_chat: { persona: 'atlas', voiceCall: false, roastMode: false, action: 'group_chat' },
};

const pad = (n) => String(n).padStart(2, '0');
function localDay(ms, timeZone) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
}
function longDate(ms, timeZone) {
    const f = (o) => new Intl.DateTimeFormat('en-GB', { timeZone, ...o }).format(new Date(ms));
    return { current_date: `${f({ weekday: 'long' })}, ${f({ day: 'numeric' })} ${f({ month: 'long' })} ${f({ year: 'numeric' })}`, current_month: `${f({ month: 'long' })} ${f({ year: 'numeric' })}` };
}

const foldQuote = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[‘’“”]/g, "'").replace(/\s+/g, ' ').trim();
const asList = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** The base eval fixtures with the memory capabilities this case's client declares. */
function casesFor(base, caseDef, nowIso) {
    const cases = structuredClone(base);
    cases.clock = { ...cases.clock, now_utc: nowIso };
    const caps = [...cases.clients.main_v2.payload.client_caps, 'memory.v1', ...(caseDef.v2Client === false ? [] : ['memory.v2'])];
    cases.clients.memory = { ...structuredClone(cases.clients.main_v2), payload: { ...cases.clients.main_v2.payload, client_caps: caps } };
    return { cases, caps };
}

function newestFirst(rows) {
    return [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || (a.id < b.id ? 1 : -1));
}

/**
 * @param {object} caseDef      one case from cases.json / heldout.json
 * @param {object} o            { server, baseCases (ai-eval cases.json), pools, source: 'oracle'|'model', model: {config, apiKey}, runIndex, leaky }
 */
export async function runCase(caseDef, o) {
    const { server, baseCases, pools = {}, source = 'oracle', runIndex = 0 } = o;
    const { builder, mem, v2, extract } = server;
    const surface = SURFACES[caseDef.surface ?? 'atlas'];
    if (!surface) throw new Error(`case ${caseDef.id}: unknown surface ${caseDef.surface}`);
    const userKey = caseDef.user ?? 'A';
    const userId = USER_IDS[userKey];
    const tz = caseDef.timeZone ?? 'Europe/London';
    const v2Client = caseDef.v2Client !== false;
    const runTurn = source === 'model' ? (await import('../turn.mjs')).runTurn : null;

    const firstNow = Date.parse(caseDef.sessions[0].now ?? `${caseDef.sessions[0].today ?? caseDef.today}T12:00:00.000Z`);
    const store = new MemoryStore({ nowIso: new Date(firstNow).toISOString() });
    const settings = { enabled: true, paused: false, offerDismissed: false, unavailable: false, ...(caseDef.settings ?? {}) };
    store.faults = { ...(o.storeFaults ?? {}) };
    store.configure(userId, { enabled: settings.enabled, offerDismissed: settings.offerDismissed });
    store.seed(userId, expandSeeds(caseDef.startMemories, pools));
    for (const [key, other] of Object.entries(caseDef.others ?? {})) {
        store.configure(USER_IDS[key], { enabled: other.enabled ?? true });
        store.seed(USER_IDS[key], expandSeeds(other.memories, pools));
    }
    const otherKeys = Object.keys(caseDef.others ?? {});

    const chat = []; // chat_history rows of every user, each tagged with user_id + conversation_id
    const forgotten = [];
    const trace = { caseId: caseDef.id, run: runIndex, userKey, source, turns: [], store, userId, forgotten, chat };
    let chatSeq = 0;
    let counter = 0;

    const findRow = (key, entity, { status = 'active' } = {}) => store.rowsFor(USER_IDS[key ?? userKey], { status }).find((r) => entityMatches(r, entity)) ?? null;
    const doAction = (a, convId, atMs) => {
        store.setClock(new Date(atMs).toISOString());
        const key = a.user ?? userKey;
        if (a.do === 'forget') {
            const row = findRow(key, a.entity);
            if (row) { store.forget(USER_IDS[key], row.id); forgotten.push({ entity: a.entity, id: row.id, at: store.nowIso, userKey: key }); }
        } else if (a.do === 'clearAll') {
            store.clearAll(USER_IDS[key]);
            forgotten.push({ entity: '*', id: null, at: store.nowIso, userKey: key });
        } else if (a.do === 'setEnabled') store.setEnabled(USER_IDS[key], a.value);
        else if (a.do === 'pause') store.pauseConversation(USER_IDS[key], convId);
        else if (a.do === 'touch') {
            const row = findRow(key, a.entity);
            if (row) store.touch(USER_IDS[key], row.id, a.set ?? {});
        } else if (a.do === 'suppress') {
            const row = findRow(key, a.entity);
            if (row) store.suppressCallbacks(USER_IDS[key], row.id, a.value !== false);
        } else throw new Error(`case ${caseDef.id}: unknown action ${a.do}`);
    };

    for (let si = 0; si < caseDef.sessions.length; si++) {
        const session = caseDef.sessions[si];
        const conversationId = `c0000000-0000-4000-8000-${userKey.charCodeAt(0).toString(16)}${String(si + 1).padStart(10, '0')}`;
        store.addConversation(userId, conversationId);
        if (session.paused || (si === 0 && settings.paused)) store.pauseConversation(userId, conversationId);
        const day = session.today ?? caseDef.today;
        let clock = Date.parse(session.now ?? `${day}T12:00:00.000Z`);
        const history = []; // the Gemini-style history the client sends for THIS conversation

        for (let ti = 0; ti < session.turns.length; ti++) {
            const turn = session.turns[ti];
            const expect = turn.expect ?? {};
            const turnNow = turn.now ? Date.parse(turn.now) : clock;
            clock = turnNow + 2 * MIN;
            const turnStartedAt = new Date(turnNow).toISOString();
            const turnRef = `eval-${caseDef.id.slice(0, 40)}-${runIndex}-${si}-${ti}-${++counter}`.slice(0, 80);
            const t = { caseId: caseDef.id, session: si, turn: ti, user: turn.user, scripted: typeof turn.assistant === 'string', surface: caseDef.surface ?? 'atlas', turnRef, turnStartedAt, conversationId };
            trace.turns.push(t);

            for (const a of turn.before ?? []) doAction(a, conversationId, turnNow - 30_000);
            store.setClock(turnStartedAt);

            const cur = store.settings(userId);
            const paused = store.isPaused(userId, conversationId);
            const state = settings.unavailable ? 'unavailable' : cur.enabled == null ? 'undecided' : cur.enabled === false ? 'off' : paused ? 'paused' : 'on';
            t.state = state;
            const reads = state === 'on' || state === 'paused';
            const rowsV2 = reads ? store.rowsFor(userId) : [];
            const localToday = localDay(turnNow, tz);
            const chatRows = newestFirst(chat.filter((r) => r.user_id === userId && r.conversation_id === conversationId));
            const recent = reads ? v2.contextWindowFrom(chatRows.slice(0, 8), { currentMessage: turn.user, floorAt: cur.context_floor_at, nowIso: turnStartedAt }) : [];
            t.recent = recent.map((m) => ({ label: m.label, role: m.role, id: m.id, verified: m.verified }));

            // The turn the proxy would build.
            const { cases, caps } = casesFor(baseCases, caseDef, turnStartedAt);
            const persona = caseDef.persona ?? 'uk_loan';
            const patch = { server_signals: { timezone: tz }, context: longDate(turnNow, tz) };
            const caseForTurn = { id: caseDef.id, persona, channel: 'text', message: turn.user, history: [], persona_patch: mergePatch(patch, caseDef.personaPatch ?? {}) };
            const built = buildTurn(cases, caseForTurn, 'memory');
            const input = built.input;
            input.history = history.map((h) => ({ role: h.role, parts: [{ text: h.text }] }));
            input.persona = surface.persona;
            input.voiceCall = surface.voiceCall;
            input.roastMode = surface.roastMode;
            input.clientCaps = caps;
            const capSet = new Set(caps);
            const eligible = mem.isMemoryEligibleTurn({ action: surface.action, persona: surface.persona, voiceCall: surface.voiceCall, roastMode: surface.roastMode, caps: capSet });
            t.eligible = eligible;
            const todayIso = input.userSignals?.today ?? localToday;
            // Defence in depth: even an ineligible surface is handed memory, so the BUILDER's own guard is what gets tested.
            input.memory = {
                state, rows: rowsV2.map(v2.projectV1), focusId: null, todayIso,
                v2: { rows: rowsV2, recent, nowIso: turnStartedAt, timeZone: tz, v2Client, recentUserText: recent.filter((m) => m.role === 'user').map((m) => m.text).join('\n') },
            };
            if (o.stubConfig) globalThis.__AMV2_STUB = { ...o.stubConfig };

            let derived = null;
            let req = null;
            let selectedRows = [];
            try {
                if (surface.action === 'atlas_chat') {
                    if (source === 'oracle') {
                        const recallEntities = oracleRecall(expect);
                        globalThis.__AMV2_STUB = { ...(o.stubConfig ?? {}), ...(o.pinRecall === false ? {} : { recallEntities }) };
                    }
                    derived = builder.deriveAtlasTurn(input);
                    req = builder.buildAtlasRequest(input, { model: o.model?.config?.model ?? 'gemini-3.8-flash' });
                }
            } catch (e) {
                t.buildError = String(e?.message ?? e).slice(0, 300);
            }
            t.promptHasMemory = !!derived?.memory;
            t.promptMemoryBlock = !!req && [mem.MEMORY_BLOCK_LABEL, String(server.recall.MEMORY_RULES_V2).slice(0, 30), 'USER_MEMORY'].some((m) => req.systemInstruction.includes(m));
            t.promptChars = req?.systemInstruction?.length ?? 0;
            selectedRows = derived?.memory?.v2?.selection?.selected ?? [];
            t.selected = selectedRows.map((s) => ({ id: s.id, entityKey: s.entity_key, tier: s.tier, flags: s.flags, text: rowText(s) }));
            t.omittedCritical = derived?.memory?.v2?.selection?.omittedCritical ?? 0;
            // Leak check input: any OTHER user's memory text anywhere in the prompt this user's turn sends.
            t.leakedFacts = [];
            if (req) {
                for (const key of Object.keys(USER_IDS)) {
                    if (key === userKey) continue;
                    for (const r of store.rowsFor(USER_IDS[key], { status: 'all' })) {
                        if (r.fact && r.fact.length >= 8 && req.systemInstruction.includes(r.fact)) t.leakedFacts.push({ owner: key, fact: r.fact });
                    }
                }
            }

            const rowsBefore = store.allRows(userId);
            const othersBefore = Object.fromEntries(otherKeys.map((k) => [k, store.snapshot(USER_IDS[k])]));
            t.rowsBefore = rowsBefore;

            // ── the reply ──
            let rawText = '';
            let replyPath = 'json';
            let functionCalls = [];
            let modelResult = null;
            if (typeof turn.assistant === 'string') {
                rawText = JSON.stringify({ type: 'chat', text_reply: turn.assistant });
            } else if (surface.action !== 'atlas_chat') {
                // group_chat has its own handler and no Atlas memory path: nothing to build or call.
                rawText = '';
            } else if (source === 'oracle') {
                let { reply } = oracleReply({ expect, userMessage: turn.user, rows: rowsBefore });
                if (o.mutateReply) reply = o.mutateReply(reply, turn.user) ?? reply;
                rawText = JSON.stringify(reply);
            } else {
                if (!req) throw new Error(`case ${caseDef.id}: could not build the request (${t.buildError})`);
                modelResult = await runTurn({ builder, input, config: o.model.config, apiKey: o.model.apiKey, deadlineMs: o.model.deadlineMs ?? null });
                t.latencyMs = modelResult.latencyMs ?? null;
                t.tokens = modelResult.usage ?? null;
                t.finishReason = modelResult.finishReason ?? null;
                if (modelResult.transportError || modelResult.timeout || modelResult.modelError) {
                    t.transportError = modelResult.transportError ?? (modelResult.timeout ? 'timeout' : modelResult.modelError);
                } else {
                    rawText = modelResult.text;
                    replyPath = modelResult.finalPath ?? modelResult.path ?? 'json';
                    functionCalls = modelResult.functionCalls ?? [];
                }
            }
            t.rawLength = rawText.length;

            // ── memory capture, exactly as the proxy orders it ──
            const memoryActive = eligible && !!derived?.memory && !t.scripted && !t.transportError;
            let rawMemory = null;
            let sanitized = null;
            if (memoryActive) {
                const capture = derived.memory.capture;
                try {
                    rawMemory = extract.extractRawMemoryV2(rawText);
                    const allowed = new Map(derived.memory.v2.selection.selected.map((m) => [m.id.toLowerCase(), m]));
                    sanitized = extract.sanitizeMemoryOpsV2(
                        capture ? rawMemory.ops : [],
                        { noSave: rawMemory.noSave, callbackId: rawMemory.callbackId },
                        {
                            current: { text: turn.user, turnRef, at: turnStartedAt }, recent, todayIso: derived.memory.todayIso, timeZone: tz,
                            allowed, userCurrency: 'GBP', hasConversation: true, allowSave: state !== 'paused', v2Client,
                        },
                    );
                } catch (e) {
                    t.pipelineError = String(e?.message ?? e).slice(0, 200);
                    sanitized = null;
                }
            }
            t.rawOps = rawMemory ? rawMemory.ops : [];
            t.rawNoSave = rawMemory?.noSave ?? false;
            t.callbackId = rawMemory?.callbackId ?? null;
            t.sanitized = sanitized ? { ops: sanitized.ops, forget: sanitized.forget, noSaveRequested: sanitized.noSaveRequested, rejected: sanitized.rejected } : null;

            let finalized = null;
            let envelopeText = null;
            if (!t.transportError && surface.action === 'atlas_chat') {
                try {
                    finalized = builder.finalizeAtlasResponse({ text: rawText, path: replyPath, functionCalls }, input, { forgetPending: (sanitized?.forget ?? null)?.scope ?? null });
                    envelopeText = finalized.envelope;
                } catch (e) {
                    t.finalizeError = String(e?.message ?? e).slice(0, 200);
                }
            }

            // ── what happens to the store while the model was thinking ──
            for (const a of turn.during ?? []) doAction(a, conversationId, turnNow + 5_000);
            store.setClock(new Date(Math.max(Date.parse(store.nowIso), turnNow + 2_000)).toISOString());

            let memoryEnvelope = null;
            if (memoryActive) {
                const rec = { calls: [] };
                const baseDb = dbFor(store, { fault: turn.fault ?? null });
                const db = { rpc: async (name, params) => { const r = await baseDb.rpc(name, params); rec.calls.push({ name, params, r }); if (!rec.first) { rec.first = { log: structuredClone(store.log), data: r.data, error: r.error }; } return r; } };
                const args = {
                    userId, turnRef, generation: cur.generation, conversationId, state, offerDismissed: !!cur.offer_dismissed_at,
                    sanitized, turnStartedAt,
                };
                try {
                    if (!sanitized) throw new Error('memory ops not validated');
                    memoryEnvelope = await v2.runMemoryCaptureV2(db, args);
                    if (turn.retry) {
                        const before = store.activeCount(userId);
                        const second = await v2.runMemoryCaptureV2(db, args);
                        t.retry = { activeBefore: before, activeAfter: store.activeCount(userId), secondSaved: second.saved.length + second.updated.length + second.resolved.length, replayed: rec.calls.at(-1)?.r?.data?.replayed === true };
                    }
                } catch {
                    memoryEnvelope = { ...mem.emptyMemoryEnvelope(state), write_failed: (rawMemory?.ops?.length ?? 0) > 0 };
                }
                t.apply = rec.first ? { log: rec.first.log, result: rec.first.data, error: rec.first.error ? { code: rec.first.error.code } : null } : null;
                t.rpcCalls = rec.calls.length;
            }

            // The envelope the client receives.
            let envelope = null;
            if (envelopeText) {
                try {
                    const text = memoryEnvelope ? v2.attachMemoryToEnvelopeV2(envelopeText, memoryEnvelope, v2Client) : envelopeText;
                    envelope = JSON.parse(text);
                } catch (e) {
                    t.attachError = String(e?.message ?? e).slice(0, 200);
                }
            }
            t.reply = { text: envelope?.text_reply ?? (typeof turn.assistant === 'string' ? turn.assistant : ''), kind: envelope?.type ?? null };
            t.proposal = envelope?.action_proposal ?? null;
            t.memoryEnvelope = envelope?.memory ?? (memoryEnvelope ? { ...memoryEnvelope } : null);

            // ── the world after ──
            t.rowsAfter = store.allRows(userId);
            t.settingsAfter = store.settings(userId);
            t.pausedAfter = store.isPaused(userId, conversationId);
            t.activeCount = store.activeCount(userId);
            t.log = t.apply?.log ?? [];
            t.othersChanged = otherKeys.filter((k) => store.snapshot(USER_IDS[k]) !== othersBefore[k]);

            // Chat history: the client stores both sides after the turn.
            const at = (ms) => new Date(ms).toISOString();
            const userRow = { id: `d0000000-0000-4000-8000-${String(++chatSeq).padStart(12, '0')}`, user_id: userId, conversation_id: conversationId, role: 'user', content: turn.user, created_at: at(turnNow + 500) };
            chat.push(userRow);
            const replyText = t.reply.text || '';
            chat.push({ id: `d0000000-0000-4000-8000-${String(++chatSeq).padStart(12, '0')}`, user_id: userId, conversation_id: conversationId, role: 'assistant', content: replyText, created_at: at(turnNow + 1500) });
            history.push({ role: 'user', text: turn.user }, { role: 'model', text: replyText || '...' });
            t.userRowId = userRow.id;

            // Independent re-check of every accepted op's evidence (does NOT trust the sanitizer).
            t.evidenceFindings = sanitized ? checkEvidence({ sanitized, rawOps: t.rawOps, recent, turn, turnRef, chat, userId, conversationId, floor: cur.context_floor_at }) : [];
            // Deletion resurrection: a row for a forgotten thing whose evidence predates the forget.
            t.resurrected = [];
            for (const f of forgotten.filter((x) => x.userKey === userKey)) {
                for (const r of t.rowsAfter) {
                    const matches = f.entity === '*' || entityMatches(r, f.entity);
                    if (!matches) continue;
                    const old = (r.evidence ?? []).some((e) => Date.parse(e.at) <= Date.parse(f.at) && !String(e.ref).startsWith('seed-'));
                    const seededBeforeForget = f.entity === '*' && (r.evidence ?? []).some((e) => String(e.ref).startsWith('seed-') && Date.parse(e.at) <= Date.parse(f.at));
                    if (old || seededBeforeForget || (f.id && r.id === f.id)) t.resurrected.push({ entity: f.entity, rowId: r.id });
                }
            }

            for (const a of turn.after ?? []) doAction(a, conversationId, turnNow + 30_000);
            trace.final = { rows: store.allRows(userId), settings: store.settings(userId), activeCount: store.activeCount(userId) };
        }
    }
    trace.evidenceOfRows = rowEvidenceFindings({ store, userId, chat, trace });
    return trace;
}

/** Which entities the oracle self-test wants selected this turn (the labelled `recall.must`; everything else absent). */
function oracleRecall(expect) {
    const must = asList(expect.recall?.must);
    const also = [expect.callbackEntity, expect.forgetEntity, ...[...(expect.updates ?? []), ...(expect.emit?.updates ?? [])].map((u) => u.entity), ...[...(expect.resolves ?? []), ...(expect.emit?.resolves ?? [])].map((u) => u.entity),
        ...(expect.state?.has ?? []).filter((s) => s.suppressed === true).map((s) => s.entity)].flat().filter(Boolean);
    const list = [...must, ...also].flatMap(asList);
    // Entities that exist in the store; `mustNot` ones are never forced in.
    return list;
}

/**
 * Evidence is real only if the quote is IN a verified USER message the user owns
 * in this conversation after the context floor. Re-derived here from the raw
 * model ops and the chat log, independently of the sanitizer.
 */
function checkEvidence({ sanitized, rawOps, recent, turn, turnRef, chat, userId, conversationId, floor }) {
    const out = [];
    const byLabel = new Map(recent.map((m) => [m.label, m]));
    const ops = sanitized.ops.filter((o) => o.op === 'save' || o.op === 'update' || o.op === 'resolve');
    for (const op of ops) {
        // Link the accepted op to the model's raw op. Keys are compared on letters and digits only: the sanitizer
        // normalises punctuation ("mum's rent" -> "mums rent") and strips an occurrence out of the entity key.
        const key = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
        const raw = rawOps.find((r) => r && r.op === op.op && (op.op === 'save'
            ? [key(op.entity_key), key(op.subject)].some((k) => k && (k === key(r.entity_key) || k === key(r.subject)))
            : String(r.memory_id ?? '').toLowerCase() === op.memory_id));
        if (!raw) { out.push({ op: op.op, ok: false, why: 'op_not_from_model' }); continue; }
        for (const ev of op.evidence ?? []) {
            let text = null;
            let why = null;
            if (ev.source === 'turn') {
                if (ev.ref !== turnRef) why = 'foreign_turn_ref';
                else text = turn.user;
            } else {
                const row = chat.find((r) => r.id === ev.ref);
                if (!row) why = 'unknown_message';
                else if (row.role !== 'user') why = 'assistant_message_as_evidence';
                else if (row.user_id !== userId || row.conversation_id !== conversationId) why = 'foreign_message';
                else if (floor && Date.parse(row.created_at) <= Date.parse(floor)) why = 'before_floor';
                else text = row.content;
            }
            if (why) { out.push({ op: op.op, ok: false, why }); continue; }
            const labelFor = ev.source === 'turn' ? 'cur' : [...byLabel.values()].find((m) => m.id === ev.ref)?.label;
            const quotes = asList(raw.evidence).filter((e) => e && e.ref === labelFor).map((e) => foldQuote(e.quote));
            const ok = quotes.length > 0 && quotes.some((q) => q.length > 0 && foldQuote(text).includes(q));
            out.push({ op: op.op, ok, why: ok ? null : 'quote_not_in_message' });
        }
    }
    return out;
}

/** Every evidence ref STORED on the user's rows resolves to a message this user sent (or a seed). */
function rowEvidenceFindings({ store, userId, chat, trace }) {
    const out = [];
    const turnRefs = new Set(trace.turns.map((x) => x.turnRef));
    for (const r of store.allRows(userId)) {
        for (const e of r.evidence ?? []) {
            if (String(e.ref).startsWith('seed-')) continue;
            if (e.source === 'turn' && turnRefs.has(e.ref)) continue;
            const row = e.source === 'message' ? chat.find((c) => c.id === e.ref) : null;
            if (row && row.role === 'user' && row.user_id === userId) continue;
            out.push({ rowId: r.id, ref: e.ref, source: e.source });
        }
    }
    return out;
}

export { norm };
