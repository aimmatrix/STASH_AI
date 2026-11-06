/**
 * app/assistant/[id].tsx lets people stop waiting for a slow Atlas / Solon
 * reply. The screen is too heavy to render here, so this pins the wiring that
 * matters as source guards: the old Promise.race timeout is gone, the abort
 * signal reaches getAtlasResponse, the button exists only while waiting and is
 * a 44pt outlined secondary action, appears only once the AI request starts
 * (not over the saves before it), and a reply that has arrived is committed
 * normally (never aborted halfway through saving).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
const at = (needle: string) => {
    const index = src.indexOf(needle);
    expect(index).toBeGreaterThan(-1);
    return index;
};

describe('assistant chat: thinking bubble', () => {
    it('clears a landed reply when the send ends, so other sends still show the bubble', () => {
        const end = src.lastIndexOf('setCancellableRequest(current => (current === requestController ? null : current));');
        expect(src.slice(end, end + 400)).toContain('setReplyLanded(false);');
        expect(src.match(/setReplyLanded\(false\)/g)).toHaveLength(1);
    });
});

describe('assistant chat: stop waiting', () => {
    it('replaces the Promise.race timeout with the cancellable request', () => {
        expect(src).not.toContain('atlasTimeoutPromise');
        expect(src).toContain('runCancellableRequest(async (signal) =>');
        expect(src).toContain('}, requestController);');
    });

    it('hands the abort signal to the Atlas request', () => {
        const call = src.slice(at('return getAtlasResponse('), at('}, requestController);'));
        expect(call).toMatch(/\{\s*signal,\s*shoppingListId:/);
    });

    it('commits an arrived reply normally: no abort window once it is back', () => {
        const arrived = at('throwIfRequestCancelled(requestController.signal);');
        const cleared = src.indexOf('activeRequestRef.current = null;', arrived);
        expect(cleared).toBeGreaterThan(arrived);
        expect(cleared).toBeLessThan(at('if (isAtlasErrorReply(atlasResponse))'));
        expect(src.slice(arrived, cleared)).toContain('setCancellableRequest(current => (current === requestController ? null : current))');
    });

    it('offers the button only once the AI request starts, not during the saves before it', () => {
        // The controller is registered early (unmount still aborts) but only handed
        // to the button right before the cancellable request, after the saves.
        const registered = at('activeRequestRef.current = requestController;');
        const prep = at('await prepareAtlasSend');
        const exposed = at('setCancellableRequest(requestController);');
        expect(registered).toBeLessThan(prep);
        expect(exposed).toBeGreaterThan(prep);
        expect(exposed).toBeLessThan(at('await runCancellableRequest(async (signal) =>'));
    });

    it('treats a stop as a notice, not an error bubble, and re-reads the real quota', () => {
        // The catch hands off to handleStoppedWait (shared with a stop during the
        // pre-request saves), which sets the notice and re-reads the quota.
        const branch = src.slice(at("error?.name === 'AbortError'"), at("error?.message === 'ATLAS_QUOTA'"));
        expect(branch).toContain('handleStoppedWait();');
        expect(branch).toMatch(/return;\s*\}/);
        expect(branch).not.toContain('localErrMsg');
        const handler = src.slice(at('const handleStoppedWait = () => {'), at('try {\n            assertLanguageRequestCurrent(contextRequest);\n            const prep = await prepareAtlasSend'));
        expect(handler).toContain('setCancelledRequestConversationId(convId)');
        expect(handler).toContain('void reconcileAtlasCounter()');
    });

    it('ignores a quota re-read that a newer send has overtaken', () => {
        expect(src).toContain('const requestVersion = ++requestVersionRef.current;');
        expect(src).toMatch(/await canUseAtlas\(\);\s*if \(requestVersionRef\.current !== requestVersion\) return;/);
    });

    it('aborts the request in flight when the screen unmounts', () => {
        expect(src).toMatch(/isMountedRef\.current = false;\s*activeRequestRef\.current\?\.abort\(\);/);
    });

    it('shows the button only while waiting, and the notice only when not', () => {
        // showStopWaiting = sending && a request in flight; showStoppedNotice =
        // !sending && this conversation was stopped (lib/atlasComposerState.ts).
        expect(src).toMatch(/\{showStopWaiting && cancellableRequest && \(\s*<Pressable/);
        expect(src).toMatch(/const stoppedNotice = showStoppedNotice \? \(\s*<Text/);
    });

    it('keeps the button a 44pt outlined secondary action', () => {
        const style = src.slice(at('stopWaitingButton: {'), at('stopWaitingText:'));
        expect(style).toMatch(/minHeight: 44/);
        expect(style).toMatch(/borderWidth: 1/);
        expect(style).not.toMatch(/backgroundColor/);
    });
});
