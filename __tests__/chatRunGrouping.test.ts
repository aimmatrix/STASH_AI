/**
 * Bubble run grouping uses the neighbours that are actually on screen. The
 * assistant list is `[queuedAskRow, ...messages]` while a question waits, so the
 * FlatList index is shifted by one against `messages`; indexing `messages` with
 * it paired every bubble with the wrong neighbours (a bubble could group with
 * itself, or with a message two rows away).
 */
import fs from 'fs';
import path from 'path';
import { runBoundariesAt } from '../lib/chatRunGrouping';

const WINDOW = 5 * 60 * 1000;
const at = (hhmmss: string) => `2026-10-14T${hhmmss}.000Z`;
const msg = (id: string, role: 'user' | 'assistant', t: string) => ({ id, role, created_at: at(t) });

// Newest first, like the inverted FlatList data.
const m0 = msg('m0', 'user', '10:00:00');
const m1 = msg('m1', 'assistant', '09:59:30');
const m2 = msg('m2', 'user', '09:58:00');
const messages = [m0, m1, m2];
const queued = msg('queued', 'user', '10:00:30');

describe('runBoundariesAt', () => {
    it('plain list: a user bubble between replies is its own run', () => {
        expect(runBoundariesAt(messages, 0, WINDOW)).toEqual({ startsRun: true, endsRun: true });
        expect(runBoundariesAt(messages, 1, WINDOW)).toEqual({ startsRun: true, endsRun: true });
        expect(runBoundariesAt(messages, 2, WINDOW)).toEqual({ startsRun: true, endsRun: true });
    });

    it('with a queued row prepended, each bubble sees its REAL neighbours', () => {
        const list = [queued, ...messages];
        // The queued row follows m0 closely (same side): m0 no longer ends the run; the queued row does.
        expect(runBoundariesAt(list, 0, WINDOW)).toEqual({ startsRun: false, endsRun: true });
        // m0: older neighbour is the assistant reply (different side) -> it STARTS a run; newer is the queued row -> it does not end one.
        expect(runBoundariesAt(list, 1, WINDOW)).toEqual({ startsRun: true, endsRun: false });
        // m1 and m2 are unchanged by the prepend.
        expect(runBoundariesAt(list, 2, WINDOW)).toEqual({ startsRun: true, endsRun: true });
        expect(runBoundariesAt(list, 3, WINDOW)).toEqual({ startsRun: true, endsRun: true });
    });

    it('the old shifted-index lookup got m0 wrong (documents the bug)', () => {
        const list = [queued, ...messages];
        const index = 1; // m0's FlatList index
        const olderViaShift = messages[index + 1]; // m2: a user message two rows away
        const newerViaShift = messages[index - 1]; // m0 itself
        expect(olderViaShift).toBe(m2);
        expect(newerViaShift).toBe(m0);
        // The correct neighbours:
        expect(list[index + 1]).toBe(m1);
        expect(list[index - 1]).toBe(queued);
    });

    it('messages further apart than the window never group', () => {
        const far = [msg('a', 'user', '10:10:00'), msg('b', 'user', '10:00:00')];
        expect(runBoundariesAt(far, 0, WINDOW)).toEqual({ startsRun: true, endsRun: true });
        const close = [msg('a', 'user', '10:02:00'), msg('b', 'user', '10:00:00')];
        expect(runBoundariesAt(close, 0, WINDOW)).toEqual({ startsRun: false, endsRun: true });
        expect(runBoundariesAt(close, 1, WINDOW)).toEqual({ startsRun: true, endsRun: false });
    });

    it('edges and bad data are safe', () => {
        expect(runBoundariesAt([], 0, WINDOW)).toEqual({ startsRun: true, endsRun: true });
        expect(runBoundariesAt(messages, 99, WINDOW)).toEqual({ startsRun: true, endsRun: true });
        const bad = [msg('a', 'user', '10:00:00'), { id: 'b', role: 'user' as const, created_at: 'not a date' }];
        expect(runBoundariesAt(bad, 0, WINDOW)).toEqual({ startsRun: true, endsRun: true });
    });
});

describe('the assistant screen groups by the rendered list', () => {
    const SRC = fs.readFileSync(path.join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');

    it('renderMessageBody asks the helper with listData, not messages[index ± 1]', () => {
        const body = SRC.slice(SRC.indexOf('const renderMessageBody ='), SRC.indexOf('if (isUser) {', SRC.indexOf('const renderMessageBody =')));
        expect(body).toContain('runBoundariesAt(listData, index, GROUP_WINDOW_MS)');
        expect(body).not.toMatch(/messages\[index\s*[+-]\s*1\]/);
    });
});
