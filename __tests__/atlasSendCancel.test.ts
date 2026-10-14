/**
 * Leaving the chat screen during the saves that precede an Atlas / Solon
 * request must never let that request run. ("Stop waiting" is not offered during
 * those saves: it appears only once the AI request starts, see the wiring
 * guards below.)
 *
 * executeSend used to create its AbortController only AFTER awaiting the
 * conversation create and the user-message save, so the unmount cleanup aborted
 * a null ref and, once the save resolved, a fresh un-aborted controller started
 * the AI request: quota spent, the free Nearby try consumed, a reply persisted
 * for a user who had gone. sendMessage's entitlement preflight had the same
 * hole.
 *
 * What is proven here, and how:
 *  - the pre-request steps are lib/atlasSendFlow.ts prepareAtlasSend (pure, the
 *    three writes injected). These tests drive it with deferred promises and
 *    abort mid-await: a cancelled outcome never reaches 'ready', and no write
 *    that had not started ever starts. The screen only starts the request on
 *    'ready'.
 *  - app/assistant/[id].tsx is too heavy to render in jest, so its wiring is
 *    pinned as source guards (controller registered first, one try/finally, the
 *    request reachable only after 'ready', mounted checks around the preflight).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { prepareAtlasSend, type AtlasSendPrep } from '../lib/atlasSendFlow';

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((res) => { resolve = res; });
    return { promise, resolve };
}
const flush = () => new Promise<void>((r) => setImmediate(r));

type Row = { id: string };

function harness(over: { conversationId?: string | null; titleExistingThread?: boolean } = {}) {
    const controller = new AbortController();
    const create = deferred<{ id: string } | null>();
    const title = deferred<void>();
    const save = deferred<Row | null>();
    const createConversation = jest.fn(() => create.promise);
    const titleConversation = jest.fn(() => title.promise);
    const saveUserMessage = jest.fn((_convId: string) => save.promise);
    const run = () => prepareAtlasSend<Row>({
        signal: controller.signal,
        conversationId: over.conversationId === undefined ? null : over.conversationId,
        titleExistingThread: over.titleExistingThread ?? false,
        createConversation, titleConversation, saveUserMessage,
    });
    return { controller, create, title, save, createConversation, titleConversation, saveUserMessage, run };
}

describe('prepareAtlasSend - the request only runs on "ready"', () => {
    it('happy path: new chat creates, saves, and is ready', async () => {
        const h = harness();
        const outcome = h.run();
        h.create.resolve({ id: 'c-new' });
        await flush();
        h.save.resolve({ id: 'm1' });
        await expect(outcome).resolves.toEqual({
            status: 'ready', convId: 'c-new', newlyCreatedConvId: 'c-new', savedUserMsg: { id: 'm1' },
        });
        expect(h.saveUserMessage).toHaveBeenCalledWith('c-new');
    });

    it('existing thread: no conversation is created, the message saves to that thread', async () => {
        const h = harness({ conversationId: 'c-old' });
        const outcome = h.run();
        h.save.resolve({ id: 'm1' });
        await expect(outcome).resolves.toMatchObject({ status: 'ready', convId: 'c-old', newlyCreatedConvId: null });
        expect(h.createConversation).not.toHaveBeenCalled();
        expect(h.titleConversation).not.toHaveBeenCalled();
    });

    it('UNMOUNT while the conversation is being created: cancelled, the message is never saved', async () => {
        const h = harness();
        const outcome = h.run();
        await flush();
        expect(h.createConversation).toHaveBeenCalledTimes(1);
        h.controller.abort(); // the unmount cleanup aborts the registered controller
        h.create.resolve({ id: 'c-new' });
        const result = await outcome;
        expect(result).toEqual({ status: 'cancelled', convId: 'c-new', newlyCreatedConvId: 'c-new', savedUserMsg: null });
        expect(h.saveUserMessage).not.toHaveBeenCalled();
    });

    it('UNMOUNT while the user message is being saved: cancelled (the saved row is handed back), not ready', async () => {
        const h = harness({ conversationId: 'c-old' });
        const outcome = h.run();
        await flush();
        expect(h.saveUserMessage).toHaveBeenCalledTimes(1);
        h.controller.abort();
        h.save.resolve({ id: 'm1' });
        const result: AtlasSendPrep<Row> = await outcome;
        expect(result).toEqual({ status: 'cancelled', convId: 'c-old', newlyCreatedConvId: null, savedUserMsg: { id: 'm1' } });
    });

    it('ABORT during the save (whatever aborts it): cancelled with the saved message, so the screen shows the notice and clears sending', async () => {
        const h = harness();
        const outcome = h.run();
        h.create.resolve({ id: 'c-new' });
        await flush();
        expect(h.saveUserMessage).toHaveBeenCalledTimes(1);
        h.controller.abort();
        h.save.resolve({ id: 'm1' });
        const result = await outcome;
        expect(result.status).toBe('cancelled');
        if (result.status === 'cancelled') {
            expect(result.savedUserMsg).toEqual({ id: 'm1' });
            expect(result.newlyCreatedConvId).toBe('c-new');
        }
    });

    it('UNMOUNT while an existing empty thread is being titled: cancelled, nothing else starts', async () => {
        const h = harness({ conversationId: 'c-old', titleExistingThread: true });
        const outcome = h.run();
        await flush();
        expect(h.titleConversation).toHaveBeenCalledWith('c-old');
        h.controller.abort();
        h.title.resolve();
        await expect(outcome).resolves.toEqual({ status: 'cancelled', convId: 'c-old', newlyCreatedConvId: null, savedUserMsg: null });
        expect(h.saveUserMessage).not.toHaveBeenCalled();
    });

    it('already cancelled on entry: no write is even started', async () => {
        const h = harness();
        h.controller.abort();
        await expect(h.run()).resolves.toMatchObject({ status: 'cancelled', savedUserMsg: null });
        expect(h.createConversation).not.toHaveBeenCalled();
        expect(h.saveUserMessage).not.toHaveBeenCalled();
    });

    it('a failed conversation create is a failure, not a cancel or a throw', async () => {
        const h = harness();
        const outcome = h.run();
        h.create.resolve(null);
        await expect(outcome).resolves.toEqual({ status: 'conversation_failed' });
        expect(h.saveUserMessage).not.toHaveBeenCalled();
    });

    it('a failed save is reported as save_failed (the screen restores the draft and clears the stop control)', async () => {
        const h = harness({ conversationId: 'c-old' });
        const outcome = h.run();
        h.save.resolve(null);
        await expect(outcome).resolves.toEqual({ status: 'save_failed', convId: 'c-old', newlyCreatedConvId: null });
    });

    it('a save that THROWS is the same save_failed, never an unhandled rejection that strands `sending`', async () => {
        const controller = new AbortController();
        const outcome = await prepareAtlasSend<Row>({
            signal: controller.signal,
            conversationId: 'c-old',
            titleExistingThread: false,
            createConversation: async () => ({ id: 'x' }),
            titleConversation: async () => undefined,
            saveUserMessage: async () => { throw new Error('offline'); },
        });
        expect(outcome).toEqual({ status: 'save_failed', convId: 'c-old', newlyCreatedConvId: null });
    });

    it('a failed create while cancelled is still the failure (the draft comes back either way)', async () => {
        const h = harness();
        const outcome = h.run();
        await flush();
        h.controller.abort();
        h.create.resolve(null);
        await expect(outcome).resolves.toEqual({ status: 'conversation_failed' });
    });

    it('a cosmetic title failure never blocks the send', async () => {
        const controller = new AbortController();
        const outcome = await prepareAtlasSend<Row>({
            signal: controller.signal,
            conversationId: 'c-old',
            titleExistingThread: true,
            createConversation: async () => ({ id: 'x' }),
            titleConversation: async () => { throw new Error('rename failed'); },
            saveUserMessage: async () => ({ id: 'm1' }),
        });
        expect(outcome.status).toBe('ready');
    });
});

describe('app/assistant/[id].tsx wiring (source guards: the screen cannot be rendered here)', () => {
    const src = readFileSync(join(__dirname, '../app/assistant/[id].tsx'), 'utf8');
    const at = (needle: string, from = 0) => {
        const index = src.indexOf(needle, from);
        expect(index).toBeGreaterThan(-1);
        return index;
    };
    const executeSendStart = () => at('const executeSend = async (userMessage: string, onAccepted?: () => void) => {');
    const finallyIndex = () => at('} finally {\n            if (activeRequestRef.current === requestController)', executeSendStart());

    it('refuses to start when the screen already unmounted, before any write', () => {
        const start = executeSendStart();
        const guard = at('if (!isMountedRef.current) { isSendingRef.current = false; bumpIdle(); return; }', start);
        expect(guard).toBeGreaterThan(at('const requestVersion = ++requestVersionRef.current;', start));
        expect(guard).toBeLessThan(at('setSending(true);', start));
        expect(guard).toBeLessThan(at('await prepareAtlasSend', start));
    });

    it('registers the controller FIRST (for the unmount abort): before sending flips, and before any conversation / message await', () => {
        const start = executeSendStart();
        const created = at('const requestController = new AbortController();', start);
        const registered = at('activeRequestRef.current = requestController;', start);
        expect(created).toBeLessThan(registered);
        expect(registered).toBeLessThan(at('setSending(true);', start));
        expect(registered).toBeLessThan(at('await prepareAtlasSend', start));
        // ...and it is not created a second time after the saves, as it used to be.
        expect(src.slice(start, at('// ── Atlas Check-ins', start)).split('new AbortController()')).toHaveLength(2);
    });

    it('does NOT offer "Stop waiting" until the AI request starts: setCancellableRequest(controller) comes after the ready check, not before prepareAtlasSend', () => {
        const start = executeSendStart();
        const body = src.slice(start, at('// ── Atlas Check-ins', start));
        // One place exposes the controller to the button.
        expect(body.split('setCancellableRequest(requestController);')).toHaveLength(2);
        const exposed = at('setCancellableRequest(requestController);', start);
        // Not during the saves...
        expect(exposed).toBeGreaterThan(at('await prepareAtlasSend', start));
        // ...only after every non-ready outcome has returned...
        for (const status of ['conversation_failed', 'save_failed', 'cancelled']) {
            expect(exposed).toBeGreaterThan(at(`prep.status === '${status}'`, start));
        }
        expect(exposed).toBeGreaterThan(at('const savedUserMsg = prep.savedUserMsg;', start));
        // ...and immediately before the cancellable request begins.
        const request = at('await runCancellableRequest(async (signal) =>', start);
        expect(exposed).toBeLessThan(request);
        expect(src.slice(exposed, request)).not.toContain('await ');
    });

    it('does the conversation create, the title write and the message save only through prepareAtlasSend', () => {
        const start = executeSendStart();
        const body = src.slice(start, finallyIndex());
        expect(body.split('createNewConversation(userMessage)')).toHaveLength(2);
        expect(body).toContain("saveMessage('user', userMessage, savedConvId)");
        // No bare pre-request awaits left outside the helper.
        expect(body).not.toMatch(/await createNewConversation\(/);
        expect(body).not.toMatch(/=\s*await saveMessage\('user'/);
    });

    it('starts the AI request only after the "ready" outcome (every other outcome returns first)', () => {
        const start = executeSendStart();
        const prepIndex = at('await prepareAtlasSend', start);
        const request = at('await runCancellableRequest(async (signal) =>', start);
        const conversationFailed = at("prep.status === 'conversation_failed'", start);
        const saveFailed = at("prep.status === 'save_failed'", start);
        const cancelled = at("prep.status === 'cancelled'", start);
        expect(prepIndex).toBeLessThan(conversationFailed);
        for (const branch of [conversationFailed, saveFailed, cancelled]) {
            expect(branch).toBeLessThan(request);
            // each of those branches ends in a bare return before the next one begins
            const rest = src.slice(branch, request);
            expect(rest).toMatch(/return;\s*\}/);
        }
        expect(src.slice(cancelled, request)).toContain('handleStoppedWait();');
    });

    it('holds everything under ONE try/finally, so no early return can leave the stop control or `sending` stuck', () => {
        const start = executeSendStart();
        const tryIndex = at('try {\n            assertLanguageRequestCurrent(contextRequest);\n            const prep = await prepareAtlasSend', start);
        expect(tryIndex).toBeGreaterThan(at('activeRequestRef.current = requestController;', start));
        // Nothing between the try and the `finally` resets sending by hand any more.
        const inTry = src.slice(tryIndex, finallyIndex());
        expect(inTry).not.toContain('isSendingRef.current = false;');
        expect(inTry.match(/setSending\(false\)/g)?.length ?? 0).toBeLessThanOrEqual(1); // the error-reply branch only
        const fin = src.slice(finallyIndex(), at('// ── Atlas Check-ins', start));
        expect(fin).toContain('if (activeRequestRef.current === requestController) activeRequestRef.current = null;');
        expect(fin).toContain('setCancellableRequest(current => (current === requestController ? null : current));');
        expect(fin).toContain('setSending(false);');
        expect(fin).toContain('isSendingRef.current = false;');
    });

    it('marks the request as started only where it can reach the server, and gates the free-try refresh on it', () => {
        expect(src).toMatch(/requestStarted = true;\s*return getAtlasResponse\(/);
        const handler = src.slice(at('const handleStoppedWait = () => {'), at('try {\n            assertLanguageRequestCurrent(contextRequest);\n            const prep = await prepareAtlasSend'));
        expect(handler).toContain('void reconcileAtlasCounter();');
        expect(handler).toContain('if (requestStarted) void refreshFreeTries();');
        expect(handler).not.toMatch(/(^|\n)\s*void refreshFreeTries\(\);/);
    });

    it('keeps the mounted ref true in the effect body and false (with the abort) in the cleanup', () => {
        expect(src).toMatch(/useEffect\(\(\) => \{\s*isMountedRef\.current = true;\s*return \(\) => \{\s*isMountedRef\.current = false;\s*activeRequestRef\.current\?\.abort\(\);/);
    });

    it('re-checks the mounted ref after each preflight await in sendMessage', () => {
        const status = at('const { isPro: liveIsPro } = await getSubscriptionStatus({ forceSync: true });\n        // Left the screen during the preflight');
        const afterStatus = src.slice(status, at('setIsPro(liveIsPro);', status));
        expect(afterStatus).toContain("if (!isMountedRef.current) return done('failed');");
        const quota = at('const atlasCheck = await canUseAtlas();\n        if (!isMountedRef.current) return done(\'failed\');', status);
        expect(quota).toBeGreaterThan(status);
    });

    it('lets a stopped-before-saved message go back into the composer instead of limbo', () => {
        const start = executeSendStart();
        const cancelled = src.slice(at("prep.status === 'cancelled'", start), at('const savedUserMsg = prep.savedUserMsg;', start));
        expect(cancelled).toContain('setMessages(prev => prev.filter(m => m.id !== optimisticId));');
        expect(cancelled).toContain('setInputText(userMessage);');
    });

    it('does not break the arrived-reply rule: the stop control clears before the reply is committed', () => {
        const start = executeSendStart();
        const arrived = at('throwIfRequestCancelled(requestController.signal);\n            setCancellableRequest(current => (current === requestController ? null : current));', start);
        expect(arrived).toBeGreaterThan(at('await runCancellableRequest(async (signal) =>', start));
        expect(arrived).toBeLessThan(at('if (isAtlasErrorReply(atlasResponse))', start));
    });

    it('every exit path clears the stop control only if it is still THIS controller (no bare setCancellableRequest(null))', () => {
        const start = executeSendStart();
        const body = src.slice(start, at('// ── Atlas Check-ins', start));
        expect(body).not.toContain('setCancellableRequest(null)');
        // The reply-arrived clear and the finally: both compare against this send's controller.
        expect(body.split('setCancellableRequest(current => (current === requestController ? null : current));')).toHaveLength(3);
        expect(body.split('if (activeRequestRef.current === requestController) activeRequestRef.current = null;')).toHaveLength(3);
    });
});
