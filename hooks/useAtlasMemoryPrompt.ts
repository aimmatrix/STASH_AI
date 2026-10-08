/**
 * hooks/useAtlasMemoryPrompt.ts
 *
 * Drives the one-time "Want Atlas to remember?" popup on the Atlas chat screen.
 * The screen only passes in what it knows about itself; the rules live in
 * lib/atlasMemoryPrompt.ts.
 *
 *  - `eligible`  the private Atlas text chat, signed in, finished loading.
 *  - `blocked`   something else is on screen right now (drawer, paywall, a coach
 *                mark, a sheet). The popup waits and tries again when it clears.
 *  - `engaged`   the user is already doing something (sending a message, came in
 *                through a deep link, saw the first-visit intro). Latched: the
 *                popup skips this visit and asks on a calmer one. It must never
 *                land on top of an answer the user is reading.
 *
 * "Turn on memory" = atlas_memory_set_enabled(true). "Not now" = the same
 * dismissed-offer flag the in-chat card writes, so nobody is asked twice.
 * Neither needs an AI call or a chat quota.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { Analytics } from '../lib/analytics';
import { dismissMemoryOffer, fetchMemorySettings, setMemoryEnabled } from '../lib/atlasMemory';
import {
    MEMORY_PROMPT_DELAY_MS,
    markMemoryPromptHandledThisSession,
    shouldOfferMemoryPrompt,
    wasMemoryPromptHandledThisSession,
} from '../lib/atlasMemoryPrompt';

export type MemoryPromptStatus = 'idle' | 'working' | 'failed';

export function useAtlasMemoryPrompt({ userId, eligible, blocked, engaged }: {
    userId: string | undefined;
    eligible: boolean;
    blocked: boolean;
    engaged: boolean;
}) {
    const [visible, setVisible] = useState(false);
    const [status, setStatus] = useState<MemoryPromptStatus>('idle');
    // null = not read yet (or the read failed): never treated as "undecided".
    const [undecided, setUndecided] = useState<boolean | null>(null);
    // True from the moment the popup is shown until this screen unmounts, so the
    // coach marks do not queue up behind it.
    const [shownThisVisit, setShownThisVisit] = useState(false);

    const engagedRef = useRef(false);
    if (engaged) engagedRef.current = true;
    const readFor = useRef<string | null>(null);
    // Synchronous latch: two taps in one frame must not run the call twice.
    const inFlight = useRef(false);

    // One settings read per signed-in user per visit, and only when it could matter.
    useEffect(() => {
        if (!eligible || !userId || engagedRef.current) return;
        if (wasMemoryPromptHandledThisSession(userId) || readFor.current === userId) return;
        readFor.current = userId;
        let live = true;
        fetchMemorySettings()
            .then((settings) => {
                if (!live) return;
                const ask = shouldOfferMemoryPrompt(settings);
                // Already chose / dismissed: nothing to ask until the app restarts.
                if (!ask) markMemoryPromptHandledThisSession(userId);
                setUndecided(ask);
            })
            .catch(() => { if (live) setUndecided(false); });
        return () => { live = false; };
    }, [eligible, userId]);

    // Show once, after a calm pause. Any change in the screen restarts the pause.
    useEffect(() => {
        if (!eligible || !userId || !undecided || visible) return;
        if (blocked || engagedRef.current || wasMemoryPromptHandledThisSession(userId)) return;
        const timer = setTimeout(() => {
            markMemoryPromptHandledThisSession(userId);
            setStatus('idle');
            setVisible(true);
            setShownThisVisit(true);
            Analytics.atlasMemoryPromptShown();
        }, MEMORY_PROMPT_DELAY_MS);
        return () => clearTimeout(timer);
    }, [eligible, userId, undecided, blocked, engaged, visible]);

    // Something more important arrived after we showed (the first-visit intro, a
    // deep-link send): step aside. No answer is recorded, so a later visit asks again.
    useEffect(() => {
        if (engaged && visible && status !== 'working') setVisible(false);
    }, [engaged, visible, status]);

    const turnOn = useCallback(async () => {
        if (inFlight.current) return;
        inFlight.current = true;
        setStatus('working');
        try {
            const result = await setMemoryEnabled(true);
            if (!result.ok) { setStatus('failed'); return; }
            Analytics.atlasMemoryPromptAnswered('enabled');
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            setVisible(false);
        } catch {
            setStatus('failed');
        } finally {
            inFlight.current = false;
        }
    }, []);

    const notNow = useCallback(() => {
        if (inFlight.current) return;
        Analytics.atlasMemoryPromptAnswered('not_now');
        setVisible(false);
        void dismissMemoryOffer();
    }, []);

    return { visible, status, shownThisVisit, turnOn, notNow };
}
