import fs from 'fs';
import path from 'path';

import {
    NEW_CONVERSATION_INACTIVITY_MINUTES,
    NEW_CONVERSATION_INACTIVITY_MS,
    shouldResumeConversation,
    shouldSkipAdoptionReload,
    shouldWipeOnConversationChange,
    withOptimisticSend,
} from '../lib/chatSession';

describe('shouldResumeConversation', () => {
    const NOW = 1_700_000_000_000; // fixed reference "now" (ms)
    const isoAgo = (msAgo: number) => new Date(NOW - msAgo).toISOString();
    const MIN = 60 * 1000;

    it('resumes when activity is recent (< 30 min)', () => {
        expect(shouldResumeConversation(isoAgo(5 * MIN), NOW)).toBe(true);
    });

    it('starts a new chat when activity is stale (> 30 min)', () => {
        expect(shouldResumeConversation(isoAgo(31 * MIN), NOW)).toBe(false);
    });

    it('resumes exactly at the 30-min boundary (<= threshold)', () => {
        expect(shouldResumeConversation(isoAgo(NEW_CONVERSATION_INACTIVITY_MS), NOW)).toBe(true);
    });

    it('starts a new chat just past the boundary', () => {
        expect(shouldResumeConversation(isoAgo(NEW_CONVERSATION_INACTIVITY_MS + 1), NOW)).toBe(false);
    });

    it('resumes (safe default) for null / undefined / unparseable timestamps', () => {
        expect(shouldResumeConversation(null, NOW)).toBe(true);
        expect(shouldResumeConversation(undefined, NOW)).toBe(true);
        expect(shouldResumeConversation('not-a-date', NOW)).toBe(true);
    });

    it('resumes when the timestamp is in the future (device clock skew)', () => {
        expect(shouldResumeConversation(new Date(NOW + 10 * MIN).toISOString(), NOW)).toBe(true);
    });

    it('honors a custom threshold', () => {
        expect(shouldResumeConversation(isoAgo(2 * MIN), NOW, MIN)).toBe(false);
        expect(shouldResumeConversation(isoAgo(30 * 1000), NOW, MIN)).toBe(true);
    });

    it('defaults to a 30-minute window', () => {
        expect(NEW_CONVERSATION_INACTIVITY_MINUTES).toBe(30);
        expect(NEW_CONVERSATION_INACTIVITY_MS).toBe(30 * 60 * 1000);
    });
});

describe('shouldWipeOnConversationChange', () => {
    it('wipes on a real switch (drawer pick, auto-resume, new chat)', () => {
        expect(shouldWipeOnConversationChange('a', 'b', null)).toBe(true);
        expect(shouldWipeOnConversationChange(null, 'a', null)).toBe(true);
        expect(shouldWipeOnConversationChange('a', null, null)).toBe(true);
    });

    it('does not wipe when the id did not change', () => {
        expect(shouldWipeOnConversationChange('a', 'a', null)).toBe(false);
        expect(shouldWipeOnConversationChange(null, null, null)).toBe(false);
    });

    it('keeps the thread when the first send just created this conversation', () => {
        expect(shouldWipeOnConversationChange(null, 'new', 'new')).toBe(false);
    });

    it('still wipes when the adopted id is a different conversation', () => {
        expect(shouldWipeOnConversationChange(null, 'drawer-pick', 'new')).toBe(true);
        expect(shouldWipeOnConversationChange('a', 'b', 'new')).toBe(true);
    });

    it('never treats a null next id as adopted', () => {
        expect(shouldWipeOnConversationChange('a', null, null)).toBe(true);
    });
});

describe('assistant screen adopts the conversation it creates', () => {
    const source = fs.readFileSync(path.join(process.cwd(), 'app/assistant/[id].tsx'), 'utf8');

    it('marks every setCurrentConversationId(newlyCreatedConvId) as adopted first', () => {
        const calls = source.match(/setCurrentConversationId\(newlyCreatedConvId\)/g) ?? [];
        expect(calls.length).toBeGreaterThan(0);
        const guarded =
            source.match(
                /adoptedConversationIdRef\.current = newlyCreatedConvId;\s*skipReloadConversationIdRef\.current = newlyCreatedConvId;\s*setCurrentConversationId\(newlyCreatedConvId\);\s*setHasMoreOlder\(false\)/g,
            ) ?? [];
        // The skip-reload marker keeps loadMessages from re-fetching (and merging
        // a stale copy of a since-retried question back in).
        // Without the adopted marker the A2 effect wipes the first-send thread
        // and the intro state flashes until the reload lands. It also marks
        // "nothing older": a conversation created seconds ago has no older page,
        // so onEndReached must not fire a pointless fetch + spinner flash.
        expect(guarded.length).toBe(calls.length);
    });

    it('clears loadingOlder unconditionally in loadOlderMessages finally', () => {
        // A gen bump mid-flight skipped a gen-guarded clear and left the footer
        // spinner stuck forever; loadingOlderRef allows one fetch at a time.
        expect(source).not.toMatch(/if \(gen === loadGenRef\.current\) setLoadingOlder\(false\)/);
        expect(source).toMatch(/finally \{[^}]*?setLoadingOlder\(false\);\s*loadingOlderRef\.current = false;/);
    });

    it('keeps sendFailed bubbles out of the model history and dedupes resends', () => {
        expect(source).toMatch(/!m\.id\.startsWith\('opener-'\) && !m\.sendFailed/);
        expect(source).toMatch(/withOptimisticSend\(prev, optimisticMsg\)/);
    });

    it('skips the adoption reload once, without bumping loadGenRef, and never leaves the skip stale', () => {
        const load = source.slice(source.indexOf('const loadMessages = useCallback'));
        const skipAt = load.indexOf('shouldSkipAdoptionReload(');
        const genAt = load.indexOf('++loadGenRef.current');
        expect(skipAt).toBeGreaterThan(-1);
        // The skip must return before the gen bump so a live send stays current.
        expect(skipAt).toBeLessThan(genAt);
        expect(load.slice(skipAt, genAt)).toMatch(/skipReloadConversationIdRef\.current = null;[\s\S]*?return;/);
        // Cleared on persona switch and on the A2 wipe branch.
        const clears = source.match(/skipReloadConversationIdRef\.current = null;/g) ?? [];
        expect(clears.length).toBe(3);
    });

    it('routes the A2 wipe decision through shouldWipeOnConversationChange', () => {
        expect(source).toMatch(/shouldWipeOnConversationChange\(/);
    });
});

describe('withOptimisticSend', () => {
    type M = { id: string; role: string; content: string; sendFailed?: boolean };
    const opt: M = { id: 'pending-2', role: 'user', content: 'hello' };

    it('prepends the optimistic bubble (newest first)', () => {
        const prev: M[] = [{ id: 'a', role: 'assistant', content: 'hi' }];
        expect(withOptimisticSend(prev, opt).map(m => m.id)).toEqual(['pending-2', 'a']);
    });

    it('replaces a failed bubble carrying the same text (trimmed)', () => {
        const prev: M[] = [{ id: 'pending-1', role: 'user', content: '  hello ', sendFailed: true }];
        expect(withOptimisticSend(prev, opt).map(m => m.id)).toEqual(['pending-2']);
    });

    it('keeps failed bubbles with different text and non-failed duplicates', () => {
        const prev: M[] = [
            { id: 'f', role: 'user', content: 'other', sendFailed: true },
            { id: 'ok', role: 'user', content: 'hello' },
            { id: 'asst', role: 'assistant', content: 'hello', sendFailed: true },
        ];
        expect(withOptimisticSend(prev, opt).map(m => m.id)).toEqual(['pending-2', 'f', 'ok', 'asst']);
    });
});

describe('shouldSkipAdoptionReload', () => {
    it('skips only when the current id is the adopted one', () => {
        expect(shouldSkipAdoptionReload('new', 'new')).toBe(true);
        expect(shouldSkipAdoptionReload('other', 'new')).toBe(false);
        expect(shouldSkipAdoptionReload('new', null)).toBe(false);
    });

    it('never skips a null id, even against a null skip marker', () => {
        expect(shouldSkipAdoptionReload(null, null)).toBe(false);
        expect(shouldSkipAdoptionReload(null, 'new')).toBe(false);
    });
});
