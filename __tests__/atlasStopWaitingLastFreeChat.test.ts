/**
 * "Stop waiting" must survive the LAST free chat.
 *
 * sendMessage optimistically drops the free-chat counter before the request
 * runs (atlasRemaining 1 -> 0), which flips quotaLocked true while the reply is
 * still pending. The whole composer branch, Stop waiting included, used to be
 * replaced by the upsell panel at that moment, so the user could not stop the
 * wait. The control now belongs to the request, not to the quota: it is derived
 * independently (lib/atlasComposerState.ts) and rendered in both branches.
 *
 * The screen is too heavy to render in jest, so the pure state function carries
 * the behaviour and source guards pin the placement.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { atlasComposerState, type AtlasComposerStateInput } from '../lib/atlasComposerState';

const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
const at = (needle: string, from = 0) => {
    const index = src.indexOf(needle, from);
    expect(index).toBeGreaterThan(-1);
    return index;
};

const base: AtlasComposerStateInput = {
    isPro: false,
    atlasRemaining: 5,
    hasActiveCheckin: false,
    sending: false,
    hasCancellableRequest: false,
    cancelledRequestConversationId: null,
    currentConversationId: 'c1',
};

describe('atlasComposerState', () => {
    it('sending with exactly ONE free chat left: the lock comes on AND the wait can be stopped', () => {
        // Before the send: one chat left, composer open, nothing to stop.
        const before = atlasComposerState({ ...base, atlasRemaining: 1 });
        expect(before).toEqual({ quotaLocked: false, showStopWaiting: false, showStoppedNotice: false });

        // sendMessage: optimistic decrement (1 -> 0), then executeSend saves the
        // conversation and message. The lock is on already, but there is nothing to
        // stop yet: the button is offered only once the AI request itself starts.
        const saving = atlasComposerState({ ...base, atlasRemaining: 0, sending: true, hasCancellableRequest: false });
        expect(saving.quotaLocked).toBe(true);
        expect(saving.showStopWaiting).toBe(false);

        // The AI request starts: the request is handed to the button.
        const pending = atlasComposerState({
            ...base, atlasRemaining: Math.max(0, 1 - 1), sending: true, hasCancellableRequest: true,
        });
        expect(pending.quotaLocked).toBe(true);
        expect(pending.showStopWaiting).toBe(true);
    });

    it('out of chats and idle: the panel is up and there is nothing to stop', () => {
        const idle = atlasComposerState({ ...base, atlasRemaining: 0 });
        expect(idle).toEqual({ quotaLocked: true, showStopWaiting: false, showStoppedNotice: false });
    });

    it('the stop control follows the request alone, never the quota', () => {
        for (const atlasRemaining of [0, 1, 5]) {
            for (const isPro of [true, false, null]) {
                const s = atlasComposerState({ ...base, isPro, atlasRemaining, sending: true, hasCancellableRequest: true });
                expect(s.showStopWaiting).toBe(true);
            }
        }
        // Sending but not yet holding a request (the saves before the AI request),
        // or a request but not sending: no control.
        expect(atlasComposerState({ ...base, sending: true }).showStopWaiting).toBe(false);
        expect(atlasComposerState({ ...base, hasCancellableRequest: true }).showStopWaiting).toBe(false);
    });

    it('keeps the lock rules exactly as they were', () => {
        expect(atlasComposerState({ ...base, isPro: true, atlasRemaining: 0 }).quotaLocked).toBe(false);
        expect(atlasComposerState({ ...base, isPro: null, atlasRemaining: 0 }).quotaLocked).toBe(false);
        expect(atlasComposerState({ ...base, atlasRemaining: 0, hasActiveCheckin: true }).quotaLocked).toBe(false);
        expect(atlasComposerState({ ...base, atlasRemaining: 3 }).quotaLocked).toBe(false);
    });

    it('shows "Stopped." only for this conversation and only once the wait is over', () => {
        const stopped = { ...base, cancelledRequestConversationId: 'c1' };
        expect(atlasComposerState(stopped).showStoppedNotice).toBe(true);
        expect(atlasComposerState({ ...stopped, sending: true }).showStoppedNotice).toBe(false);
        expect(atlasComposerState({ ...stopped, currentConversationId: 'c2' }).showStoppedNotice).toBe(false);
        // A stop on the last free chat still says so, under the upsell panel.
        expect(atlasComposerState({ ...stopped, atlasRemaining: 0 })).toMatchObject({ quotaLocked: true, showStoppedNotice: true });
    });
});

describe('app/assistant/[id].tsx renders the stop control outside the quota conditional', () => {
    const quotaBranchStart = () => at('{quotaLocked ? (');
    const composerBranchStart = () => at(') : (\n            <>\n            {/* The last free chat of the window', quotaBranchStart());

    it('takes quotaLocked from the shared state function', () => {
        expect(src).toContain('const { quotaLocked, showStopWaiting, showStoppedNotice } = atlasComposerState({');
        expect(src).not.toContain('const quotaLocked = isPro === false');
    });

    it('builds the control once, before the conditional, and only while waiting / just stopped', () => {
        const controls = at('const stopWaitingControls = (');
        expect(controls).toBeLessThan(quotaBranchStart());
        const built = src.slice(controls, quotaBranchStart());
        expect(built).toMatch(/\{showStopWaiting && cancellableRequest && \(\s*<Pressable/);
        expect(built).toContain('{stoppedNotice}');
        expect(built).toContain('testID="atlas-stop-waiting"');
        // One definition of the button: it cannot be missing from a branch.
        expect(src.split('testID="atlas-stop-waiting"')).toHaveLength(2);
    });

    it('renders it in the upsell branch (last free chat) AND in the composer branch', () => {
        const quotaBranch = src.slice(quotaBranchStart(), composerBranchStart());
        expect(quotaBranch).toContain('{stopWaitingControls}');
        expect(quotaBranch).toContain('showStopWaiting || showStoppedNotice');
        const composerBranch = src.slice(composerBranchStart(), at('{/* Conversation Drawer */}'));
        // In the composer, stopping takes the send button's place: a row that came and
        // went above the field moved the whole thread on every send.
        expect(composerBranch).toContain('{stoppedNotice}');
        expect(composerBranch).toMatch(/showStopWaiting && cancellableRequest \? \(\s*<Pressable/);
        expect(composerBranch).toContain('testID="atlas-stop-waiting-send"');
        expect(composerBranch).toContain('onPress={() => cancellableRequest.abort()}');
    });

    it('leaves the upsell panel itself alone', () => {
        const quotaBranch = src.slice(quotaBranchStart(), composerBranchStart());
        expect(quotaBranch).toContain('testID="atlas-quota-panel"');
        expect(quotaBranch).toContain('testID="atlas-held-question"');
    });

    it('docks the control with the same 44pt outlined style in the upsell branch', () => {
        expect(src).toMatch(/stopWaitingDock: \{[^}]*paddingHorizontal: 16/);
        const style = src.slice(at('stopWaitingButton: {'), at('stopWaitingText:'));
        expect(style).toMatch(/minHeight: 44/);
        expect(style).toMatch(/borderWidth: 1/);
    });
});
