import fs from 'fs';
import path from 'path';
import * as ts from 'typescript';
import { parseScanResult } from '../lib/scanParsing';

const source = fs.readFileSync(
    path.join(process.cwd(), 'supabase/functions/gemini-proxy/index.ts'),
    'utf8',
);

/**
 * The `{ … }` block that opens at the first `{` at or after `from`, matched by
 * brace depth while skipping strings, template literals and comments, so a
 * test can assert what sits INSIDE a branch rather than merely after it.
 */
function blockFrom(src: string, from: number): string {
    expect(from).toBeGreaterThan(-1);
    const open = src.indexOf('{', from);
    expect(open).toBeGreaterThan(-1);
    let depth = 0;
    for (let i = open; i < src.length; i++) {
        const c = src[i];
        if (c === '/' && src[i + 1] === '/') {
            i = src.indexOf('\n', i);
            if (i === -1) break;
        } else if (c === '/' && src[i + 1] === '*') {
            i = src.indexOf('*/', i + 2) + 1;
        } else if (c === "'" || c === '"' || c === '`') {
            for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++;
        } else if (c === '{') {
            depth++;
        } else if (c === '}') {
            depth--;
            if (depth === 0) return src.slice(from, i + 1);
        }
    }
    throw new Error('unbalanced block');
}

describe('gemini proxy boundary guards', () => {
    it('authenticates before parsing a potentially large request body', () => {
        const handler = source.slice(source.indexOf('Deno.serve(async (req: Request)'));
        expect(handler.indexOf('requireAuthenticatedUser(req)')).toBeGreaterThan(-1);
        expect(handler.indexOf('readJsonBodyBounded(req)')).toBeGreaterThan(handler.indexOf('requireAuthenticatedUser(req)'));
    });

    it('caps both the HTTP body and action-specific text inputs', () => {
        expect(source).toContain('MAX_HTTP_BODY_BYTES');
        expect(source).toContain('receivedBytes > MAX_HTTP_BODY_BYTES');
        expect(source).toContain('MAX_TEXT_PAYLOAD_CHARS');
        expect(source).toContain('assertPayloadBounds(action, payload)');
        expect(source).toContain("assertStringBound(body.description, 12_000, 'description')");
    });

    it('refunds a reserved free complaint draft when generation is unusable', () => {
        const start = source.lastIndexOf("case 'complaint_draft':");
        expect(start).toBeGreaterThan(-1);
        const complaintCase = source.slice(start, start + 12_000);
        expect(complaintCase).toContain('refundFreeDraft');
        expect(complaintCase).toContain("typeof parsed.subject !== 'string'");
        expect(complaintCase).toContain('await refundFreeDraft()');
        expect(complaintCase).toContain('LETTER STRUCTURE');
        expect(complaintCase).toContain('KEY POINTS');
        expect(complaintCase).toContain('parsed.key_points = keyPoints');
        expect(complaintCase).toContain('rightsOut || rightsSummary');
    });

    describe('free screenshot scan gate', () => {
        const handler = source.slice(source.indexOf('Deno.serve(async (req: Request)'));
        const gateStart = handler.indexOf("if (action === 'scan_transactions') {");
        const switchStart = handler.indexOf('switch (action) {');
        const gate = handler.slice(gateStart, switchStart);

        it('takes scan_transactions out of PRO_ACTIONS (scan_receipt_items stays Pro)', () => {
            const start = source.indexOf('const PRO_ACTIONS = new Set<string>([');
            expect(start).toBeGreaterThan(-1);
            const block = source
                .slice(start, source.indexOf(']);', start))
                .replace(/\/\/.*$/gm, '');
            expect(block).not.toContain("'scan_transactions'");
            expect(block).toContain("'scan_receipt_items'");
        });

        it('routes scan first, then Pro, then the allow-list, so a Pro scan can never reach "Unknown action"', () => {
            expect(gateStart).toBeGreaterThan(-1);
            expect(switchStart).toBeGreaterThan(gateStart);
            const pro = gate.indexOf('} else if (PRO_ACTIONS.has(action)) {');
            const unknown = gate.indexOf('} else if (!FREE_ACTIONS.has(action)) {');
            expect(pro).toBeGreaterThan(0);
            expect(unknown).toBeGreaterThan(pro);
            expect(gate.slice(0, pro)).toContain('reconcileProEntitlement(authContext.serviceClient, authContext.user.id)');
            expect(gate.slice(unknown)).toContain('Unknown action: ${action}');
        });

        it('keeps the burst limits first', () => {
            const burst = handler.indexOf("{ bucket: 'ai:gemini:min', limit: 30, windowSecs: 60 }");
            expect(burst).toBeGreaterThan(-1);
            expect(burst).toBeLessThan(gateStart);
        });

        it('validates the images before consuming the free scan', () => {
            const parse = gate.indexOf('parseScanImages(payload)');
            const consume = gate.indexOf("rpc('consume_free_scan'");
            const consumeReq = gate.indexOf("rpc('consume_free_scan_request'");
            expect(parse).toBeGreaterThan(-1);
            expect(consume).toBeGreaterThan(parse);
            expect(consumeReq).toBeGreaterThan(parse);
            // The payload hash is computed from the VALIDATED parts, before the RPC.
            expect(gate.indexOf('hashScanImages(images.imageParts)')).toBeGreaterThan(parse);
            expect(gate.indexOf('hashScanImages(images.imageParts)')).toBeLessThan(consumeReq);
            // Module scope, shared with the scan case.
            expect(source.indexOf('function parseScanImages(payload: unknown)')).toBeGreaterThan(-1);
            expect(source.indexOf('function parseScanImages(payload: unknown)')).toBeLessThan(
                source.indexOf('Deno.serve(async (req: Request)'),
            );
        });

        it('caps every allowed free scan per client IP with a burst limit, refunding over the limit', () => {
            expect(gate).toContain("{ bucket: 'ai:scan:free-ip:min', limit: 6, windowSecs: 60 }");
            expect(gate).toContain("{ bucket: 'ai:scan:free-ip:hour', limit: 120, windowSecs: 3600 }");
            // After the allowance: a request refused with 402 anyway never
            // uses the IP budget other students behind the same NAT share.
            expect(gate.indexOf('ai:scan:free-ip:min')).toBeGreaterThan(gate.indexOf("if (!row.allowed) return json({ error: 'free_scan_used'"));
            expect(gate.indexOf('ai:scan:free-ip:min')).toBeGreaterThan(gate.indexOf('scanOutcomeToHttp(row.outcome)'));
            expect(gate.indexOf('ai:scan:free-ip:min')).toBeGreaterThan(gate.indexOf('refundFreeScan = async'));
            expect(gate.indexOf('ai:scan:free-ip:min')).toBeLessThan(gate.indexOf("bucket: 'ai:scan:free:month'"));
            // Over the limit (or the limiter down) hands the scan back.
            // (A replay has nothing armed: the limiter response is returned as is.)
            expect(gate).toMatch(/if \(ipLimited\) \{\s*if \(refundFreeScan\) await refundFreeScan\(\);\s*return ipLimited;\s*\}/);
            // Not only anonymous sessions: email sign-ups are auto-confirmed.
            expect(gate).not.toContain('is_anonymous');
            // The IP comes from the forgery-resistant helper, never the first XFF hop.
            expect(gate).toContain('clientIpFrom(req.headers)');
            expect(gate).not.toContain("req.headers.get('x-forwarded-for')");
            // An IPv6 caller is one bucket per /64, not per address.
            expect(gate).toContain("const ip = rateLimitKeyForIp(clientIpFrom(req.headers) ?? 'unknown');");
        });

        it('keys the IP bucket on a salted hash, never the raw address', () => {
            expect(gate).toContain('`scan-ip:${await hashIpForRateLimit(ip, await rateLimitIpSalt())}`');
            expect(gate).not.toMatch(/`[a-z-]+:\$\{ip\}`/);
            expect(source).toContain("deriveIpSalt(Deno.env.get('RATE_LIMIT_IP_SALT'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'))");
        });

        it('keeps the whole free path inside `if (!scanIsPro)`', () => {
            const notPro = blockFrom(gate, gate.indexOf('if (!scanIsPro) {'));
            // The Pro decision comes first, then everything that spends or limits.
            expect(gate.indexOf('const scanIsPro = await reconcileProEntitlement(')).toBeLessThan(gate.indexOf('if (!scanIsPro) {'));
            for (const piece of ['parseScanImages(payload)', 'hashIpForRateLimit(ip', "rpc('consume_free_scan'", "rpc('consume_free_scan_request'", 'refundFreeScan = async', 'settleFreeScan = async', "bucket: 'ai:scan:free:month'"]) {
                expect(notPro).toContain(piece);
                expect(gate.split(piece).length - 1).toBe(1);
            }
            // Neither Pro nor any other action touches the free-scan machinery.
            const pro = gate.indexOf('} else if (PRO_ACTIONS.has(action)) {');
            expect(gate.slice(pro)).not.toContain('refundFreeScan');
            expect(gate.slice(pro)).not.toContain('consume_free_scan');
            expect(gate.slice(pro)).not.toContain('settleFreeScan');
        });

        it('keeps the legacy one-call path when there is no valid scan_request_id', () => {
            const notPro = blockFrom(gate, gate.indexOf('if (!scanIsPro) {'));
            expect(notPro).toContain('const scanRequestId = parseScanRequestId(payload);');
            expect(notPro).toMatch(/if \(scanRequestId\) \{[\s\S]*\} else \{\s*const \{ data: rows, error \} = await authContext\.serviceClient\s*\.rpc\('consume_free_scan', \{ p_user_id: authContext\.user\.id \}\);/);
            expect(notPro).toContain("if (!row.allowed) return json({ error: 'free_scan_used', code: 'pro_required' }, 402, req);");
            expect(notPro).toContain("rpc('refund_free_scan', { p_user_id: authContext.user.id })");
        });

        it('maps every request-path outcome through scanOutcomeToHttp and fails closed on an RPC error', () => {
            const notPro = blockFrom(gate, gate.indexOf('if (!scanIsPro) {'));
            expect(notPro).toContain('if (reqError || !row) {');
            expect(notPro).toContain("console.error('[gemini-proxy] consume_free_scan_request failed (fail-closed)'");
            expect(notPro).toContain('if (decision.kind === \'reject\') return json(decision.body, decision.status, req);');
            expect(notPro).toContain("scanReplay = decision.kind === 'replay';");
        });

        it('never arms the refund or runs the monthly loop limiter for a replay', () => {
            const notPro = blockFrom(gate, gate.indexOf('if (!scanIsPro) {'));
            expect(notPro).toContain('if (!scanReplay) refundFreeScan = async () => {');
            expect(notPro).toContain('if (scanRequestId && !scanReplay) settleFreeScan = async () => {');
            expect(notPro).toContain('const loopLimited = scanReplay ? null : await assertUserRateLimit(');
            // The per-IP limiter still applies to a replay, before the loop limiter.
            expect(notPro.indexOf('ai:scan:free-ip:min')).toBeLessThan(notPro.indexOf('const loopLimited'));
            expect(notPro).toContain("rpc('refund_free_scan_request', { p_user_id: authContext.user.id, p_request_id: scanRequestId })");
            expect(notPro).toContain("rpc('settle_free_scan_request', { p_user_id: authContext.user.id, p_request_id: scanRequestId })");
        });

        it('settles only after a usable result, never on an empty read, and reports free_scan for free users only', () => {
            const start = source.indexOf("case 'scan_transactions':");
            const body = source.slice(start, source.indexOf('\n            case ', start + 10));
            expect(body).toContain('if (refundFreeScan && countUsableScanRows(result) === 0) await refundFreeScan();\n                else if (settleFreeScan) await settleFreeScan();');
            expect(source.split('await settleFreeScan()').length - 1).toBe(1);
            expect(source).toContain("if (action === 'scan_transactions' && freeScanRow) {");
            expect(source).toContain('body.free_scan = buildFreeScanReport(freeScanRow, freeScanRefunded, freeScanReplay)');
            // Pro never sets the row, so its response is unchanged.
            const gateNotPro = gate.slice(gate.indexOf('if (!scanIsPro) {'), gate.indexOf('} else if (PRO_ACTIONS.has(action)) {'));
            expect(gateNotPro).toContain('freeScanRow = row;');
            expect(gate.slice(gate.indexOf('} else if (PRO_ACTIONS.has(action)) {'))).not.toContain('freeScanRow');
        });

        it('arms the refund only once consume_free_scan has actually spent the scan', () => {
            const notPro = blockFrom(gate, gate.indexOf('if (!scanIsPro) {'));
            const arm = notPro.indexOf('refundFreeScan = async');
            expect(notPro.indexOf('if (error || !row) {')).toBeLessThan(arm);
            expect(notPro.indexOf('scanOutcomeToHttp(row.outcome)')).toBeLessThan(arm);
            expect(notPro.indexOf("if (!row.allowed) return json({ error: 'free_scan_used'")).toBeLessThan(arm);
            expect(notPro.indexOf("rpc('consume_free_scan'")).toBeLessThan(arm);
            // Armed in exactly one place in the whole function.
            expect(source.split('refundFreeScan = async').length - 1).toBe(1);
            expect(source).toContain('let refundFreeScan: (() => Promise<void>) | null = null;');
        });

        it('fails closed on an RPC error and answers a spent scan with 402 free_scan_used', () => {
            expect(gate).toContain("return json({ error: 'quota_check_unavailable' }, 503, req);");
            const freePath = blockFrom(gate, gate.indexOf('if (!scanIsPro) {'));
            expect(freePath.split("return json({ error: 'quota_check_unavailable' }, 503, req);").length - 1).toBe(2);
            expect(gate).toContain("return json({ error: 'free_scan_used', code: 'pro_required' }, 402, req);");
        });

        it('bounds the refund loop with a monthly bucket; over the cap the scan stays spent and answers 402', () => {
            expect(gate).toContain("{ bucket: 'ai:scan:free:month', limit: 5, windowSecs: 30 * 24 * 3600 }");
            const loop = blockFrom(gate, gate.indexOf('if (loopLimited) {'));
            // Over the cap (the helper's 429): a final "free scan used", never the
            // helper's "wait a moment" 429 with Retry-After 60 for a 30-day window,
            // and NO refund, so get_free_scan_allowance reads 0 and the app stops
            // offering a scan the server would keep refusing.
            const overCap = blockFrom(loop, loop.indexOf('if (loopLimited.status === 429) {'));
            expect(overCap).toContain("return json({ error: 'free_scan_used', code: 'pro_required' }, 402, req);");
            expect(overCap).not.toContain('refundFreeScan');
            expect(overCap).not.toContain('return loopLimited');
            // Only a limiter outage (503, transient) hands the scan back.
            const rest = loop.slice(loop.indexOf(overCap) + overCap.length);
            expect(rest).toMatch(/if \(refundFreeScan\) await refundFreeScan\(\);\s*return loopLimited;/);
        });

        it('refunds a scan with nothing the app will show, at the end of the scan case', () => {
            const start = source.indexOf("case 'scan_transactions':");
            const body = source.slice(start, source.indexOf('\n            case ', start + 10));
            expect(body).toContain('if (!parsedScan.ok) return json({ error: parsedScan.error }, 400, req);');
            expect(body).toContain('timeout: GEMINI_VISION_TIMEOUT_MS');
            // One refund, after the model call, keyed on the rows the app keeps.
            expect(body.split('refundFreeScan').length - 1).toBe(2);
            expect(body.split('settleFreeScan').length - 1).toBe(2);
            expect(body).toContain('if (refundFreeScan && countUsableScanRows(result) === 0) await refundFreeScan();');
            expect(body.indexOf('countUsableScanRows(result)')).toBeGreaterThan(body.indexOf('result = scanRaw'));
        });

        describe('countUsableScanRows matches the app parser', () => {
            const fnStart = source.indexOf('function countUsableScanRows(result: string): number {');
            const fnSource = blockFrom(source, fnStart);
            const js = ts.transpileModule(fnSource, { compilerOptions: { target: ts.ScriptTarget.ES2020 } }).outputText;
            const countUsableScanRows = new Function(`${js}\nreturn countUsableScanRows;`)() as (r: string) => number;
            const today = '2026-09-23';

            it('is module scope and uses the same amount ceiling as lib/scanParsing.ts', () => {
                expect(fnStart).toBeGreaterThan(-1);
                expect(fnStart).toBeLessThan(source.indexOf('Deno.serve(async (req: Request)'));
                const client = fs.readFileSync(path.join(process.cwd(), 'lib/scanParsing.ts'), 'utf8');
                const clientMax = client.match(/const MAX_SCAN_AMOUNT = ([\d_]+);/)?.[1];
                expect(clientMax).toBeDefined();
                expect(fnSource).toContain(`const MAX_AMOUNT = ${clientMax};`);
            });

            const row = (merchant: unknown, amount: unknown) => ({ merchant, amount, direction: 'expense', date: today });
            const cases: [string, string][] = [
                ['empty list', '{"transactions":[]}'],
                ['one good row', JSON.stringify({ transactions: [row('Tesco', 4.5)] })],
                ['numeric string amount', JSON.stringify({ transactions: [row('Greggs', '3.10')] })],
                ['negative amount (sign carried by direction)', JSON.stringify({ transactions: [row('Pret', -6)] })],
                ['tiny amount', JSON.stringify({ transactions: [row('Coffee', 0.001)] })],
                ['at the ceiling', JSON.stringify({ transactions: [row('Rent', 1_000_000)] })],
                ['every row dropped by the app', JSON.stringify({ transactions: [
                    row('', 5), row('   ', 5), row(7, 5), row('Tesco', 0), row('Tesco', 'abc'),
                    row('Tesco', null), row('Tesco', 1_000_000.01), { amount: 5 }, { merchant: 'Tesco' }, null, 'Tesco £5', 5,
                ] })],
                ['a mix', JSON.stringify({ transactions: [row('', 5), row('Boots', 12.99), row('Tesco', 0), row('Aldi', '8')] })],
                ['bare array', JSON.stringify([row('Lidl', 2)])],
                ['object without transactions', JSON.stringify(row('Lidl', 2))],
                ['transactions not a list', '{"transactions":{"merchant":"Lidl","amount":2}}'],
                ['unparseable', 'not json'],
                ['truncated', '{"transactions":[{"merchant":"Tesco","amount":4'],
            ];

            it.each(cases)('%s', (_label, result) => {
                expect(countUsableScanRows(result)).toBe(parseScanResult(result, today).length);
            });

            it('refunds the reviewer case: raw rows present, none usable', () => {
                const result = JSON.stringify({ transactions: [row('', 5), row('Tesco', null)] });
                expect(JSON.parse(result).transactions).toHaveLength(2);
                expect(countUsableScanRows(result)).toBe(0);
            });
        });

        it('refunds the free scan in the final catch', () => {
            const catchStart = source.lastIndexOf('} catch (e: any) {');
            expect(catchStart).toBeGreaterThan(-1);
            const finalCatch = source.slice(catchStart);
            expect(finalCatch).toContain('if (refundFreeScan) {');
            expect(finalCatch).toContain('await refundFreeScan();');
            expect(finalCatch.indexOf('await refundFreeScan();')).toBeLessThan(finalCatch.indexOf('instanceof AuthError'));
        });
    });

    describe('Atlas app knowledge', () => {
        // The Atlas prompt moved into _shared/atlasPrompt.ts (AI brain v2); the
        // proxy only reads the secret and passes it on the turn.
        const promptSource = fs.readFileSync(
            path.join(process.cwd(), 'supabase/functions/_shared/atlasPrompt.ts'),
            'utf8',
        );

        it('only describes bank linking when OPEN_BANKING_ENABLED is set', () => {
            expect(source).toContain("const OPEN_BANKING_ENABLED = Deno.env.get('OPEN_BANKING_ENABLED') === 'true';");
            expect(source).toContain('openBankingEnabled: OPEN_BANKING_ENABLED,');
            expect(promptSource).toContain('${input.openBankingEnabled === true ? OPEN_BANKING_LINE : NO_OPEN_BANKING_LINE}');
            expect(promptSource).toContain('- BANK LINKING: no bank linking works in Stash right now');
            expect(promptSource).toContain('Connected accounts → "Add another account"');
            // The TrueLayer walkthrough exists only in the gated constant.
            expect(source).not.toContain('Tap "Connect a bank"');
            expect(promptSource.split('Tap "Connect a bank"').length - 1).toBe(1);
        });

        it('states the free scan and the default reminder unconditionally (BUILD_SPEC §6 W9)', () => {
            const scanFact = 'Every account gets one free screenshot scan (plus one while signing up); after that screenshot scanning is part of Stash Pro. Typing a spend is always free.';
            const reminderFact = 'New accounts get a daily logging reminder at 8:30pm; change it or turn it off in Profile → Notifications → Daily logging reminder.';
            // Appended to the existing SCAN EXPENSES and NOTIFICATIONS lines, once each.
            expect(promptSource).toContain(`for review before saving. ${scanFact}\n`);
            expect(promptSource).toContain(`or iOS Settings → Stash AI → Notifications. ${reminderFact}\n`);
            expect(promptSource.split(scanFact).length - 1).toBe(1);
            expect(promptSource.split(reminderFact).length - 1).toBe(1);
            // No deploy-time switch hides them: a switch nobody is told to flip
            // would ship an Atlas that never states either fact.
            expect(promptSource).not.toContain('UK_ACTIVATION_KNOWLEDGE_ENABLED');
            expect(source).not.toContain('UK_ACTIVATION_KNOWLEDGE_ENABLED');
            const scanLine = promptSource.split('\n').find((l) => l.startsWith('- SCAN EXPENSES:')) ?? '';
            const notifLine = promptSource.split('\n').find((l) => l.startsWith('- NOTIFICATIONS:')) ?? '';
            expect(scanLine).toContain(scanFact);
            expect(notifLine).toContain(reminderFact);
            expect(`${scanLine}${notifLine}`).not.toContain('${');
        });
    });

    it('asks the subscription auditor for named cheaper options and cycle-normalises yearly bills', () => {
        const start = source.indexOf("case 'subscription_audit':");
        expect(start).toBeGreaterThan(-1);
        const auditCase = source.slice(start, start + 16_000);
        expect(auditCase).toContain('CHEAPER OPTIONS');
        expect(auditCase).toContain('typicalMonthly');
        expect(auditCase).toContain('nextStep');
        expect(auditCase).toContain("cycle === 'yearly'");
        expect(auditCase).toContain('alternatives');
    });

    it('starts the user-signal queries only after the rate limit, entitlement and quota gates (review SEC-2/R4)', () => {
        const handler = source.slice(source.indexOf('Deno.serve(async (req: Request)'));
        const firstSignals = handler.indexOf('fetchUserSignals(');
        expect(firstSignals).toBeGreaterThan(-1);
        for (const gate of ['assertUserRateLimit(', 'reconcileProEntitlement(', "rpc('consume_solon_call'", "rpc('consume_atlas_message'", "rpc('consume_free_action'"]) {
            const at = handler.indexOf(gate);
            expect(at).toBeGreaterThan(-1);
            expect(firstSignals).toBeGreaterThan(at);
        }
        // Still ahead of the profile and region reads it runs alongside.
        expect(firstSignals).toBeLessThan(handler.indexOf('const getProfileRegionCode'));
    });

    it('keeps a usable Atlas reply when the strict turn or its regenerate fails, inside the budget (review R1/R3)', () => {
        const start = source.indexOf("case 'atlas_chat':");
        const atlasCase = source.slice(start, source.indexOf("case 'monthly_audit':"));
        expect(atlasCase).toContain('strictReplyWithSalvage({');
        expect(atlasCase).toContain('salvage: toolSalvage');
        expect(atlasCase).toContain('minStrictMs: ATLAS_STRICT_MIN_MS');
        expect(atlasCase).toContain('regenerateHeadroomMs: ATLAS_RETRY_HEADROOM_MS');
        expect(atlasCase).not.toMatch(/const again = \(await strictTurn\(\)\)/);
    });

    it('stops an abandoned tool loop before its next tool call or shared write (review SEC-3/R2)', () => {
        for (const marker of ['async (model, signal) => {', 'async (toolModel, signal) => {']) {
            const at = source.indexOf(marker);
            expect(at).toBeGreaterThan(-1);
            const loop = source.slice(at, at + 8_000);
            expect(loop).toContain('!signal.aborted; round++');
            // After the Places search returns and before nearby state is written.
            const search = loop.indexOf('executeNearbyFoodSearch(');
            const check = loop.indexOf('if (signal.aborted) return res;', search);
            expect(check).toBeGreaterThan(search);
            expect(check).toBeLessThan(loop.indexOf('nearbyReplyState.attempted = true', search));
        }
    });
});
