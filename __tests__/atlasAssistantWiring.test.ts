/**
 * Source-wiring guards for the Atlas reliability work in app/assistant/[id].tsx
 * (the screen is too heavy to render; same approach as atlasStopWaitingWiring).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
const between = (a: string, b: string) => {
    const i = src.indexOf(a);
    expect(i).toBeGreaterThan(-1);
    const j = src.indexOf(b, i);
    expect(j).toBeGreaterThan(i);
    return src.slice(i, j);
};

describe('assistant screen: queued-ask lifecycle', () => {
    it('no longer uses the one-shot ref or the unconditional queue clear', () => {
        expect(src).not.toContain('autoAskRef');
        expect(src).not.toContain('setQueuedAsk');
    });

    it('sendMessage has an explicit outcome type and every refusal path returns one', () => {
        const fn = between('const sendMessage = useCallback(', 'They went Pro with a question held');
        expect(fn).toContain('Promise<SendOutcome>');
        for (const o of ['empty', 'busy', 'no_context', 'offline', 'handled_locally', 'refused_quota', 'started', 'failed']) {
            expect(fn).toContain(`done('${o}')`);
        }
        expect(fn).not.toMatch(/\n\s*return;\s*\n/);
    });

    it('offline from the queue neither alerts nor moves the text to the composer', () => {
        const off = between('if (!isOnline) {', "return done('offline')");
        expect(off).toContain('if (!fromQueue)');
        expect(off).not.toContain('setInputText');
    });

    it('the queued ask is settled as started in the same block as the optimistic bubble', () => {
        const block = between('withOptimisticSend(prev, optimisticMsg)', 'let convId = currentConversationId;');
        expect(block).toContain('onAccepted?.()');
    });

    it('fire effect settles by key, wakes on sendIdleTick and guards unmount', () => {
        const eff = between('const st = askStateRef.current;', 'R3: an ask that has waited');
        expect(eff).toContain('canFire(st, env)');
        expect(eff).toContain('settle(cur, ask.key, outcome)');
        expect(eff).toContain('isMountedRef.current');
        expect(eff).toContain('sendIdleTick');
    });

    it('every release of isSendingRef wakes the dispatcher', () => {
        const releases = src.match(/isSendingRef\.current = false;[^\n]*/g) ?? [];
        expect(releases.length).toBeGreaterThan(0);
        for (const r of releases) expect(r).toContain('bumpIdle()');
    });

    it('retry checks the busy ref and arms with source retry', () => {
        const fn = between('const handleRetryTurn = useCallback(', 'Find me money');
        expect(fn).toContain('isSendingRef.current');
        expect(fn).toContain("'retry'");
    });
});

describe('assistant screen: context, starters, handoffs, navigation', () => {
    it('context fetch is generation-guarded and single-flight', () => {
        expect(src).toContain('contextGenRef');
        expect(src).toContain('contextInFlightRef');
        expect(src).toContain("atlasDiag('context.fetch'");
        expect(src).toMatch(/contextJsonRef\.current === json/);
    });

    it('context deadline is 15 s and cancels on cleanup', () => {
        expect(src).toContain('createContextDeadline(15000');
    });

    it('starters come from the registry, not label strings', () => {
        expect(src).toContain('startersFor(persona)');
        expect(src).not.toContain('coachPromptChips');
        expect(src).not.toContain('solonPromptChips');
        expect(src).toContain('chip: row.id');
        expect(src).toContain('testID={`starter-${row.id}`}');
        expect(between('const renderStarterRow', 'const queuedItem')).not.toContain('numberOfLines');
    });

    it('suggested questions disclosure is accessible and tied to the thread state', () => {
        expect(src).toContain('testID="suggested-questions-toggle"');
        expect(src).toContain('testID="suggested-questions-list"');
        expect(src).toContain('accessibilityState={{ expanded: suggestionsExpanded }}');
        expect(src).toContain("'Shows questions you can ask Atlas'");
        expect(src).toContain('const showSuggestionsToggle = !queuedAsk && messages.length > 1;');
        // Typing or waiting hides it in place: taking it away moved the whole thread.
        expect(src).toContain('const suggestionsAtRest = !sending && !inputText.trim();');
    });

    it('handoff params are decoded after context, armed once, and cleared', () => {
        const eff = between('const handoffSeenRef', 'Fire the queued ask once');
        expect(eff).toContain('seedFromHandoffParams');
        expect(eff).toContain('handoffSeenRef.current === sig');
        expect(eff).toContain("solonImpulse: '', solonFlag: ''");
        expect(eff).toContain("'handoff'");
        expect(eff.indexOf('context?.currencySymbol')).toBeLessThan(eff.indexOf('handoffSeenRef.current = sig'));
    });

    it('an unknown simulation action never navigates home', () => {
        const h = between("const action = parsed!.simulation_data!.suggested_action;", 'BubbleEnter');
        expect(h).toContain("action === 'Adjust Budget'");
        const elseBranch = h.slice(h.lastIndexOf('} else {'));
        expect(elseBranch).not.toContain('router.navigate');
        expect(elseBranch).toContain('ignored_unknown_action');
    });

    it('list data is memoised and the queued row has a stable timestamp', () => {
        expect(src).toContain('[queuedItem, messages]');
        expect(src).toContain('new Date(askState.queued.armedAt)');
    });

    it('never passes message text to diagnostics', () => {
        const calls = src.match(/atlasDiag\([^;]*\);/g) ?? [];
        for (const c of calls) expect(c).not.toMatch(/\btext\b\s*[:,}]|userMessage|\.text\b(?!_)/);
    });
});
