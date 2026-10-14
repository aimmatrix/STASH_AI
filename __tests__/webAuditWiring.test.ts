/**
 * __tests__/webAuditWiring.test.ts
 *
 * Source guards for the website money-check handoff. The screens involved
 * (root layout, dashboard, Money Scan, the plan flow) are too heavy to render
 * here, and each rule below is one careless edit away from a silent regression:
 * a second claimer, a navigation over onboarding, a scan spent on an audit that
 * was already analysed, or a code swallowed by the referral path.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function read(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

/** From `start` to the next line that begins a sibling at the same indent (or EOF). */
function block(src: string, start: string, end: string): string {
    const from = src.indexOf(start);
    expect({ start, found: from >= 0 }).toEqual({ start, found: true });
    const to = src.indexOf(end, from + start.length);
    expect({ end, found: to >= 0 }).toEqual({ end, found: true });
    return src.slice(from, to);
}

describe('capture: every entry path stores the code, none of them navigates', () => {
    const layout = read('app/_layout.tsx');

    it('the root deep-link handler stores a web-audit link as the pending code', () => {
        const handler = block(layout, 'const webAuditCode = parseWebAuditUrl(url);', 'Referral capture (growth plan #6)');
        expect(handler).toContain('setPendingWebAuditCode(webAuditCode)');
        // Stored and done: routing (or the route itself) does the rest.
        expect(handler).toContain('return;');
        expect(handler).not.toMatch(/router\.(push|replace)/);
    });

    it('the auth redirect rules know nothing about web-audit (signed-out links are just stored)', () => {
        expect(read('lib/authRoute.ts')).not.toContain('web-audit');
    });

    it('onboarding completion navigates nowhere new: the dashboard is the post-onboarding consumer', () => {
        // app/(auth)/onboarding.tsx replaces to /(tabs) and stops; the dashboard
        // that mounts there claims the audit, so it can never open over
        // OfferStep/ReminderStep or race the guard.
        expect(read('app/(auth)/onboarding.tsx')).not.toMatch(/webAudit|web-audit|MONEY_SCAN/i);
    });
});

describe('the bound claim has exactly two callers, both past onboarding', () => {
    it('the dashboard claims only for an onboarded real account, keyed on ids', () => {
        const dash = read('app/(tabs)/index.tsx');
        const effect = block(dash, 'const realUserId = user && user.is_anonymous !== true', 'Cold-start hydration');
        expect(effect).toContain('hasCompletedOnboarding !== true');
        // One focus effect for every dashboard handoff (lib/dashboardHandoff.ts):
        // `router` joined the deps when the invite pushes moved in next to the audit.
        expect(effect).toContain('useFocusEffect(useCallback(');
        expect(effect).toContain('[realUserId, hasCompletedOnboarding, router]');
        expect(effect).toContain("openWebAuditInMoneyScan(audit, 'push')");
        // Never keyed on the user object (re-issued on every token refresh).
        expect(effect).not.toMatch(/\[\s*user\s*[,\]]/);
    });

    it('the landing route replaces itself with Money Scan so Back skips its spinner', () => {
        const route = read('app/web-audit/[code].tsx');
        expect(route).toContain("openWebAuditInMoneyScan(audit, 'replace')");
        expect(route).toContain('hasCompletedOnboarding === true');
        // The analysis never rides in a route param.
        expect(route).not.toMatch(/params\s*:\s*\{[^}]*(analysis|payload)/);
        expect(route).not.toContain('router.push');
    });

    it('nothing else in the app claims the audit', () => {
        for (const file of [
            'app/_layout.tsx',
            'app/(auth)/onboarding.tsx',
            'components/onboarding/plan/PlanOnboardingFlow.tsx',
            'components/onboarding/plan/screens/SavePlanScreen.tsx',
            'components/BankImportScreen.tsx',
        ]) {
            expect({ file, claims: read(file).includes('consumePendingWebAudit') }).toEqual({ file, claims: false });
        }
    });
});

describe('Money Scan: a preloaded audit is a fresh result without the scan', () => {
    const src = read('components/BankImportScreen.tsx');
    const preload = block(src, 'const loadWebAuditAnalysis = async', 'const handleAnalyse = async');

    it('uses the same processing as an upload, and only that one function processes a response', () => {
        expect(preload).toContain('processAnalysisResponse(');
        expect(preload).toContain("origin: 'web_audit'");
        const analyse = block(src, 'const handleAnalyse = async', 'const toggleSubscription');
        expect(analyse).toContain('processAnalysisResponse(');
        expect(analyse).toContain("origin: 'upload'");
        // The bills/score/budget code lives in the shared function, not copied.
        // It moved into the pure lib/statementResponse (so a result restored from
        // the device is processed by the very same code); the screen only calls it.
        const lib = read('lib/statementResponse.ts');
        expect(src.match(/processStatementResponse\(/g)).toHaveLength(1);
        expect(src).not.toContain('statementScoreFromAnalysis(');
        expect(lib.match(/statementScoreFromAnalysis\(/g)).toHaveLength(1);
        expect(lib.match(/normalizeItemizedLines\(analysis/g)).toHaveLength(1);
    });

    it('never calls analyze-bank-statement, reads a file, or spends a scan', () => {
        expect(preload).not.toContain('invokeAuthedFunction');
        expect(preload).not.toContain('analyze-bank-statement');
        expect(preload).not.toContain('FileSystem');
        expect(preload).not.toContain('scanCountKey');
        expect(preload).not.toContain('setScannedBefore');
        expect(preload).not.toContain('refreshFreeTries');
        expect(preload).not.toContain('promptUpgrade');
        expect(preload).not.toContain('setIsPro');
        // One upload call in the whole screen.
        expect(src.match(/invokeAuthedFunction\('analyze-bank-statement'/g)).toHaveLength(1);
    });

    it('the scan analytics count uploads only', () => {
        const shared = block(src, 'const processAnalysisResponse = async', 'const handleAnalyse = async');
        expect(shared).toMatch(/if \(ctx\.origin === 'upload'\) \{\s*track\('statement_scan_completed'/);
    });

    it('keeps the screenshot cleanup the upload path promises', () => {
        // pickerCacheCleanup.test.ts matches these two lines adjacent.
        expect(src).toMatch(/void deletePickerCacheCopies\(screenshots\.map\(s => s\.uri\)\);\s*setScreenshots\(\[\]\);/);
    });

    it('only the Money Scan route accepts a handed-over audit, and the dashboard modal does not', () => {
        expect(read('app/(tabs)/import.tsx')).toContain('<BankImportScreen acceptWebAudit onScanTransactions={handleScanTransactions} />');
        expect(read('app/(tabs)/index.tsx')).toContain('<BankImportScreen onScanTransactions={handleImportScanTransactions} />');
        expect(read('app/(tabs)/index.tsx')).not.toContain('<BankImportScreen acceptWebAudit');
        // Not before the Pro check, and not before the account's currency has
        // been read (it reads as GBP until then, which would pass the guard).
        expect(src).toContain('if (!acceptWebAudit || !user?.id || loadingPro || currencyLoading) return;');
        expect(src).toContain('loading: currencyLoading } = useCurrency()');
    });

    it('never processes an audit that is in another currency than the account, and says what to do', () => {
        const check = preload.indexOf('webAuditCurrencyMismatch(audit.payload, currencyCode)');
        expect(check).toBeGreaterThan(-1);
        // Before anything is cleared, processed, scored or applied.
        expect(check).toBeLessThan(preload.indexOf('analysisRuns.begin()'));
        expect(check).toBeLessThan(preload.indexOf('beginAnalysisRun(runId)'));
        expect(check).toBeLessThan(preload.indexOf('processAnalysisResponse('));
        const onMismatch = block(preload, 'if (mismatch) {', 'try {');
        expect(onMismatch).toContain('setWebAuditMismatch(mismatch)');
        // Terminal: nothing to retry, so the pending code goes.
        expect(onMismatch).toContain('discardWebAudit(audit.code)');
        expect(onMismatch).toContain('return;');
        expect(onMismatch).not.toContain('acknowledgeWebAuditLoaded');
        // The compared currency is the one the score is computed with.
        expect(read('lib/statementResponse.ts')).toMatch(/statementScoreFromAnalysis\(rawAnalysis, \{[^}]*currencyCode,/s);
        expect(src).toMatch(/processStatementResponse\(data, \{[^}]*currencyCode,/s);
        // One translated line with both currencies filled in.
        expect(src).toContain(
            "translateUiString('This money check was in {0}, but your Stash uses {1}. Scan your statement here instead.')",
        );
        expect(src).toContain('fillWebAuditCurrencyLine(');
    });

    it('spends the pending code only after the shared processing has succeeded', () => {
        const processed = preload.indexOf('await processAnalysisResponse(');
        const ack = preload.indexOf('acknowledgeWebAuditLoaded(audit.code)');
        const failure = preload.indexOf('catch (error)');
        expect(processed).toBeGreaterThan(-1);
        expect(ack).toBeGreaterThan(processed);
        // Inside the try, so the failure path (Analysis Failed alert) keeps the
        // code and the next launch retries.
        expect(ack).toBeLessThan(failure);
        expect(preload.slice(failure, preload.indexOf('// Pick up an audit handed over'))).not.toContain('acknowledgeWebAuditLoaded');
        expect(preload).not.toContain('clearPendingWebAuditCode');
    });

    it('is the only place that spends the code: the route and the dashboard never clear it', () => {
        for (const file of ['app/web-audit/[code].tsx', 'app/(tabs)/index.tsx']) {
            const text = read(file);
            // A call, not a mention: the comments explain who does spend it.
            expect({ file, clears: /\b(?:clearPendingWebAuditCode|acknowledgeWebAuditLoaded|discardWebAudit)\s*\(/.test(text) })
                .toEqual({ file, clears: false });
        }
        for (const file of ['app/_layout.tsx', 'components/onboarding/plan/PlanOnboardingFlow.tsx']) {
            expect({ file, acks: /\backnowledgeWebAuditLoaded\s*\(/.test(read(file)) }).toEqual({ file, acks: false });
        }
    });

    it('hears about an audit that arrives while the tab is already mounted', () => {
        expect(src).toContain('subscribeWebAuditHandoff(take)');
        expect(src).toContain('takeWebAuditForAccount(user.id)');
    });

    it('only ever takes the audit through the account check, never the raw store', () => {
        // The raw store hands over whatever is held; takeWebAuditForAccount hands
        // it to the account that claimed it and drops anyone else's.
        expect(src).not.toMatch(/\btakeWebAuditHandoff\s*\(/);
        expect(src).not.toContain('setWebAuditHandoff');
    });

    it('rebuilds the response through the one function that carries the balance check', () => {
        expect(preload).toContain('responseFromWebAuditPayload(audit.payload)');
        // The shared processing reads the verdict at the top of the response
        // first, which is where responseFromWebAuditPayload puts it.
        const shared = block(src, 'const processAnalysisResponse = async', 'const loadWebAuditAnalysis = async');
        expect(shared).toContain('setReconciliation(view.reconciliation)');
        expect(read('lib/statementResponse.ts')).toContain('(data as { reconciliation?: unknown })?.reconciliation');
    });
});

describe('Money Scan: an upload and a website audit never run into each other', () => {
    // The behaviour itself is driven end to end in bankImportWebAuditOverlap.test.tsx
    // (a real render). These guard the ORDER of the checks, which is what a
    // careless edit breaks without failing anything else.
    const src = read('components/BankImportScreen.tsx');
    const at = (text: string, needle: string): number => {
        const index = text.indexOf(needle);
        expect({ needle, found: index >= 0 }).toEqual({ needle, found: true });
        return index;
    };

    it('every run takes its id in the tick it starts, right before it clears the screen', () => {
        // One for an upload, one for an audit, the currency refusal below (it only
        // supersedes, it never runs), one for a scan restored from the device, and
        // the bump on unmount that silences whatever is still in flight. Nothing
        // else starts a run.
        expect(src.match(/analysisRuns\.begin\(\)/g)).toHaveLength(5);
        expect(src.match(/beginAnalysisRun\(runId\)/g)).toHaveLength(3);
        expect(src).toMatch(/const runId = analysisRuns\.begin\(\);\s*const \{ scanCountKey, firstScoreKey \} = await beginAnalysisRun\(runId\);/);
        expect(src).toMatch(/const runId = analysisRuns\.begin\(\);\s*try \{\s*const \{ firstScoreKey \} = await beginAnalysisRun\(runId\);/);
    });

    it('the shared processing waits for the profile FIRST and writes state only in the synchronous stretch after the check', () => {
        const shared = block(src, 'const processAnalysisResponse = async', 'const loadWebAuditAnalysis = async');
        const profile = at(shared, ".single();");
        const guard = at(shared, 'if (!analysisRuns.isActive(runId)) return null;');
        const firstWrite = at(shared, 'setSubscriptions(subs)');
        const lastWrite = at(shared, 'setWebAuditOrigin(');
        expect(profile).toBeLessThan(guard);
        expect(guard).toBeLessThan(firstWrite);
        // Nothing awaits between the check and the last write: no other run can
        // slip in half way and leave half of each on screen.
        expect(shared.slice(guard, lastWrite)).not.toMatch(/\bawait\b/);
        // Nothing wrote state before the check.
        expect(shared.slice(0, guard)).not.toMatch(/\bset[A-Z]\w*\(/);
    });

    it('the duplicate check is tied to its run: stale bills raise no groups and no alert', () => {
        expect(src).toContain("void runDuplicateCheck(subs, runId, ctx.origin !== 'restore');");
        const check = block(src, 'const runDuplicateCheck = async', 'Record an already-passed subscription charge');
        const guard = at(check, 'if (!analysisRuns.isActive(runId)) return;');
        expect(guard).toBeGreaterThan(at(check, 'await supabase'));
        expect(guard).toBeLessThan(at(check, 'setDuplicateGroups(groups)'));
        expect(guard).toBeLessThan(at(check, 'Alert.alert('));
    });

    it('the baseline reads never write for a run that has been superseded', () => {
        const begin = block(src, 'const beginAnalysisRun = async', 'const processAnalysisResponse');
        // Nothing is written after an await without asking first.
        expect(at(begin, 'if (!analysisRuns.isActive(runId)) return { scanCountKey, firstScoreKey };'))
            .toBeLessThan(at(begin, 'setFirstStatementScore(null)'));
        expect(begin).toContain('if (Number.isFinite(parsed) && analysisRuns.isActive(runId)) setFirstStatementScore(parsed);');
    });

    it('an audit is acknowledged only after its processing landed AND it is still the active run', () => {
        const load = block(src, 'const loadWebAuditAnalysis = async', '// Pick up an audit handed over');
        const processing = at(load, 'await processAnalysisResponse(');
        const stillActive = at(load, 'if (!processed || !analysisRuns.isActive(runId)) return;');
        const ack = at(load, 'acknowledgeWebAuditLoaded(audit.code)');
        expect(processing).toBeLessThan(stillActive);
        expect(stillActive).toBeLessThan(ack);
        // The baseline seed and the sheet opening are the audit's own, so they ask too.
        expect(at(load, 'if (analysisRuns.isActive(runId)) setExpandWhenReady(true);')).toBeGreaterThan(ack);
        // A superseded run raises no alert (the run that replaced it owns the screen).
        const failure = load.slice(at(load, 'catch (error)'));
        expect(at(failure, 'if (!analysisRuns.isActive(runId)) return;')).toBeLessThan(at(failure, 'Alert.alert('));
    });

    it('a handoff is not even taken while an upload is reserved, and is looked for again when it ends', () => {
        // The live line stays as it was: the eligibility guard is unchanged.
        expect(src).toContain('if (!acceptWebAudit || !user?.id || loadingPro || currencyLoading) return;');
        const take = block(src, 'const take = () => {', 'takeWebAuditRef.current = take;');
        // Before the take-once read, or the handoff would be consumed and lost.
        expect(at(take, 'if (!analysisRuns.canStartWebAudit()) return;')).toBeLessThan(at(take, 'takeWebAuditForAccount(user.id)'));

        const wrapper = block(src, 'const handleAnalyse = async', 'const analyseStatements = async');
        expect(at(wrapper, 'if (!analysisRuns.reserveUpload()) return;')).toBeLessThan(at(wrapper, 'await analyseStatements()'));
        const ending = wrapper.slice(at(wrapper, 'finally {'));
        // Released first, then looked for again: the other way round it would be refused.
        expect(at(ending, 'analysisRuns.releaseUpload();')).toBeLessThan(at(ending, 'takeWebAuditRef.current?.();'));
    });

    it('a link refused for its currency still supersedes an older audit that is loading', () => {
        const refusal = block(src, 'if (mismatch) {', 'const runId = analysisRuns.begin();');
        // Before the notice is shown and before the code is discarded: from here
        // the older audit's continuations are stale and cannot land under it.
        expect(at(refusal, 'analysisRuns.begin();')).toBeLessThan(at(refusal, 'setWebAuditMismatch(mismatch)'));
        expect(at(refusal, 'analysisRuns.begin();')).toBeLessThan(at(refusal, 'discardWebAudit(audit.code)'));
        // It never processes or acknowledges: it is a refusal, not a run.
        expect(refusal).not.toContain('beginAnalysisRun');
        expect(refusal).not.toContain('acknowledgeWebAuditLoaded');
    });

    it('an upload that produced a result keeps it: the held audit is left alone, not re-taken', () => {
        const wrapper = block(src, 'const handleAnalyse = async', 'const analyseStatements = async');
        const ending = wrapper.slice(at(wrapper, 'finally {'));
        // Released first; then either leave the held handoff (result on screen) or look for it (none).
        const release = at(ending, 'analysisRuns.releaseUpload();');
        const leave = at(ending, 'if (uploadProducedResultRef.current) leftForFreshScanRef.current = peekWebAuditHandoffId();');
        const retake = at(ending, 'else takeWebAuditRef.current?.();');
        expect(release).toBeLessThan(leave);
        expect(leave).toBeLessThan(retake);
        // The flag is reset when an upload starts and set only once its own result was applied.
        expect(at(wrapper, 'uploadProducedResultRef.current = false;')).toBeLessThan(at(wrapper, 'await analyseStatements()'));
        const analyse = block(src, 'const analyseStatements = async', 'const toggleSubscription');
        expect(analyse).toMatch(/if \(!processed\) return;\s*uploadProducedResultRef\.current = true;/);
        expect(analyse.match(/uploadProducedResultRef\.current = true/g)).toHaveLength(1);
    });

    it('take() leaves exactly the handoff that was held for the kept result, and no newer one', () => {
        const take = block(src, 'const take = () => {', 'takeWebAuditRef.current = take;');
        const gate = at(take, 'if (!analysisRuns.canStartWebAudit()) return;');
        const left = at(take, 'if (heldId !== null && heldId === leftForFreshScanRef.current) return;');
        expect(gate).toBeLessThan(left);
        // Still before the take-once read.
        expect(left).toBeLessThan(at(take, 'takeWebAuditForAccount(user.id)'));
        // Compared by the handoff's own id, never by "anything is held".
        expect(take).not.toMatch(/leftForFreshScanRef\.current !== null/);
    });

    it('the upload path asks whether it is still the active run before it raises or writes anything', () => {
        const analyse = block(src, 'const analyseStatements = async', 'const toggleSubscription');
        expect(analyse).toMatch(/const \{ data, error \} = await invokeAuthedFunction\([\s\S]*?\n\s*if \(!analysisRuns\.isActive\(runId\)\) return;\s*\n\s*if \(error\) \{/);
        expect(analyse).toContain('if (!processed) return;');
        expect(analyse).toMatch(/\} catch \(error: any\) \{\s*if \(!analysisRuns\.isActive\(runId\)\) return;/);
    });
});

describe('the pending key has one writer: the queue in lib/webAudit.ts', () => {
    const SOURCE_DIRS = ['app', 'components', 'lib', 'context', 'hooks', 'utils'];
    const KEY_MENTION = /PENDING_WEB_AUDIT_KEY|pending:web_audit_code/;

    function sources(dir: string): string[] {
        let entries: string[] = [];
        try { entries = readdirSync(join(__dirname, '..', dir)); } catch { return []; }
        return entries.flatMap((name) => {
            const rel = `${dir}/${name}`;
            if (name === 'node_modules' || name === '__tests__') return [];
            const full = join(__dirname, '..', rel);
            if (statSync(full).isDirectory()) return sources(rel);
            return /\.(ts|tsx)$/.test(name) ? [rel] : [];
        });
    }

    it('nothing else in the app names the key (set, remove or clear it only through the helpers)', () => {
        const offenders = SOURCE_DIRS.flatMap(sources)
            .filter((file) => file !== 'lib/webAudit.ts')
            .filter((file) => KEY_MENTION.test(read(file)));
        expect(offenders).toEqual([]);
    });

    it('inside lib/webAudit.ts every write to it runs in the queue', () => {
        const lib = read('lib/webAudit.ts');
        // One chunk per top-level function: a chunk that writes must queue.
        const chunks = lib.split(/\n(?=(?:export )?(?:async )?function )/);
        const writers = chunks.filter((chunk) => /AsyncStorage\.(?:setItem|removeItem|multiRemove|multiSet|mergeItem|clear)\(/.test(chunk));
        expect(writers.length).toBeGreaterThanOrEqual(2);
        for (const chunk of writers) {
            expect({ chunk: chunk.split('\n')[0], queued: chunk.includes('withPendingKeyLock(') })
                .toEqual({ chunk: chunk.split('\n')[0], queued: true });
        }
        // The queue's tail never rejects: a failed storage call cannot block the next.
        expect(lib).toContain('pendingKeyTail = run.then(() => undefined, () => undefined);');
        // A conditional clear checks and removes inside one queued turn.
        const clear = block(lib, 'export async function clearPendingWebAuditCode', '/* ------------------------------------------------------------------- claim */');
        const turn = clear.slice(clear.indexOf('withPendingKeyLock('));
        expect(turn).toContain('await AsyncStorage.getItem(PENDING_WEB_AUDIT_KEY)');
        expect(turn).toContain('await AsyncStorage.removeItem(PENDING_WEB_AUDIT_KEY)');
    });
});

describe('a claimed audit never outlives the account that claimed it', () => {
    it('the auth context resets the handoff when the user id changes, keyed on the id', () => {
        const auth = read('context/AuthContext.tsx');
        expect(auth).toContain("import { resetWebAuditSessionState } from '../lib/webAudit';");
        const apply = block(auth, 'const nextUserId = nextUser?.id ?? null;', 'setSession(nextSession);');
        expect(apply).toContain('lastSessionUserIdRef.current !== nextUserId');
        expect(apply).toContain('resetWebAuditSessionState()');
        // Runs before the new user is published, and inside its own try so a
        // failure can never block the auth state.
        expect(apply).toContain('try {');
        expect(apply).toContain('} catch {');
        // The user object is re-issued on every token refresh; it is never the key.
        expect(apply).not.toMatch(/lastSessionUserIdRef\.current !== nextUser\b/);
    });

    it('the claim pins the account: the id is read before the call and compared after it', () => {
        const lib = read('lib/webAudit.ts');
        const consume = block(lib, 'export async function consumePendingWebAudit', '/**\n * Money Scan has loaded the audit');
        const before = consume.indexOf('const claimantId = await readRealUserId();');
        const call = consume.indexOf('await claimWebAudit(code)');
        const after = consume.indexOf('(await readRealUserId()) !== claimantId');
        const open = consume.indexOf('deps.open(');
        expect(before).toBeGreaterThan(-1);
        expect(call).toBeGreaterThan(before);
        expect(after).toBeGreaterThan(call);
        // Before the answer is acted on (the not_found clear included) and before `open`.
        expect(after).toBeLessThan(consume.indexOf("claim.status === 'not_found'"));
        expect(after).toBeLessThan(open);
        expect(consume).toContain('claimantId,');
        // getSession, never the network-backed getUser.
        expect(lib).not.toContain('auth.getUser');
    });
});

describe('onboarding pre-fill: offered as a review, never added silently', () => {
    const flow = read('components/onboarding/plan/PlanOnboardingFlow.tsx');

    it('reads the audit on the anonymous scan session and never claims or clears it', () => {
        expect(flow).toContain('loadWebAuditForPrefill({ ensureSession: ensureScanSession })');
        expect(flow).not.toContain('consumePendingWebAudit');
        expect(flow).not.toContain('clearPendingWebAuditCode');
        expect(flow).not.toContain('claimWebAudit(');
    });

    it('turns the audit into the same review a statement scan gets, then waits for the student', () => {
        const offer = block(flow, 'const offerScreen = draft?.screen ?? null;', '[webAudit, offerScreen');
        expect(offer).toContain("offerScreen !== 'payments'");
        expect(offer).toContain('statementScanResultFromResponse(responseFromWebAuditPayload(audit)');
        expect(offer).toContain("setSheet('scan')");
        // Payments are written only by addFoundPayments (the sheet's Add button).
        expect(offer).not.toContain('payments:');
        expect(offer).not.toContain('patch(');
    });
});

describe('typed code: the audit shape is tested before any other', () => {
    it('SavePlanScreen sorts a website code before the referral path can see it', () => {
        const screen = read('components/onboarding/plan/screens/SavePlanScreen.tsx');
        const capture = block(screen, 'const captureCode = async', 'const handleSocial');
        const audit = capture.indexOf('isWebAuditCode(typed)');
        expect(audit).toBeGreaterThan(-1);
        expect(audit).toBeLessThan(capture.indexOf('typed.length < 4'));
        expect(audit).toBeLessThan(capture.indexOf('capturePendingReferralCode('));
    });

    it('the creator-code rule sits next to the regex it protects', () => {
        const lib = read('lib/webAudit.ts');
        const rule = lib.indexOf('a creator code must NEVER be issued');
        const regex = lib.indexOf('export const WEB_AUDIT_CODE_RE');
        expect(rule).toBeGreaterThan(-1);
        expect(regex).toBeGreaterThan(rule);
        expect(regex - rule).toBeLessThan(1800);
    });
});
