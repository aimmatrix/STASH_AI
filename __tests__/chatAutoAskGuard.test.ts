/**
 * Guard: a one-shot Atlas/Solon question ("Discuss with Atlas", ?ask= deep
 * link, send-kind starter chips, handoff seeds, tap-to-retry, Roast Me) is
 * never parked in the composer while it waits. Regression for 2026-09-08: the
 * question showed twice, as the pending bubble AND in the text input, until
 * the financial context loaded and the send fired.
 *
 * The old one-shot ref (autoAskRef / queuedAsk state) has been replaced by the
 * dispatcher in lib/atlasAutoAsk.ts (arm -> begin -> settle, plus keepAsDraft
 * and retryNow). The screen holds it in `askState` / `askStateRef` and writes it
 * through `setAsk`; the queued text is `askState.queued?.text`. The user-facing
 * contract is unchanged:
 *  - an accepted arm writes only dispatcher state, never the composer;
 *  - the fire effect sends the queued text straight to sendMessage(text, {askKey})
 *    once context is ready / online / not busy, never gated on inputText;
 *  - the only queued -> composer moves are "Keep as draft" and the failure
 *    hand-back (a throw before the optimistic bubble existed);
 *  - the single deliberate composer write inside armAutoAsk is for an ask that
 *    arrives while another is already IN FLIGHT: it goes to an EMPTY composer
 *    (otherwise it is dropped with a haptic) so the tap is never silently lost.
 *
 * Source-scan test because the screen is a 6k-line hook-heavy component with
 * no render harness; the invariants below are what make the bug impossible.
 */
import fs from 'fs';
import path from 'path';

const SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');

function block(startMarker: string, endMarker: string): string {
    const start = SRC.indexOf(startMarker);
    expect(start).toBeGreaterThan(-1);
    const end = SRC.indexOf(endMarker, start);
    expect(end).toBeGreaterThan(start);
    return SRC.slice(start, end);
}

function count(haystack: string, needle: string): number {
    return haystack.split(needle).length - 1;
}

describe('assistant auto-ask never writes to the composer', () => {
    it('the old one-shot ref/state is gone; the dispatcher owns the queue', () => {
        expect(SRC).not.toContain('autoAskRef');
        expect(SRC).not.toContain('setQueuedAsk');
        expect(SRC).toContain('const askStateRef = useRef<AutoAskState>(askState);');
        expect(SRC).toContain('const queuedAsk = askState.queued?.text ?? null;');
    });

    it('arms through armAutoAsk -> arm(); an accepted arm sets dispatcher state and not inputText', () => {
        // One runtime arm site (the other arm( call seeds the initial ?ask= state).
        expect(count(SRC, 'arm(askStateRef.current,')).toBe(1);
        const helper = block('const armAutoAsk = useCallback(', '}, [setAsk]);');
        const from = helper.indexOf('if (res.accepted) {');
        expect(from).toBeGreaterThan(-1);
        const accepted = helper.slice(from, helper.indexOf('return;', from));
        expect(accepted).toContain('setAsk(res.state)');
        expect(accepted).not.toContain('setInputText');
    });

    it('the only composer write in armAutoAsk is an in-flight collision into an EMPTY composer', () => {
        const helper = block('const armAutoAsk = useCallback(', '}, [setAsk]);');
        expect(count(helper, 'setInputText(')).toBe(1);
        const inFlight = helper.slice(helper.indexOf("if (res.reason === 'in_flight') {"));
        expect(inFlight).toMatch(/if \(!inputTextRef\.current\.trim\(\)\) \{\s*setInputText\(trimmed\);/);
        // A non-empty composer is never overwritten: the new text is dropped with a haptic.
        expect(inFlight).toContain('Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)');
        // Nothing before the in-flight branch (accept / replace / drop logging) touches the composer.
        expect(helper.slice(0, helper.indexOf("if (res.reason === 'in_flight') {"))).not.toContain('setInputText');
    });

    it('the initial ?ask= seed and the ?ask= capture effect arm without pre-filling the composer', () => {
        const seed = block('const [askState, setAskState] = useState<AutoAskState>(', 'const askStateRef');
        expect(seed).toContain("arm(INITIAL_AUTO_ASK_STATE, { key: 'deep_link:0', text: ask, source: 'deep_link' }");
        expect(seed).not.toContain('setInputText');

        const capture = block("const q = askStateRef.current.queued;", '}, [params.ask, armAutoAsk]);');
        expect(capture).toContain("armAutoAsk(ask, 'deep_link')");
        expect(capture).not.toContain('setInputText');
    });

    it('the fire effect hands the queued text to sendMessage directly instead of gating on inputText', () => {
        const fire = block('const st = askStateRef.current;', '}, [askState, context, isOnline, sending');
        expect(fire).toContain('canFire(st, env)');
        expect(fire).toContain('sendMessage(ask.text, { askKey: ask.key })');
        // Everything up to the send (gating, begin, roast routing) never reads the composer.
        expect(fire.slice(0, fire.indexOf('sendMessage(ask.text'))).not.toMatch(/inputText/i);
        expect(fire).not.toMatch(/inputText\.trim\(\) === /);
    });

    it('the failure hand-back is the only composer write in the fire effect, and only into a free composer', () => {
        const fire = block('const st = askStateRef.current;', '}, [askState, context, isOnline, sending');
        expect(count(fire, 'setInputText(')).toBe(1);
        expect(fire).toMatch(
            /outcome === 'failed' && stillOurs && !inputTextRef\.current\.trim\(\)\) \{\s*setInputText\(ask\.text\);/,
        );
    });

    it('"Keep as draft" moves the queued question into the composer via keepAsDraft only', () => {
        const keep = block('const handleAskKeepDraft = useCallback(', '}, [setAsk]);');
        expect(keep).toContain('keepAsDraft(askStateRef.current)');
        expect(keep).toContain('if (r.draft === null) return;');
        expect(keep).toContain('setAsk(r.state)');
        expect(keep).toMatch(/setInputText\(\(cur\) => \(cur\.trim\(\) \? `\$\{cur\.trim\(\)\} \$\{draft\}` : draft\)\)/);
    });

    it('no other path hands a queued ask to the composer', () => {
        // Every setInputText(<queued text>) in the file: armAutoAsk's in-flight
        // collision, the fire effect's failure hand-back, and Keep as draft.
        expect(count(SRC, 'setInputText(trimmed)')).toBe(1);
        expect(count(SRC, 'setInputText(ask.text)')).toBe(1);
        expect(count(SRC, 'setInputText((cur) => (cur.trim() ?')).toBe(1);
        // The queued row is rendered from dispatcher state, not from the composer.
        expect(SRC).toContain('content: askState.queued.text');
    });

    it('sendMessage accepts an explicit text and ignores the Send button press event', () => {
        const head = block('const sendMessage = useCallback(async (textOverride?: unknown', 'isSendingRef.current = true;');
        expect(head).toContain('opts?: { askKey?: string }');
        expect(head).toContain("typeof textOverride === 'string'");
        expect(head).toContain('(fromQueue ? textOverride : inputText).trim()');
        // A queued question stays queued when offline: no alert, no draft move.
        expect(head).toContain('if (!fromQueue) {');
    });
});
