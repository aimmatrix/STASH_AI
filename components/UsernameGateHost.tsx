// components/UsernameGateHost.tsx
//
// Root-mounted launch takeovers: the legacy username gate (D17) and the Pro
// welcome celebration, sequenced so they can never be presented together.
//
// Why this file exists (2026-09-30): the gate used to be a native modal window
// mounted at the root, and the Pro welcome is a native modal window too. Both
// were presented within about a second of each other at launch. iOS presents
// one native modal at a time, so the gate's window ended up on screen with no
// content, invisible, and swallowing every tap. Users saw the Home screen (with
// the notification pre-prompt on it) and nothing responded: 6 users since
// 16 Sep, 24-62 dead taps each, every dead tap owned by
// `Modal;Modal;UsernameGateMount`. A later cold start presented the gate alone
// and it worked.
//
// Two rules keep that from coming back:
//   - The gate renders IN-TREE through ScreenOverlay, so there is no native
//     window to orphan. Mounted at the root, the overlay box is the whole
//     window, so UsernameForm's safe-area insets and plain KeyboardAvoidingView
//     stay correct.
//   - The Pro welcome stays a native modal window (it must), so it now waits
//     until the gate has been answered and is gone. While the server read is
//     pending it holds too.
//
// Both wait on `splashDone`: ScreenOverlay is zIndex 10000 and would otherwise
// paint over the animated splash (zIndex 999).

import React, { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '../context/AuthContext';
import { shouldShowUsernameGate, usernameGatePhase, type UsernameGatePhase } from '../lib/usernameGate';
import { supabase } from '../lib/supabase';
import { setLaunchTakeoverUp } from '../lib/access/launchTakeoverHold';
import { ProWelcomeHost } from './pro/ProWelcomeHost';
import { ScreenOverlay } from './ScreenOverlay';
import { UsernameForm } from './UsernameGate';

/**
 * The account's username as the server has it, read once for a user the
 * username gate would show for (a handful of legacy accounts).
 * null until a read succeeds; a failed or offline read never answers, so the
 * gate stays down.
 */
function useServerUsername(userId: string | null): { userId: string; username: string | null } | null {
    const [answer, setAnswer] = useState<{ userId: string; username: string | null } | null>(null);
    useEffect(() => {
        if (!userId) return;
        let alive = true;
        (async () => {
            try {
                const { data, error } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();
                if (!alive || error) return;
                const row = data as { username?: string | null } | null;
                setAnswer({ userId, username: row?.username ?? null });
            } catch {
                // Offline or timed out: no answer, no gate.
            }
        })();
        return () => { alive = false; };
    }, [userId]);
    return answer && answer.userId === userId ? answer : null;
}

/** 'off' = no gate for this account, 'pending' = waiting on the server, 'show' = gate up. */
export function useUsernameGatePhase(): UsernameGatePhase {
    const { user, isLoading, username, hasCompletedOnboarding } = useAuth();
    const userId = user?.id ?? null;
    // Only the LEGACY cohort is gated: accounts created before the username step
    // existed (2026-05-18). The plan flow never asks for a username, so new
    // sign-ups must never see this form (D17).
    const gated = !isLoading && !!userId
        && shouldShowUsernameGate({ createdAt: user?.created_at, hasCompletedOnboarding, username });
    // A null `username` from AuthContext is not proof: a slow or offline launch
    // answers onboarding from cache and never reads the profile fields (38
    // legacy accounts DO have a username). So the form waits for the server to
    // confirm there is none; offline, it stays down for that session.
    const server = useServerUsername(gated ? userId : null);
    return usernameGatePhase({ gated, server });
}

export function LaunchTakeovers({ splashDone }: { splashDone: boolean }) {
    const { signOut } = useAuth();
    const phase = useUsernameGatePhase();
    // The 14-day start notice must not open (and start a clock) beneath this form.
    useEffect(() => {
        setLaunchTakeoverUp(phase !== 'off');
        return () => setLaunchTakeoverUp(false);
    }, [phase]);
    return (
        <>
            {/* Native modal window: only once the gate is answered and gone. */}
            <ProWelcomeHost enabled={splashDone && phase === 'off'} />
            <ScreenOverlay
                visible={splashDone && phase === 'show'}
                animationType="slide"
                onRequestClose={() => { /* non-dismissable */ }}
            >
                <View style={{ flex: 1, backgroundColor: '#0A0A0A' }}>
                    <UsernameForm mode="onboarding" onSignOut={signOut} />
                </View>
            </ScreenOverlay>
        </>
    );
}
