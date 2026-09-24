// components/UsernamePromptHost.tsx
//
// Shows the username form when an invite share finds no username
// (lib/usernamePrompt.ts). Mounted once by app/_layout.tsx for a real,
// signed-in account. The request resolves only after the sheet has gone
// (iOS onDismiss), so the share sheet that follows can present; a timer
// covers Android, which has no onDismiss, and a dismiss that never reports.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { registerUsernamePromptHost } from '../lib/usernamePrompt';
import { UsernameForm } from './UsernameGate';

type Outcome = 'saved' | 'cancelled' | 'unavailable';

/** Longest wait for iOS to report the sheet has gone before resolving anyway. */
const DISMISS_FALLBACK_MS = 800;
/**
 * Longest wait for the sheet to report it is on screen. iOS will not present
 * it while another modal is up (this host sits at the app root), and then
 * nothing would ever close it: the request resolves 'unavailable' instead, so
 * the share path shows its explanation rather than hanging.
 */
const SHOW_TIMEOUT_MS = 2000;

export function UsernamePromptHost() {
    const [visible, setVisible] = useState(false);
    const pending = useRef<{ promise: Promise<Outcome>; resolve: (o: Outcome) => void } | null>(null);
    const outcome = useRef<Outcome>('cancelled');
    const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearShowTimer = useCallback(() => {
        if (showTimer.current) {
            clearTimeout(showTimer.current);
            showTimer.current = null;
        }
    }, []);

    const settle = useCallback(() => {
        clearShowTimer();
        if (fallbackTimer.current) {
            clearTimeout(fallbackTimer.current);
            fallbackTimer.current = null;
        }
        const request = pending.current;
        pending.current = null;
        request?.resolve(outcome.current);
    }, [clearShowTimer]);

    useEffect(() => {
        const unregister = registerUsernamePromptHost(() => {
            if (pending.current) return pending.current.promise;
            let resolve: (o: Outcome) => void = () => {};
            const promise = new Promise<Outcome>((r) => { resolve = r; });
            pending.current = { promise, resolve };
            outcome.current = 'cancelled';
            setVisible(true);
            clearShowTimer();
            showTimer.current = setTimeout(() => {
                showTimer.current = null;
                // Never presented (another modal was up): give up cleanly.
                outcome.current = 'unavailable';
                setVisible(false);
                settle();
            }, SHOW_TIMEOUT_MS);
            return promise;
        });
        return () => {
            unregister();
            // Signed out (or remounted) with the form open: nothing was saved here.
            outcome.current = 'cancelled';
            settle();
        };
    }, [clearShowTimer, settle]);

    const close = useCallback((result: Outcome) => {
        clearShowTimer();
        outcome.current = result;
        setVisible(false);
        if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
        fallbackTimer.current = setTimeout(settle, Platform.OS === 'ios' ? DISMISS_FALLBACK_MS : 0);
    }, [clearShowTimer, settle]);

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => close('cancelled')}
            onShow={clearShowTimer}
            onDismiss={settle}
        >
            <View style={styles.container}>
                {/* Modal renders nothing once fully closed, so each open starts a fresh form. */}
                <UsernameForm
                    mode="change"
                    title="Pick a username"
                    onSuccess={() => close('saved')}
                    onCancel={() => close('cancelled')}
                />
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0A0A0A',
    },
});

export default UsernamePromptHost;
