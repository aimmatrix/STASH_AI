// app/web-audit/[code].tsx
//
// Landing route for the website money check (docs/web-audit/SPEC.md). Two link
// shapes arrive here:
//
//   stashai://web-audit/<CODE>            the button on stashai.co.uk
//   https://stashai.co.uk/audit/<CODE>    the QR / emailed link; app/+native-intent.ts
//                                         rewrites /audit/<CODE> to this route,
//                                         because the Audit tab already owns /audit
//
// What happens depends on who is holding the phone:
//
//   signed in and onboarded  claim the audit for their account and open Money
//                            Scan with it loaded (no upload, no scan used).
//                            This route never clears the pending code: Money
//                            Scan does, once it has loaded the audit
//                            (lib/webAudit.acknowledgeWebAuditLoaded), so a
//                            load that fails is retried on the next launch.
//   anyone else              the code is stored as pending and routing carries
//                            on: a stranger goes to onboarding (which pre-fills
//                            from it), a known device to login. After sign-in
//                            the dashboard claims it (app/(tabs)/index.tsx).
//
// The root deep-link handler has already stored the code (app/_layout.tsx);
// storing it again here is harmless and covers a route opened some other way.
// This screen is a landing pad, so a dead end says what to do next.

import { Stack, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useAuth } from '../../context/AuthContext';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import {
    consumePendingWebAudit,
    isWebAuditCode,
    normalizeWebAuditCode,
    setPendingWebAuditCode,
} from '../../lib/webAudit';
import { openWebAuditInMoneyScan } from '../../lib/webAuditNavigation';

const C = {
    bg: '#111827', text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981',
};

type Problem = 'not_found' | 'retry' | null;

/** How long to wait for another claimer that owns the navigation before going home. */
const HANDOFF_SETTLE_MS = 1500;

/**
 * How long a link opened by a real account may wait for the account to be
 * ready (auth loaded and onboarding known) before this screen stops spinning.
 * If the profile lookup times out on a device with no cached onboarding status,
 * hasCompletedOnboarding stays null and the auth guard deliberately does not
 * redirect, so without this bound the screen would have no exit.
 */
const NOT_READY_TIMEOUT_MS = 10_000;

/**
 * How long a ready account may wait for the whole claim (storing the code, the
 * session reads, the claim call and the handoff to Money Scan) before this
 * screen stops spinning. None of those awaits has a deadline of its own, so a
 * stalled request would otherwise leave "Opening your money check..." with no
 * way out. Only the screen gives up: the pending code is kept for the dashboard
 * or the next launch, and an answer that still arrives later is handled in the
 * claim effect below.
 */
const CLAIM_TIMEOUT_MS = 15_000;

export default function WebAuditScreen() {
    const router = useRouter();
    const navigation = useNavigation();
    // Read through refs so the claim effect below runs only when the account or
    // the code changes, whatever the navigation objects' identity does.
    const routerRef = useRef(router);
    routerRef.current = router;
    const navigationRef = useRef(navigation);
    navigationRef.current = navigation;
    const params = useLocalSearchParams<{ code?: string | string[] }>();
    const rawCode = Array.isArray(params.code) ? params.code[0] : params.code;
    const code = normalizeWebAuditCode(rawCode);
    const valid = isWebAuditCode(code);

    const { user, isLoading, hasCompletedOnboarding } = useAuth();
    // Keyed on the id, never the user object: that is re-issued on every token refresh.
    const realUserId = user && user.is_anonymous !== true ? user.id : null;
    const ready = !isLoading && !!realUserId && hasCompletedOnboarding === true;

    const [problem, setProblem] = useState<Problem>(null);
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    // Keep the code wherever the user is headed (onboarding, login, dashboard).
    useEffect(() => {
        if (valid) void setPendingWebAuditCode(code);
    }, [valid, code]);

    // A link that has waited too long for the account to be ready gets the same
    // dead end as a failed claim, with its way back. The pending code is left
    // alone (it must survive for the dashboard or the next launch), and if the
    // account becomes ready later the claim effect below clears this and runs.
    useEffect(() => {
        if (!valid || ready) return;
        const timer = setTimeout(() => {
            if (mounted.current) setProblem((current) => current ?? 'retry');
        }, NOT_READY_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, [valid, ready]);

    useEffect(() => {
        if (!valid || !ready) return;
        // A late-arriving ready state must show the spinner again and be able to
        // open Money Scan, even if the not-ready timeout has already fired.
        setProblem(null);
        let settleTimer: ReturnType<typeof setTimeout> | null = null;
        // Bounds the whole claim and handoff once the account is ready. When it
        // fires the screen shows the retry dead end (never over a problem that
        // is already showing) and this run is marked as timed out, which only
        // changes what a late answer may do: see `open` below.
        let timedOut = false;
        const claimTimer = setTimeout(() => {
            timedOut = true;
            if (mounted.current) setProblem((current) => current ?? 'retry');
        }, CLAIM_TIMEOUT_MS);
        void (async () => {
            if (!(await setPendingWebAuditCode(code))) {
                clearTimeout(claimTimer);
                if (mounted.current) setProblem('retry');
                return;
            }
            const outcome = await consumePendingWebAudit({
                // replace: Back from Money Scan must not land on this spinner.
                open: (audit) => {
                    // The answer came after this screen gave up. Open Money Scan
                    // only if the person is still here waiting for it; if they
                    // have left (unmounted, or another screen has focus) it would
                    // replace whatever they are now looking at. Throwing, not
                    // returning: consumePendingWebAudit counts a returned `open`
                    // as handed over for the rest of the session (and would then
                    // answer already_opened to every retry), while a throw keeps
                    // the pending code and leaves it free to open again from the
                    // dashboard or the next launch.
                    if (timedOut && !(mounted.current && navigationRef.current.isFocused())) {
                        throw new Error('web audit screen is no longer waiting');
                    }
                    return openWebAuditInMoneyScan(audit, 'replace');
                },
            });
            clearTimeout(claimTimer);
            if (!mounted.current) return;
            switch (outcome.kind) {
                case 'opened':
                    return; // this route was replaced by Money Scan
                case 'account_changed':
                    // The account that asked is gone (signed out, or another one
                    // signed in) and its answer was dropped. If an account is
                    // signed in, this effect has already re-run for it (it is keyed
                    // on the id); if nobody is, the auth guard is redirecting.
                    // Either way this run has nothing to say.
                    return;
                case 'not_found':
                    setProblem('not_found');
                    return;
                case 'busy':
                case 'none':
                case 'already_opened':
                    // Another claimer owns the navigation (or already handed this
                    // code to Money Scan this session, still loading or failed:
                    // a failed load is retried on the next launch, not here). If
                    // Money Scan has not opened over this screen shortly, go home
                    // rather than spin.
                    settleTimer = setTimeout(() => {
                        if (mounted.current && navigationRef.current.isFocused()) routerRef.current.replace('/(tabs)');
                    }, HANDOFF_SETTLE_MS);
                    return;
                default:
                    setProblem('retry');
            }
        })();
        return () => {
            clearTimeout(claimTimer);
            if (settleTimer) clearTimeout(settleTimer);
        };
    }, [valid, ready, code, realUserId]);

    const dead = !valid || problem !== null;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.body}>
                {dead ? (
                    <>
                        <Text style={styles.title}>
                            {problem === 'retry' ? "We couldn't open it just now" : "We couldn't find that money check"}
                        </Text>
                        <Text style={styles.muted}>
                            {problem === 'retry'
                                ? 'Check your connection, then tap the link again.'
                                : 'It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.'}
                        </Text>
                        <Pressable
                            onPress={() => safeGoBack()}
                            style={styles.backBtn}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Go back')}
                        >
                            <ArrowLeft size={18} color={C.bg} />
                            <Text style={styles.backBtnText}>Go back</Text>
                        </Pressable>
                    </>
                ) : (
                    <>
                        <ActivityIndicator color={C.emerald} size="large" />
                        <Text style={styles.title}>Opening your money check…</Text>
                    </>
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 32 },
    title: { color: C.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
    muted: { color: C.muted, fontSize: 13, textAlign: 'center' },
    backBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: C.emerald,
        paddingHorizontal: 20,
        paddingVertical: 12,
        minHeight: 44,
        borderRadius: 12,
        marginTop: 8,
    },
    backBtnText: { color: C.bg, fontSize: 15, fontWeight: '700' },
});
