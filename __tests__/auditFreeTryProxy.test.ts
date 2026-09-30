// gemini-proxy 'ai_insights': the one lifetime free Strategic Audit and the
// facts-based prompt. Source guards for the wiring the pure-module tests
// (auditFacts.test.ts) cannot see, in the style of geminiProxyNonAtlasActions:
// the gate spends the one lifetime audit (through begin_free_audit, which calls
// consume_free_try for 'audit_free_lifetime' in the same transaction that records
// the durable free_audit_results row) only for a non-Pro user who sent
// use_free_audit === true, fails closed, hands the try back AND deletes the
// reservation on every failure path, replays a stored audit instead of spending
// again, and the legacy prompt survives for builds without facts.

import fs from 'fs';
import path from 'path';
import {
    AUDIT_FREE_TRY_ACTION,
    classifyFreeAuditBegin,
    FREE_AUDIT_PENDING_STALE_SECS,
    freeAuditNeedsLimiter,
    freeAuditSavedAt,
    persistFreeAudit,
    readFreeAuditSavedAt,
} from '../supabase/functions/_shared/auditFacts';

const proxy = fs.readFileSync(path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'), 'utf8');
const auditFactsSource = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/_shared/auditFacts.ts'),
    'utf8',
);

const GATE_START = "} else if (action === 'ai_insights') {";
const GATE_END = '} else if (PRO_ACTIONS.has(action)) {';

function gate(): string {
    const start = proxy.indexOf(GATE_START);
    expect(start).toBeGreaterThan(-1);
    const end = proxy.indexOf(GATE_END, start);
    expect(end).toBeGreaterThan(start);
    return proxy.slice(start, end);
}

function caseBody(action: string): string {
    const start = proxy.indexOf(`            case '${action}': {`);
    expect(start).toBeGreaterThan(-1);
    const next = proxy.indexOf("\n            case '", start + 10);
    return proxy.slice(start, next === -1 ? proxy.indexOf('\n            default:', start) : next);
}

describe('ai_insights free-try gate', () => {
    it('sits after the scan branch and BEFORE the generic Pro check, and ai_insights stays a Pro action', () => {
        const scan = proxy.indexOf("if (action === 'scan_transactions') {");
        const audit = proxy.indexOf(GATE_START);
        const pro = proxy.indexOf(GATE_END);
        expect(scan).toBeGreaterThan(-1);
        expect(audit).toBeGreaterThan(scan);
        expect(pro).toBeGreaterThan(audit);
        const proActions = proxy.slice(proxy.indexOf('const PRO_ACTIONS'), proxy.indexOf(']);', proxy.indexOf('const PRO_ACTIONS')));
        expect(proActions).toMatch(/^\s*'ai_insights',/m);
    });

    it('a replay is answered for EVERYONE before the Pro decision; only a non-Pro user ever begins, finishes or aborts', () => {
        const g = gate();
        const replay = g.indexOf('payload?.replay_free_audit === true');
        const isPro = g.indexOf('const auditIsPro = await reconcileProEntitlement(authContext.serviceClient, authContext.user.id)');
        const notPro = g.indexOf('if (!auditIsPro) {');
        const begin = g.indexOf("rpc('begin_free_audit'");
        expect(replay).toBeGreaterThan(-1);
        // P1-3: a Pro account (whose app still says free) sending replay_free_audit must never
        // fall through to the legacy prompt, which invented an audit the client stored for good
        expect(isPro).toBeGreaterThan(replay);
        expect(notPro).toBeGreaterThan(isPro);
        expect(begin).toBeGreaterThan(notPro);
        // the replay block always ends in a return (done / pending / 404), so it can never fall through
        const block = g.slice(replay, isPro);
        expect(block.trimEnd().endsWith("return json({ error: 'free_audit_not_found' }, 404, req);\n            }")).toBe(true);
        // a Pro account is never told to "finish" a free audit: 'pending' is a 409 for a free account only
        expect(block).toMatch(/replayRow\?\.status === 'pending' && !\(await reconcileProEntitlement\(/);
        // free_audit_results is READ from exactly one place (the helper the replay and the peek share)...
        expect(proxy.split(".from('free_audit_results')")).toHaveLength(2);
        expect(g.indexOf('const readFreeAuditRow = async')).toBeGreaterThan(-1);
        expect(g.indexOf(".from('free_audit_results')")).toBeLessThan(replay);
        // ...and the three writing functions are called once each, all inside the not-Pro block
        for (const call of ["rpc('begin_free_audit'", "rpc('finish_free_audit'", "rpc('abort_free_audit'"]) {
            expect(proxy.split(call)).toHaveLength(2);
            expect(g.indexOf(call)).toBeGreaterThan(notPro);
        }
        const codeBeforeGate = g.slice(0, notPro).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
        expect(codeBeforeGate).not.toMatch(/begin_free_audit|finish_free_audit|abort_free_audit|refundFreeAudit|settleFreeAuditDone/);
        // The spend and refund are the SQL functions' job now (one transaction each).
        expect(g).not.toContain("rpc('consume_free_try'");
        expect(g).not.toContain("rpc('refund_free_try'");
    });

    it('spends the try only when the client explicitly asked with use_free_audit === true', () => {
        const g = gate();
        const optIn = g.indexOf('payload?.use_free_audit !== true');
        expect(optIn).toBeGreaterThan(-1);
        expect(optIn).toBeLessThan(g.indexOf("rpc('begin_free_audit'"));
        // without the flag: the same 402 an old build has always seen, no ledger touch
        expect(g.slice(optIn, g.indexOf("rpc('begin_free_audit'")))
            .toContain("return json({ error: 'Pro subscription required', code: 'pro_required' }, 402, req);");
    });

    it('keeps the ledger key in one place: the shared constant and the SQL literal agree', () => {
        expect(proxy).not.toContain("'audit_free_lifetime'");
        expect(auditFactsSource).toContain("export const AUDIT_FREE_TRY_ACTION = 'audit_free_lifetime';");
        expect(AUDIT_FREE_TRY_ACTION).toBe('audit_free_lifetime');
        const migration = fs.readFileSync(
            path.join(process.cwd(), 'supabase/migrations/20260929120000_free_audit_try.sql'),
            'utf8',
        );
        expect(migration).toContain("public.consume_free_try(p_user_id, 'audit_free_lifetime')");
        expect(migration).toContain("public.refund_free_try(p_user_id, 'audit_free_lifetime')");
    });

    it('answers begin_free_audit fail-closed and maps every outcome to one status', () => {
        const g = gate();
        expect(g).toContain('classifyFreeAuditBegin({ error, data })');
        expect(g).toMatch(/catch \(e\) \{[\s\S]*?auditBegin = 'unavailable';/);
        const order = [
            "if (auditBegin === 'unavailable') return json({ error: 'quota_check_unavailable' }, 503, req);",
            "if (auditBegin === 'used') return json({ error: 'free_audit_used', code: 'pro_required' }, 402, req);",
            "if (auditBegin === 'in_progress') return json({ error: 'free_audit_in_progress' }, 409, req);",
            "if (auditBegin === 'replay') {",
        ].map((line) => {
            expect(g).toContain(line);
            return g.indexOf(line);
        });
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        // a replay is the stored reply in the same envelope, flagged, status 200
        expect(g).toContain('result: JSON.stringify(storedAudit),');
        expect(g).toContain('free_audit_saved_at: await readFreeAuditSavedAt(authContext.serviceClient, authContext.user.id),');
        expect(g).toContain('p_stale_secs: FREE_AUDIT_PENDING_STALE_SECS');
        // every non-generating outcome returns BEFORE the refund closure exists
        const closure = g.indexOf('refundFreeAudit = async');
        expect(closure).toBeGreaterThan(order[3]);
        expect(g.indexOf("rpc('begin_free_audit'")).toBeLessThan(order[0]);
    });

    it('rejects invalid facts with a 400 BEFORE anything is spent or recorded', () => {
        const g = gate();
        const bad = g.indexOf("if (!sanitizeAuditFacts(payload.facts)) {");
        expect(bad).toBeGreaterThan(-1);
        expect(g).toContain("return json({ error: 'invalid_audit_facts' }, 400, req);");
        expect(bad).toBeGreaterThan(g.indexOf('payload?.use_free_audit !== true'));
        expect(bad).toBeLessThan(g.indexOf("rpc('begin_free_audit'"));
    });

    it('answers a replay-only request from the stored row and never spends or generates', () => {
        const g = gate();
        const start = g.indexOf('payload?.replay_free_audit === true');
        expect(start).toBeLessThan(g.indexOf('const auditIsPro'));
        const block = g.slice(start, g.indexOf('const auditIsPro'));
        expect(g.slice(0, start)).toContain(".eq('user_id', authContext.user.id)");
        expect(block).toContain('await readFreeAuditRow()');
        expect(block).toContain("replayRow?.status === 'done'");
        expect(block).toContain('result: JSON.stringify(replayRow.result),');
        // the original completion time rides with the replay (updated_at is stamped by finish_free_audit)
        expect(block).toContain('free_audit_saved_at: freeAuditSavedAt(replayRow.updated_at),');
        // nothing stored: a 404 that is NOT free_audit_used (the client must not mark the try spent)
        expect(block).toContain("return json({ error: 'free_audit_not_found' }, 404, req);");
        expect(block).not.toContain('free_audit_used');
        expect(block).toContain("return json({ error: 'quota_check_unavailable' }, 503, req);");
        expect(block).not.toContain('begin_free_audit');
        expect(block).not.toContain('refundFreeAudit');
    });

    it('audit review: a reservation that never finished is reported as 409 free_audit_pending with stale, not as 404', () => {
        const g = gate();
        const start = g.indexOf('payload?.replay_free_audit === true');
        const block = g.slice(start, g.indexOf('const auditIsPro'));
        expect(g.slice(0, start)).toContain(".select('status, result, updated_at')");
        const pending = block.indexOf("if (replayRow?.status === 'pending'");
        expect(pending).toBeGreaterThan(block.indexOf("replayRow?.status === 'done'"));
        expect(pending).toBeLessThan(block.indexOf("return json({ error: 'free_audit_not_found' }, 404, req);"));
        expect(block).toContain('FREE_AUDIT_PENDING_STALE_SECS * 1000');
        expect(block).toContain("return json({ error: 'free_audit_pending', stale }, 409, req);");
        // still read-only: nothing spent, no generation, no abort
        expect(block).not.toContain('begin_free_audit');
        expect(block).not.toContain('refundFreeAudit');
    });

    it('audit review: finish_free_audit is confirmed (one retry) before a free reply is returned; failing both aborts and answers 503 free_audit_not_saved', () => {
        const g = gate();
        // the closure reports persistence through persistFreeAudit (retry once), from ONE rpc call site
        const settle = g.slice(g.indexOf('settleFreeAuditDone = async'));
        expect(settle).toContain('return persistFreeAudit(');
        expect(settle).toContain("p_result: reply");
        expect(settle.match(/rpc\('finish_free_audit'/g)).toHaveLength(1);
        // the call site does not return success unless it was saved
        const body = caseBody('ai_insights');
        const facts = body.slice(body.indexOf('if (auditFacts) {'), body.indexOf('const { transactions, currentBalance'));
        const block = facts.slice(facts.indexOf('if (settleFreeAuditDone) {'), facts.indexOf('result = JSON.stringify(audit.reply);'));
        expect(block).toContain('const stored = await settleFreeAuditDone(audit.reply);');
        const failed = block.slice(block.indexOf('if (!stored) {'), block.indexOf('// Settled:'));
        expect(failed).toContain('if (refundFreeAudit) await refundFreeAudit();');
        expect(failed).toContain("return json({ error: 'free_audit_not_saved' }, 503, req);");
        expect(failed.indexOf('await refundFreeAudit()')).toBeLessThan(failed.indexOf('return json('));
        // the refund is only disarmed after a confirmed save
        expect(block.indexOf('refundFreeAudit = null;', block.indexOf('// Settled:'))).toBeGreaterThan(block.indexOf('// Settled:'));
    });

    it('P3: a free audit answers with the STORED words (finish_free_audit returns them), never the request\'s own', () => {
        const body = caseBody('ai_insights');
        const facts = body.slice(body.indexOf('if (auditFacts) {'), body.indexOf('const { transactions, currentBalance'));
        const block = facts.slice(facts.indexOf('if (settleFreeAuditDone) {'), facts.indexOf('result = JSON.stringify(audit.reply);'));
        // the response is the stored audit, written after the save is confirmed and the refund disarmed
        expect(block).toContain('result = JSON.stringify(stored);');
        expect(block.indexOf('result = JSON.stringify(stored);')).toBeGreaterThan(block.indexOf('refundFreeAudit = null;', block.indexOf('// Settled:')));
        // and this request's own reply is only ever the response for a Pro user (no settle closure)
        expect(facts.indexOf('result = JSON.stringify(audit.reply);')).toBeGreaterThan(block.indexOf('result = JSON.stringify(stored);'));
        expect(block).not.toContain('JSON.stringify(audit.reply)');
    });

    it('sets an idempotent, never-throwing abort (refund + delete) once generation is due, and a never-throwing settle', () => {
        const g = gate();
        expect(g).toContain('refundFreeAudit = async () => {');
        expect(g).toContain('if (auditRefunded) return;');
        expect(g).toMatch(/try \{[\s\S]*?abort_free_audit[\s\S]*?\} catch \(e\) \{[\s\S]*?console\.warn/);
        expect(g.indexOf('refundFreeAudit = async')).toBeGreaterThan(g.indexOf("auditBegin === 'replay'"));
        expect(g).toContain('settleFreeAuditDone = async (reply: unknown): Promise<Record<string, unknown> | null> => {');
        expect(g).toMatch(/settleFreeAuditDone = async[\s\S]*?persistFreeAudit\([\s\S]*?finish_free_audit[\s\S]*?console\.warn/);
        expect(g).toContain('p_result: reply');
        expect(proxy).toContain('let settleFreeAuditDone: ((reply: unknown) => Promise<Record<string, unknown> | null>) | null = null;');
    });

    it('P1-2: the attempts limiter runs BEFORE begin_free_audit, only for a would-be start or resume, and a 429 spends nothing', () => {
        const g = gate();
        const peek = g.indexOf('peekRow = await readFreeAuditRow();');
        const needs = g.indexOf('if (freeAuditNeedsLimiter(peekRow, FREE_AUDIT_PENDING_STALE_SECS)) {');
        const limiter = g.indexOf('const auditLoopLimited = await assertUserRateLimit(');
        const begin = g.indexOf("rpc('begin_free_audit'");
        // facts check -> peek -> limiter -> begin -> closures
        expect(g.indexOf("if (!sanitizeAuditFacts(payload.facts)) {")).toBeLessThan(peek);
        expect(peek).toBeLessThan(needs);
        expect(needs).toBeLessThan(limiter);
        expect(limiter).toBeLessThan(begin);
        expect(begin).toBeLessThan(g.indexOf('refundFreeAudit = async'));
        // an unreadable row fails closed (the same 503 as everywhere else)
        expect(g.slice(peek, needs)).toContain("return json({ error: 'quota_check_unavailable' }, 503, req);");
        // one bucket, one call site; the bound is per day now (a month-long lockout after three model hiccups was the bug)
        expect(proxy.split('assertUserRateLimit(').length - 1).toBeGreaterThanOrEqual(1);
        const block = g.slice(limiter, begin);
        expect(block).toContain("[{ bucket: 'ai:audit:free:day', limit: FREE_AUDIT_ATTEMPTS_PER_DAY, windowSecs: 24 * 3600 }]");
        expect(proxy).toMatch(/const FREE_AUDIT_ATTEMPTS_PER_DAY = \d+;/);
        // 429: a DISTINCT error, never free_audit_used / pro_required, and nothing to abort (begin has not run)
        const on429 = block.slice(block.indexOf('=== 429'), block.indexOf('// The limiter itself'));
        expect(on429).toContain("return json({ error: 'free_audit_rate_limited' }, 429, req);");
        expect(on429).not.toContain('free_audit_used');
        expect(on429).not.toContain('pro_required');
        expect(block).not.toContain('refundFreeAudit');
        // limiter 503: transient, returned as is, still before anything was spent
        expect(block.slice(block.indexOf('// The limiter itself'))).toContain('return auditLoopLimited;');
        // the old post-begin limiter is gone
        expect(g.slice(begin)).not.toContain('assertUserRateLimit');
        expect(g.slice(begin)).not.toContain('auditLoopLimited');
    });

    it('hands the try back (abort) in the catch block when the provider throws or the reply does not parse', () => {
        const catchStart = proxy.indexOf('} catch (e: any) {\n        // The model call threw');
        expect(catchStart).toBeGreaterThan(-1);
        const catchBody = proxy.slice(catchStart, proxy.indexOf('if (e instanceof AuthError)', catchStart));
        expect(catchBody).toContain('if (refundFreeAudit) {');
        expect(catchBody).toContain('await refundFreeAudit()');
        expect(proxy).toContain('let refundFreeAudit: (() => Promise<void>) | null = null;');
    });
});

describe('classifyFreeAuditBegin', () => {
    const rows = (outcome: string, audit_result: unknown = null) => ({ error: null, data: [{ outcome, audit_result }] });

    it('trusts only the five known outcomes', () => {
        for (const outcome of ['started', 'resumed', 'in_progress', 'used'] as const) {
            expect(classifyFreeAuditBegin(rows(outcome))).toEqual({ outcome, result: null });
        }
        expect(classifyFreeAuditBegin(rows('replay', { score: 62, insights: [] })))
            .toEqual({ outcome: 'replay', result: { score: 62, insights: [] } });
    });

    it('fails closed on an RPC error, no row, an unknown word, or a replay with nothing stored', () => {
        expect(classifyFreeAuditBegin({ error: { message: 'function does not exist' }, data: null }).outcome).toBe('unavailable');
        expect(classifyFreeAuditBegin({ error: null, data: [] }).outcome).toBe('unavailable');
        expect(classifyFreeAuditBegin({ error: null, data: null }).outcome).toBe('unavailable');
        expect(classifyFreeAuditBegin(rows('allowed')).outcome).toBe('unavailable');
        expect(classifyFreeAuditBegin(rows('replay')).outcome).toBe('unavailable');
        expect(classifyFreeAuditBegin(rows('replay', [1, 2])).outcome).toBe('unavailable');
        expect(classifyFreeAuditBegin(rows('replay', 'text')).outcome).toBe('unavailable');
    });

    it('accepts a bare (non-array) row, as PostgREST may return for a single-row function', () => {
        expect(classifyFreeAuditBegin({ error: null, data: { outcome: 'started', audit_result: null } }).outcome).toBe('started');
    });

    it('the stale window is longer than a model call and shorter than a shrug', () => {
        expect(FREE_AUDIT_PENDING_STALE_SECS).toBe(180);
    });
});

describe('freeAuditNeedsLimiter (P1-2: only a request that would generate counts)', () => {
    const now = Date.parse('2026-09-29T12:00:00Z');
    const ago = (secs: number) => new Date(now - secs * 1000).toISOString();

    it('no row: a first start counts', () => {
        expect(freeAuditNeedsLimiter(null, 180, now)).toBe(true);
        expect(freeAuditNeedsLimiter(undefined, 180, now)).toBe(true);
    });

    it('a finished audit is a replay: never limited, never counted', () => {
        expect(freeAuditNeedsLimiter({ status: 'done', updated_at: ago(99999) }, 180, now)).toBe(false);
    });

    it('a FRESH reservation is a 409 in_progress (a double tap): never limited, never counted', () => {
        expect(freeAuditNeedsLimiter({ status: 'pending', updated_at: ago(5) }, 180, now)).toBe(false);
        expect(freeAuditNeedsLimiter({ status: 'pending', updated_at: ago(180) }, 180, now)).toBe(false);
    });

    it('a STALE reservation is a resume (a model call follows): it counts', () => {
        expect(freeAuditNeedsLimiter({ status: 'pending', updated_at: ago(181) }, 180, now)).toBe(true);
        expect(freeAuditNeedsLimiter({ status: 'pending', updated_at: 'garbage' }, 180, now)).toBe(true);
        expect(freeAuditNeedsLimiter({ status: 'pending' }, 180, now)).toBe(true);
    });

    it('an unreadable status fails toward the bound', () => {
        expect(freeAuditNeedsLimiter({ status: 'weird', updated_at: ago(1) }, 180, now)).toBe(true);
    });
});

describe('persistFreeAudit (audit review: a free audit is only returned once it is stored, and it is the STORED one)', () => {
    const stored = { score: 62, grade: 'Steady', headline: 'First', insights: [{ id: 'insight_1' }] };
    const ok = (data: unknown = stored) => Promise.resolve({ data, error: null });
    const bad = (m = 'boom') => Promise.resolve({ data: null, error: { message: m } });

    it('the stored audit on the first success, without calling again', async () => {
        const finish = jest.fn(() => ok());
        expect(await persistFreeAudit(finish)).toEqual(stored);
        expect(finish).toHaveBeenCalledTimes(1);
    });

    it('P3: an already-done row hands back the FIRST audit, whatever this request wrote', async () => {
        const first = { score: 62, grade: 'Steady', headline: 'The words from the first request', insights: [] };
        const finish = jest.fn(() => ok(first)); // finish_free_audit returns what is stored
        expect(await persistFreeAudit(finish)).toBe(first);
    });

    it('retries ONCE: a first failure then success is stored', async () => {
        const finish = jest.fn().mockReturnValueOnce(bad()).mockReturnValueOnce(ok());
        const seen: [number, string][] = [];
        expect(await persistFreeAudit(finish, (a, m) => seen.push([a, m]))).toEqual(stored);
        expect(finish).toHaveBeenCalledTimes(2);
        expect(seen).toEqual([[0, 'boom']]);
    });

    it('null when both attempts fail (the caller aborts and answers 503): never a third try', async () => {
        const finish = jest.fn(() => bad('down'));
        expect(await persistFreeAudit(finish)).toBeNull();
        expect(finish).toHaveBeenCalledTimes(2);
    });

    it('a call that reports no error but returns no stored audit is not "saved"', async () => {
        for (const data of [null, undefined, 'x', 7, [stored]]) {
            const finish = jest.fn(() => Promise.resolve({ data, error: null }));
            const seen: string[] = [];
            expect(await persistFreeAudit(finish, (_a, m) => seen.push(m))).toBeNull();
            expect(finish).toHaveBeenCalledTimes(2);
            expect(seen).toHaveLength(2);
        }
    });

    it('a throw counts as a failure and never escapes', async () => {
        const finish = jest.fn().mockImplementation(() => { throw new Error('socket'); });
        const seen: string[] = [];
        expect(await persistFreeAudit(finish, (_a, m) => seen.push(m))).toBeNull();
        expect(seen).toEqual(['socket', 'socket']);
        const rejects = jest.fn().mockRejectedValueOnce(new Error('reset')).mockResolvedValueOnce({ data: stored, error: null });
        expect(await persistFreeAudit(rejects)).toEqual(stored);
    });
});

describe('number format contract matches the currencies the prompt formats', () => {
    it('only EUR and TRY use the comma decimal in formatAuditMoney (and the validator agrees)', () => {
        const table = proxy.slice(
            proxy.indexOf('const AUDIT_CURRENCY_LOCALES'),
            proxy.indexOf('};', proxy.indexOf('const AUDIT_CURRENCY_LOCALES')),
        );
        const entries = [...table.matchAll(/^\s*([A-Z]{3}): '([a-z]{2}-[A-Z]{2})',/gm)].map((m) => [m[1], m[2]]);
        expect(entries.length).toBeGreaterThan(8);
        for (const [code, locale] of entries) {
            const sample = new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(1234.5);
            const commaDecimal = /,50/.test(sample) || /,5/.test(sample);
            expect([code, commaDecimal]).toEqual([code, code === 'EUR' || code === 'TRY']);
        }
    });
});

describe('ai_insights facts-based prompt', () => {
    const body = caseBody('ai_insights');

    it('takes facts from payload.facts through the sanitiser, before the legacy prompt', () => {
        expect(body).toContain('sanitizeAuditFacts(payload.facts)');
        expect(body.indexOf('sanitizeAuditFacts(payload.facts)')).toBeLessThan(body.indexOf('AI_INSIGHTS_MAX_TRANSACTIONS'));
    });

    it('sends the facts JSON as DATA, not the transactions, at temperature 0.2', () => {
        const start = body.indexOf('if (auditFacts) {');
        const end = body.indexOf('const { transactions, currentBalance');
        const facts = body.slice(start, end);
        expect(facts).toContain('auditFactsDataBlock(auditFacts)');
        expect(facts).toContain('auditFactsTaskBlock(auditFacts, formatAuditMoney(420, factsCurrencyCode))');
        expect(facts).toContain('temperature: 0.2');
        expect(facts).not.toContain('transactions');
        expect(facts).toContain("modelFor('hard', Deno.env)");
        expect(facts).toContain('policy: otherActionPolicy()');
    });

    it('keeps the language directive, persona, currency formatting and coach intensity of the old prompt', () => {
        const facts = body.slice(body.indexOf('if (auditFacts) {'), body.indexOf('const { transactions, currentBalance'));
        expect(facts).toContain('await languageDirectiveForUser()');
        expect(facts).toContain("personaIdentity('atlas')");
        expect(facts).toContain("personaCore({");
        expect(facts).toContain("dataBlockName: 'DATA'");
        expect(facts).toContain('formatAuditMoney(');
        expect(facts).toContain('${insightsCoachBlock}');
        expect(body).toContain("const insightsCoachBlock = coachIntensityBlock(insightsCoachIntensity, 'report');");
        // the legacy prompt ends with the same block
        expect(body).toContain("as-is.${insightsCoachBlock}`;");
    });

    it('validates the reply in code: score forced, envelope unchanged, unparseable = throw (abort)', () => {
        const facts = body.slice(body.indexOf('if (auditFacts) {'), body.indexOf('const { transactions, currentBalance'));
        expect(facts).toContain('validateAuditReplyDetailed(');
        expect(facts).toContain('result = JSON.stringify(audit.reply);');
        expect(facts).toMatch(/throw new Error\('ai_insights reply was not a parseable audit'\)/);
        // a thrown parse failure reaches the catch, which aborts (refund + delete the reservation)
        expect(facts.indexOf('throw new Error')).toBeLessThan(facts.indexOf('validateAuditReplyDetailed('));
    });

    it('review finding C + P2c: a FREE audit with nothing (or one insight) from the model is a failure, a Pro one keeps the fallback', () => {
        const facts = body.slice(body.indexOf('if (auditFacts) {'), body.indexOf('const { transactions, currentBalance'));
        const guard = facts.indexOf('if ((audit.usedFallback || audit.modelInsights < FREE_AUDIT_MIN_MODEL_INSIGHTS) && refundFreeAudit) {');
        expect(proxy).toContain('const FREE_AUDIT_MIN_MODEL_INSIGHTS = 2;');
        expect(guard).toBeGreaterThan(facts.indexOf('validateAuditReplyDetailed('));
        const block = facts.slice(guard, facts.indexOf('if (settleFreeAuditDone) {'));
        // hand the try back and delete the reservation, then 502, and never fall through to a normal 200
        expect(block).toContain('await refundFreeAudit();');
        expect(block).toContain("return json({ error: 'audit_generation_failed' }, 502, req);");
        expect(block.indexOf('await refundFreeAudit()')).toBeLessThan(block.indexOf('return json('));
        // the guard is keyed on the free-only closure: Pro (closure null) falls through to result = ...
        expect(facts.indexOf('result = JSON.stringify(audit.reply);')).toBeGreaterThan(facts.indexOf('if (settleFreeAuditDone) {'));
        expect(proxy).not.toContain('if (audit.usedFallback && refundFreeAudit) await refundFreeAudit();');
    });

    it('review finding A: the validated reply is stored as the durable audit BEFORE it is returned, then the refund is disarmed', () => {
        const facts = body.slice(body.indexOf('if (auditFacts) {'), body.indexOf('const { transactions, currentBalance'));
        const settle = facts.slice(facts.indexOf('if (settleFreeAuditDone) {'), facts.indexOf('result = JSON.stringify(audit.reply);'));
        expect(settle).toContain('await settleFreeAuditDone(audit.reply);');
        // a stored audit must never be refunded by the catch afterwards
        expect(settle).toContain('settleFreeAuditDone = null;');
        expect(settle).toContain('refundFreeAudit = null;');
    });

    it('keeps the transactions prompt for builds without facts; a free try never reaches it', () => {
        expect(body).toContain('transactions.slice(0, AI_INSIGHTS_MAX_TRANSACTIONS)');
        expect(body).toContain('temperature: 0.4');
        // the gate 400s invalid facts before consuming, so the legacy prompt only serves Pro / old builds
        expect(body.slice(body.indexOf('const { transactions, currentBalance'))).not.toContain('refundFreeAudit');
    });
});

describe('the completion time of a replayed free audit (free_audit_saved_at)', () => {
    it('freeAuditSavedAt normalises a timestamptz string and rejects anything else', () => {
        expect(freeAuditSavedAt('2026-08-14T09:30:00+00:00')).toBe('2026-08-14T09:30:00.000Z');
        expect(freeAuditSavedAt('2026-08-14 09:30:00.123456+00')).toBe('2026-08-14T09:30:00.123Z');
        for (const bad of [null, undefined, 42, {}, 'not a date', '']) expect(freeAuditSavedAt(bad)).toBeNull();
    });

    const reader = (result: { data: unknown; error: { message: string } | null } | Error) => ({
        from: (table: string) => {
            expect(table).toBe('free_audit_results');
            return { select: (cols: string) => {
                expect(cols).toBe('updated_at');
                return { eq: (col: string, id: string) => {
                    expect([col, id]).toEqual(['user_id', 'u1']);
                    return { maybeSingle: () => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)) };
                } };
            } };
        },
    });

    it('readFreeAuditSavedAt reads updated_at for the replay outcome, and is null (never a throw) on any failure', async () => {
        expect(await readFreeAuditSavedAt(reader({ data: { updated_at: '2026-08-14T09:30:00Z' }, error: null }), 'u1')).toBe('2026-08-14T09:30:00.000Z');
        expect(await readFreeAuditSavedAt(reader({ data: null, error: null }), 'u1')).toBeNull();
        expect(await readFreeAuditSavedAt(reader({ data: null, error: { message: 'boom' } }), 'u1')).toBeNull();
        expect(await readFreeAuditSavedAt(reader(new Error('network')), 'u1')).toBeNull();
    });
});
