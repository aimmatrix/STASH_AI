/**
 * Guard: the one-shot Atlas auto-send ("Discuss with Atlas", ?ask= deep link,
 * empty-thread chips, retry, Roast Me) must never park its text in the
 * composer. Regression for 2026-09-08: the question showed twice — as the
 * pending bubble AND in the text input — until the financial context loaded
 * and the send fired. The text belongs in queuedAsk and goes straight to
 * sendMessage(text); "Keep as draft" is the only path into the composer.
 *
 * Source-scan test because the screen is a 5k-line hook-heavy component with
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

describe('assistant auto-ask never writes to the composer', () => {
    it('arms the auto-send in exactly one place, armAutoAsk, which sets queuedAsk and not inputText', () => {
        const nonNullArms = SRC.match(/autoAskRef\.current = (?!null)/g) ?? [];
        expect(nonNullArms).toHaveLength(1);
        const helper = block('const armAutoAsk = useCallback(', '}, []);');
        expect(helper).toContain('setQueuedAsk(trimmed)');
        expect(helper).not.toContain('setInputText');
    });

    it('the ?ask= capture effect does not pre-fill the composer', () => {
        const capture = block("const ask = typeof params.ask === 'string'", '}, [params.ask');
        expect(capture).toContain('armAutoAsk(ask)');
        expect(capture).not.toContain('setInputText');
    });

    it('the fire effect hands the queued text to sendMessage directly instead of gating on inputText', () => {
        const fire = block('if (autoAskRef.current && context && isOnline && !sending', '}, [context, isOnline, sending');
        expect(fire).toContain('void sendMessage(firing)');
        expect(fire).not.toMatch(/inputText\.trim\(\) === autoAskRef\.current/);
    });

    it('sendMessage accepts an explicit text and ignores the Send button press event', () => {
        const head = block('const sendMessage = useCallback(async (textOverride?: unknown)', 'isSendingRef.current = true;');
        expect(head).toContain("typeof textOverride === 'string'");
        expect(head).toContain('(fromQueue ? textOverride : inputText).trim()');
    });

    it('"Keep as draft" is the only path that moves the queued question into the composer', () => {
        expect(SRC).toMatch(/const draft = queuedAsk; autoAskRef\.current = null; setQueuedAsk\(null\); if \(draft\) setInputText\(draft\);/);
    });
});
