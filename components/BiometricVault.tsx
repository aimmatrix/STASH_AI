import * as LocalAuthentication from 'expo-local-authentication';
import { Fingerprint } from 'lucide-react-native';
import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { invokeAuthedFunction } from '../lib/functionAuth';
import { checkAndProcessPayday, PaydayResult, submitHourlyHours } from '../lib/paydayTrigger';
import { paydayCatchUpLine } from '../lib/paydayCatchUp';
import { PaydaySuccessModal } from './PaydaySuccessModal';
import { HourlyHoursModal } from './HourlyHoursModal';
import { getBiometricLockSetting, onBiometricLockChange, type BiometricLockSetting } from '../lib/biometricPrefs';
import { vaultLockApplies } from '../lib/vaultLockPolicy';
import { authenticateOwner } from '../lib/ownerAuthentication';
import { useIncomeMode } from '../hooks/useIncomeMode';
import { onHourlyHoursPrompt } from '../lib/hourlyPayPromptEvents';
import { PrivacyCover } from '../modules/privacy-cover';

const VaultAccessContext = createContext(false);
/** Financial voice actions must wait for this vault's current unlock state. */
export const useVaultUnlocked = () => useContext(VaultAccessContext);

interface BiometricVaultProps {
    children: React.ReactNode;
    splashFinished: boolean;
    /** Called once each time the vault transitions from locked → unlocked. */
    onUnlock?: () => void;
    /**
     * The account is still onboarding or in its first 72h
     * (lib/vaultLockPolicy.isVaultQuietStart). The default lock waits it out:
     * no Face ID prompt on the save or reminder step, or in front of a
     * first-week reminder tap. A lock chosen in Profile still applies.
     */
    quietStart?: boolean;
}

export function BiometricVault({ children, splashFinished, onUnlock, quietStart = false }: BiometricVaultProps) {
    // A quiet start mounts unlocked, so the lock card never flashes over the
    // onboarding save screen while the preference loads.
    const [isLocked, setIsLocked] = useState(() => !quietStart);
    // null until the hardware check has answered.
    const [hasBiometrics, setHasBiometrics] = useState<boolean | null>(null);
    const { hidePaydayFeatures, loading: incomeModeLoading } = useIncomeMode();
    // FIX (BUG-26-8): user preference for biometric lock. 'off' means the
    // vault never locks even if hardware + enrolment are available; null
    // while it loads.
    const [lockSetting, setLockSetting] = useState<BiometricLockSetting | null>(null);
    const lockPrefEnabled = vaultLockApplies(lockSetting, quietStart);
    // The launch check (prompt or unlock) runs once. A lock that starts to
    // apply later in the session (the quiet start ends) waits for the next
    // background → active instead of prompting mid-screen.
    const launchChecked = useRef(false);
    const appState = useRef(AppState.currentState);
    const wasBackgrounded = useRef(false);
    const paydayChecked = useRef(false);
    // FIX (push-notif-batch U1): guards against re-entrant native FaceID calls.
    // Without this, a hung `authenticateAsync` (backgrounded mid-prompt, double-
    // background) leaves the lock overlay's retry button re-entering the same
    // stuck call forever — the app looks frozen until force-close.
    const authInFlight = useRef(false);
    const [authPending, setAuthPending] = useState(false);
    // App-switcher cover for binaries without the native PrivacyCover module.
    // iOS snapshots the app when it resigns active, so this is best effort: a
    // React render can land after the snapshot, and it can't cover <Modal>s.
    const [jsCoverVisible, setJsCoverVisible] = useState(false);
    // Same condition as the lock itself: no cover while the lock does not
    // apply (turned off, no Face ID, or a quiet start), and none while the
    // hardware check (null) is still answering.
    const coverEnabled = hasBiometrics === true && lockPrefEnabled;

    // Payday modal state
    const [paydayModalVisible, setPaydayModalVisible] = useState(false);
    const [paydayAmount, setPaydayAmount] = useState(0);
    const [paydayCurrency, setPaydayCurrency] = useState('$');
    const [aiWhisperMessage, setAiWhisperMessage] = useState('');
    // Set only for a catch-up credit (pay from an earlier day): the modal then says
    // which pay was added instead of announcing it as landing today.
    const [paydayCatchUpText, setPaydayCatchUpText] = useState<string | null>(null);
    const [hoursPrompt, setHoursPrompt] = useState<Extract<PaydayResult, { status: 'hours_required' }> | null>(null);
    const [hoursSubmitting, setHoursSubmitting] = useState(false);
    const [hoursError, setHoursError] = useState('');

    // Generate a "Fresh Start" AI whisper message
    const generateFreshStartWhisper = useCallback(async (amount: number, currencySymbol: string) => {
        try {
            const userMessage = `The user just received their payday of ${currencySymbol}${amount.toLocaleString()}. Generate ONE short, motivating "Fresh Start" message (max 25 words). Be warm, encouraging, and specific to the amount. No emojis. Example: "New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready to work for you."`;
            const { data, error } = await invokeAuthedFunction('gemini-proxy', {
                body: { action: 'chat', payload: { history: [], userContext: '', userMessage } },
            });
            if (error) throw error;
            if (data?.error) throw new Error(data.error);
            return (data?.result ?? '').trim();
        } catch {
            if (__DEV__) console.log('[PaydayWhisper] AI generation failed, using fallback');
            return `New month, new goals. Your ${currencySymbol}${amount.toLocaleString()} is ready.`;
        }
    }, []);

    // The modal for a credit that just landed. Shared by the payday check and the
    // hourly-hours submit, which both end in a successful credit.
    const showPaydaySuccess = useCallback(async (result: Extract<PaydayResult, { status: 'success' }>) => {
        setPaydayAmount(result.amount);
        setPaydayCurrency(result.currencySymbol);

        // A catch-up (the app was closed on payday and opened later) is pay from an
        // earlier day: say which, and skip the "Fresh Start" whisper, whose prompt
        // tells the model the user just received their payday.
        const catchUpText = paydayCatchUpLine(result);
        setPaydayCatchUpText(catchUpText);
        if (catchUpText) {
            setAiWhisperMessage('');
        } else {
            // Generate AI whisper in parallel
            const whisper = await generateFreshStartWhisper(result.amount, result.currencySymbol);
            setAiWhisperMessage(whisper);
        }

        // Show the modal
        setPaydayModalVisible(true);
    }, [generateFreshStartWhisper]);

    // Run payday check after vault unlocks
    const runPaydayCheck = useCallback(async () => {
        if (paydayChecked.current) return;
        paydayChecked.current = true;

        try {
            if (__DEV__) console.log('[PaydayTrigger] Checking payday...');
            const result: PaydayResult = await checkAndProcessPayday();

            if (result.status === 'success') {
                if (__DEV__) console.log(`[PaydayTrigger] 🎉 Payday detected: ${result.currencySymbol}${result.amount}${result.catchUp ? ` (catch-up, paid ${result.paidOn})` : ''}`);
                await showPaydaySuccess(result);
            } else if (result.status === 'hours_required') {
                setHoursError('');
                setHoursPrompt(result);
            } else {
                if (__DEV__) console.log(`[PaydayTrigger] Status: ${result.status}`);
            }
        } catch (err) {
            console.error('[PaydayTrigger] Check failed:', err);
        }
    }, [showPaydaySuccess]);

    const handleHoursSubmit = useCallback(async (hours: number) => {
        setHoursSubmitting(true);
        setHoursError('');
        try {
            const result = await submitHourlyHours(hours);
            if (result.status === 'error') {
                setHoursError(result.message);
                return;
            }

            setHoursPrompt(null);
            if (result.status === 'hours_saved') {
                Alert.alert(
                    'Hours confirmed',
                    `${result.hours.toLocaleString()} hours saved. ${result.currencySymbol}${result.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })} will be added on payday.`,
                );
                return;
            }

            if (result.status === 'success') {
                await showPaydaySuccess(result);
            }
        } finally {
            setHoursSubmitting(false);
        }
    }, [showPaydaySuccess]);

    // Load the user's biometric-lock preference and subscribe to changes.
    // When the user toggles it off from Preferences, the vault unlocks
    // immediately so they don't have to quit/relaunch.
    useEffect(() => {
        getBiometricLockSetting().then(setLockSetting);
        const unsub = onBiometricLockChange((enabled) => {
            setLockSetting(enabled ? 'on' : 'off');
            if (!enabled) setIsLocked(false);
        });
        return unsub;
    }, []);

    // FIX (BUG-26-1 / -3b): run hardware detection as soon as we mount —
    // do NOT gate on `splashFinished`. Detection is cheap and parallelising
    // it with the splash animation cuts perceived cold-start time by ~400ms.
    // The FaceID prompt itself still waits for splashFinished so the OS
    // modal doesn't collide with our animated splash.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            if (cancelled) return;
            if (hasHardware && isEnrolled) {
                setHasBiometrics(true);
            } else {
                setHasBiometrics(false);
                setIsLocked(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    // Trigger the FaceID prompt once the splash has finished AND biometric
    // hardware is available AND the lock applies. Waits for the preference to
    // load, so a user who turned the lock off is never prompted at launch.
    useEffect(() => {
        if (launchChecked.current) return;
        if (!splashFinished || hasBiometrics === null || lockSetting === null) return;
        launchChecked.current = true;
        if (!hasBiometrics || !lockPrefEnabled) {
            setIsLocked(false);
            return;
        }
        setIsLocked(true);
        authenticate();
    // The ref makes this run once, however often the deps change.
    }, [splashFinished, hasBiometrics, lockSetting, lockPrefEnabled]);

    // The lock stopped applying (turned off in Profile, or the profile load
    // showed an account that has not finished onboarding): lift it.
    useEffect(() => {
        if (lockSetting !== null && !lockPrefEnabled) setIsLocked(false);
    }, [lockSetting, lockPrefEnabled]);

    // Trigger payday check + onUnlock callback when vault unlocks.
    // The payday credit + reveal only make sense for users whose money arrives on a
    // schedule — wait for the income mode to resolve so a no-paycheck user never
    // sees the reveal flash before we know their mode. `onUnlock` is unaffected.
    useEffect(() => {
        if (!isLocked) {
            if (!incomeModeLoading && !hidePaydayFeatures) runPaydayCheck();
            onUnlock?.();
        }
    }, [isLocked, runPaydayCheck, onUnlock, incomeModeLoading, hidePaydayFeatures]);

    // A reminder can be tapped while the app is already active, in which case
    // AppState does not change. Re-run the guard explicitly so the hours modal
    // still opens instead of the tap appearing to do nothing.
    useEffect(() => onHourlyHoursPrompt(() => {
        paydayChecked.current = false;
        if (!isLocked && !incomeModeLoading && !hidePaydayFeatures) runPaydayCheck();
    }), [isLocked, incomeModeLoading, hidePaydayFeatures, runPaydayCheck]);

    // The native cover shows itself when the app resigns active, so it is in
    // the app-switcher snapshot and above every modal. Off when signed out
    // (this component unmounts) or when the Face ID lock is off.
    useEffect(() => {
        PrivacyCover?.setEnabled(coverEnabled);
        return () => PrivacyCover?.setEnabled(false);
    }, [coverEnabled]);

    // While locked the native cover stays up on return and carries its own
    // unlock button, so an open <Modal> can't show through the lock screen.
    useEffect(() => {
        PrivacyCover?.setLocked(isLocked);
    }, [isLocked]);
    const authenticateRef = useRef<() => void>(() => {});
    useEffect(() => {
        const sub = PrivacyCover?.addListener('onUnlockPress', () => authenticateRef.current());
        return () => sub?.remove();
    }, []);

    // AppState listener for background/foreground
    useEffect(() => {
        const subscription = AppState.addEventListener('change', nextAppState => {
            // Swipe up and hold stops at 'inactive': the vault never locks, so
            // without a cover the app-switcher card shows everything.
            if (!PrivacyCover) setJsCoverVisible(coverEnabled && nextAppState !== 'active');

            if (nextAppState === 'background') {
                wasBackgrounded.current = true;
                // Revoke financial-action access as soon as the app leaves the
                // foreground, rather than leaving an unlocked context until resume.
                if (hasBiometrics && lockPrefEnabled) {
                    setIsLocked(true);
                    // Directly, not via the effect: a quick return can beat
                    // the re-render, and native drops the cover on becoming
                    // active unless it knows the vault is locked.
                    PrivacyCover?.setLocked(true);
                }
            }

            if (nextAppState === 'active') {
                if (wasBackgrounded.current) {
                    paydayChecked.current = false;
                    // FIX (BUG-26-8): respect the user's biometric preference on
                    // resume. Without this the vault re-locks even if the user
                    // turned the pref off during the previous session.
                    if (hasBiometrics && lockPrefEnabled) {
                        setIsLocked(true);
                        authenticate();
                    } else if (!incomeModeLoading && !hidePaydayFeatures) {
                        runPaydayCheck();
                    }
                    wasBackgrounded.current = false;
                }
            }

            appState.current = nextAppState;
        });

        return () => {
            subscription.remove();
        };
    }, [coverEnabled, hasBiometrics, lockPrefEnabled, hidePaydayFeatures, incomeModeLoading, runPaydayCheck]);

    // FIX (push-notif-batch U1): re-entrancy guard + 30s timeout race.
    //
    // Without a guard, every background→active transition (and every retry tap)
    // called `authenticateAsync()` again with no way to tell a call was already
    // in flight. If the native promise never settles (backgrounded mid-prompt,
    // double-background), the overlay stayed up forever and the "Tap to Unlock"
    // button just re-entered the same stuck call.
    //
    // authInFlight makes concurrent calls a no-op. The 30s race means a hung
    // native call can no longer permanently brick the overlay: on timeout we
    // reset the guard (so a fresh tap issues a NEW native call) but leave
    // isLocked true. The original promise is NOT cancelled — if it later
    // resolves successfully we still unlock (spec: don't discard a late
    // success). A late FAILURE/error is only applied if we didn't already time
    // out, so it can't re-lock the vault after a subsequent fresh attempt has
    // already succeeded.
    const AUTH_TIMEOUT_MS = 30000;

    const authenticate = async () => {
        if (authInFlight.current) return;
        authInFlight.current = true;
        // Surfaced on the overlay button ("Unlocking…") so the guard's no-op
        // window doesn't read as a dead button while a native call is pending.
        setAuthPending(true);
        try {
            let timedOut = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const timeoutPromise = new Promise<'timeout'>((resolve) => {
                timer = setTimeout(() => {
                    timedOut = true;
                    resolve('timeout');
                }, AUTH_TIMEOUT_MS);
            });

            const authPromise = authenticateOwner(() => LocalAuthentication.authenticateAsync({
                promptMessage: 'Unlock Stash AI',
                disableDeviceFallback: false,
                cancelLabel: 'Cancel',
            }))
                .then((result) => {
                    if (result.success) {
                        // A success always wins, even late — don't discard it.
                        setIsLocked(false);
                    } else if (!timedOut) {
                        setIsLocked(true);
                    }
                })
                .catch((error) => {
                    console.error('Authentication Error:', error);
                    if (!timedOut) setIsLocked(true);
                })
                .finally(() => {
                    if (timer) clearTimeout(timer);
                });

            await Promise.race([authPromise, timeoutPromise]);
            // If the timeout won the race, `authPromise` is still running in the
            // background and will apply its own result via the handlers above
            // whenever it eventually settles — we just don't block on it here.
        } finally {
            authInFlight.current = false;
            setAuthPending(false);
        }
    };

    authenticateRef.current = authenticate;

    // FIX (BUG-26-3b): render children UNCONDITIONALLY. When the vault is
    // locked we draw the lock UI as an overlay on top, instead of swapping
    // out the entire tree. This preserves expo-router's navigation state
    // through lock/unlock cycles — critically, it means a cold-start deep
    // link to /join-goal/XXX survives FaceID and lands the user on the
    // right screen, not back on the dashboard.
    return (
        <View style={{ flex: 1 }}>
            <VaultAccessContext.Provider value={!isLocked}>
                {children}
            </VaultAccessContext.Provider>
            <PaydaySuccessModal
                visible={paydayModalVisible}
                amount={paydayAmount}
                currencySymbol={paydayCurrency}
                aiMessage={aiWhisperMessage}
                catchUpLine={paydayCatchUpText}
                onDismiss={() => setPaydayModalVisible(false)}
            />
            <HourlyHoursModal
                visible={!!hoursPrompt}
                paydayDate={hoursPrompt?.paydayDate ?? ''}
                hourlyRate={hoursPrompt?.hourlyRate ?? 0}
                suggestedHours={hoursPrompt?.suggestedHours ?? 0}
                currencySymbol={hoursPrompt?.currencySymbol ?? '$'}
                submitting={hoursSubmitting}
                errorMessage={hoursError}
                onSubmit={handleHoursSubmit}
                onDismiss={() => setHoursPrompt(null)}
            />
            {jsCoverVisible && !isLocked && (
                <View testID="privacy-cover" style={[styles.container, StyleSheet.absoluteFill]}>
                    <View style={styles.header}>
                        <Text style={styles.headerTitle}>STASH AI</Text>
                    </View>
                </View>
            )}
            {isLocked && (
                <View style={[styles.container, StyleSheet.absoluteFill]}>
                    <View style={styles.header}>
                        <Text style={styles.headerTitle}>STASH AI</Text>
                    </View>
                    <View style={styles.content}>
                        <Pressable onPress={authenticate} style={styles.iconContainer} accessibilityRole="button" accessibilityLabel="Unlock with biometrics">
                            <Fingerprint size={120} color="#10B981" strokeWidth={1} />
                        </Pressable>
                        <Text style={styles.lockedText}>Vault Locked</Text>
                        <Pressable onPress={authenticate} style={[styles.unlockButton, authPending && styles.unlockButtonPending]}>
                            <Text style={styles.unlockButtonText}>{authPending ? 'Unlocking…' : 'Tap to Unlock'}</Text>
                        </Pressable>
                    </View>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    header: {
        paddingTop: 60,
        paddingHorizontal: 24,
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        letterSpacing: 2,
        fontFamily: 'Inter_700Bold', // Assuming font is available globally
    },
    content: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 32,
    },
    iconContainer: {
        // Pulse effect or interaction could go here
    },
    lockedText: {
        fontSize: 24,
        fontWeight: '600',
        color: '#FFFFFF',
        marginTop: 16,
        fontFamily: 'Inter_600SemiBold',
    },
    unlockButton: {
        paddingVertical: 12,
        paddingHorizontal: 32,
        borderRadius: 24,
        backgroundColor: 'rgba(16, 185, 129, 0.1)', // Subtle tint
        borderWidth: 1,
        borderColor: '#10B981',
    },
    unlockButtonPending: {
        opacity: 0.6,
    },
    unlockButtonText: {
        color: '#10B981',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    }
});
