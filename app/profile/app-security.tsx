// app/profile/app-security.tsx
//
// "App & security" — the App-settings accordion body lifted off the Profile
// screen onto its own pushed screen, plus the halal food filter that used to
// sit at the bottom of the Region card.
//
// Behaviour is carried over verbatim from app/(tabs)/profile.tsx: the same
// prefs helpers, the same optimistic-then-revert halal save, the same Solon
// method cycle, the same reset-tips storage keys. Only the presentation is
// new (ledger rows instead of toggle cards).
//
// The coaching-style row deliberately stays on the Profile index.
//
// Shell modeled on app/personal-details.tsx: own Stack.Screen with
// headerShown:false, SafeAreaView, own back button (every pushed screen needs
// one — recurring regression in this repo).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Stack } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { FeatureTourModal } from '../../components/FeatureTourModal';
import { SiriShortcutSetupSheet } from '../../components/SiriShortcutSetupSheet';
import { useAuth } from '../../context/AuthContext';
import { Analytics } from '../../lib/analytics';
import { getBiometricLockSetting, setBiometricLockEnabled, type BiometricLockSetting } from '../../lib/biometricPrefs';
import { isVaultQuietStart, vaultLockApplies } from '../../lib/vaultLockPolicy';
import { useInFirstDays } from '../../hooks/useInFirstDays';
import { getWidgetPrivateMode, setWidgetPrivateMode } from '../../lib/widgetPrivacy';
import { refreshWidgetSnapshot } from '../../lib/widgetSnapshot';
import { resetAllNudges } from '../../lib/featureNudges';
import { fetchHalalPreference, updateHalalPreference } from '../../lib/halalPreference';
import { translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import { getShakeEnabled, setShakeEnabled } from '../../lib/shakePrefs';
import {
    getSolonContactPreference,
    setSolonContactPreference,
    type SolonContactMethod,
} from '../../lib/solonContactPreference';
import { resetWhatsNew } from '../../lib/whatsNew';
import { buildWhatsStashDoesDeck } from '../../lib/whatsStashDoesSlides';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    hint: '#6B7280',
    emerald: '#10B981',
};

export default function AppSecurityScreen() {
    const { user, hasCompletedOnboarding } = useAuth();

    const [shakeToLogEnabled, setShakeToLogEnabled] = useState(false);
    // The switch shows what the vault does (lib/vaultLockPolicy), not the raw
    // preference: a lock never chosen here stays off during the quiet start
    // (onboarding or the first 72h), so it reads Off then, with a note.
    const [lockSetting, setLockSetting] = useState<BiometricLockSetting | null>(null);
    const inFirstDays = useInFirstDays();
    const lockQuietStart = isVaultQuietStart(hasCompletedOnboarding, inFirstDays);
    const biometricLockEnabled = vaultLockApplies(lockSetting, lockQuietStart);
    const lockTurnsOnLater = lockSetting === 'default' && lockQuietStart;
    const [privateWidgets, setPrivateWidgetsState] = useState(false);
    const [siriSheetOpen, setSiriSheetOpen] = useState(false);
    const [stashDoesTourVisible, setStashDoesTourVisible] = useState(false);
    const stashDoesSlides = useMemo(() => buildWhatsStashDoesDeck(), []);

    // Solon flagged-spending contact method — 'ask' = no stored preference
    // (the dashboard shows the call-or-text sheet each time).
    const [solonMethod, setSolonMethod] = useState<'ask' | SolonContactMethod>('ask');

    const [halalOnly, setHalalOnly] = useState<boolean | null>(null);
    const [halalLoading, setHalalLoading] = useState(true);
    const [halalSaving, setHalalSaving] = useState(false);
    const halalSavingRef = useRef(false);
    const reloadHalalRef = useRef<(() => void) | null>(null);

    useEffect(() => {
        getShakeEnabled().then(setShakeToLogEnabled);
        getBiometricLockSetting().then(setLockSetting);
        getWidgetPrivateMode().then(setPrivateWidgetsState);
        getSolonContactPreference().then((v) => setSolonMethod(v ?? 'ask'));
    }, []);

    // Refresh on return from a chat's opt-in offer; unknown is never shown as off.
    useFocusEffect(useCallback(() => {
        let cancelled = false;
        let attempt = 0;
        const reload = () => {
            const current = ++attempt;
            setHalalOnly(null);
            setHalalLoading(true);
            if (!user?.id) { setHalalLoading(false); return; }
            void fetchHalalPreference(user.id).then((value) => {
                if (!cancelled && current === attempt) {
                    setHalalOnly(value);
                    setHalalLoading(false);
                }
            });
        };
        reloadHalalRef.current = reload;
        reload();
        return () => { cancelled = true; reloadHalalRef.current = null; };
    }, [user?.id]));

    const handleToggleShake = async (value: boolean) => {
        setShakeToLogEnabled(value);
        await setShakeEnabled(value);
        Analytics.shakeToLogToggled({ enabled: value, source: 'settings' });
        Haptics.selectionAsync().catch(() => {});
    };

    // FIX (BUG-26-8): Face ID / Touch ID preference. Disabling it here
    // unlocks the vault immediately (BiometricVault subscribes to changes)
    // so the user doesn't have to quit and relaunch.
    // Either way it is now an explicit choice, so the quiet start no longer
    // applies to it: on locks the next time the app comes back to the front.
    const handleToggleBiometric = async (value: boolean) => {
        setLockSetting(value ? 'on' : 'off');
        await setBiometricLockEnabled(value);
        Haptics.selectionAsync().catch(() => {});
    };

    // Private widgets (lib/widgetPrivacy.ts): the flag rides the widget
    // snapshot, so re-write it NOW — the same eye-toggle pattern BalanceHeader
    // uses — rather than waiting for the next dashboard derivation.
    const privateWidgetSave = useRef(false);
    const handleTogglePrivateWidgets = async (value: boolean) => {
        if (privateWidgetSave.current) return;
        privateWidgetSave.current = true;
        try {
            await setWidgetPrivateMode(value);
            setPrivateWidgetsState(value);
            await refreshWidgetSnapshot();
            Analytics.privateWidgetsToggled({ enabled: value });
            Haptics.selectionAsync().catch(() => {});
        } catch {
            setPrivateWidgetsState(await getWidgetPrivateMode());
            Alert.alert(translateUiString('Could not save settings'), translateUiString('Please try again.'));
        } finally {
            privateWidgetSave.current = false;
        }
    };

    // Cycles ask → call → text → ask. 'ask' clears the stored value so the
    // dashboard sheet (and its "Always use my choice" toggle) comes back.
    const handleCycleSolonMethod = () => {
        const next = solonMethod === 'ask' ? 'call' : solonMethod === 'call' ? 'text' : 'ask';
        setSolonMethod(next);
        void setSolonContactPreference(next === 'ask' ? null : next);
        Haptics.selectionAsync().catch(() => {});
    };

    const handleResetTips = async () => {
        if (!user?.id) return;
        await resetAllNudges(user.id);
        await resetWhatsNew();
        // CoachMarks + first-run hero use device-local keys that
        // resetAllNudges does not touch. Clear them so QA can
        // replay the dashboard tour after a freeze or copy change.
        await AsyncStorage.multiRemove([
            `stash_coach_walkthrough_v1_${user.id}`,
            `stash_dashboard_tutorial_v2_${user.id}`,
        ]).catch(() => {});
        Alert.alert(
            'Tips reset',
            'All in-app feature tips will show again the next time you visit those screens. Fully close and reopen the app to replay the dashboard tour.',
        );
    };

    const halalHint = halalLoading
        ? 'Loading preference…'
        : halalOnly == null
            ? 'Could not load your preference.'
            : halalSaving
                ? 'Saving preference…'
                : 'Apply a halal filter to all food searches, including cafes and bakeries. Confirm menu and certification with the venue.';

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    style={styles.headerBack}
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('App & security')}</Text>
                <View style={styles.headerSpacer} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Text style={styles.caption}>{translateUiString('Security')}</Text>
                <View style={styles.card}>
                    <View style={styles.row}>
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>Biometric Lock (Face ID / Touch ID)</Text>
                            <Text style={styles.rowHint}>
                                Require Face ID or Touch ID to open Stash AI. Turn off if you'd rather skip the prompt on launch.
                            </Text>
                            {lockTurnsOnLater ? (
                                <Text style={styles.rowHint}>Turns on by itself after your first 3 days.</Text>
                            ) : null}
                        </View>
                        <Switch
                            value={biometricLockEnabled}
                            onValueChange={handleToggleBiometric}
                            trackColor={{ false: '#333333', true: '#10B981' }}
                            thumbColor={biometricLockEnabled ? '#FFFFFF' : '#666666'}
                            accessible={true}
                            accessibilityRole="switch"
                            accessibilityLabel="Enable biometric lock"
                        />
                    </View>

                    <View style={styles.divider} />

                    {/* Private widgets — iOS only (no widgets elsewhere). Masks the
                        MONEY metrics on the Home/Lock Screen widget behind a
                        Face ID-gated 10-second reveal; the next bill, streak
                        and score stay visible. */}
                    {Platform.OS === 'ios' && (
                        <View style={styles.row}>
                            <View style={styles.rowMain}>
                                <Text style={styles.rowLabel}>Private widgets</Text>
                                <Text style={styles.rowHint}>
                                    Show your safe to spend as •••• on Home and Lock Screen widgets. Tap the widget and authenticate to reveal it briefly. Stash requests that it hides again after 10 seconds; iOS controls widget refresh timing. Your next bill, streak and score stay visible.
                                </Text>
                                {privateWidgets ? (
                                    <Text style={styles.rowHint}>
                                        iOS tip: to also blur widgets while your phone is locked, turn off Lock Screen Widgets under Settings → Face ID & Passcode → Allow Access When Locked.
                                    </Text>
                                ) : null}
                            </View>
                            <Switch
                                value={privateWidgets}
                                onValueChange={handleTogglePrivateWidgets}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={privateWidgets ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel={translateUiString('Private widgets')}
                            />
                        </View>
                    )}
                </View>

                <Text style={styles.caption}>{translateUiString('Logging')}</Text>
                <View style={styles.card}>
                    <View style={styles.row}>
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>Shake to Log Expense</Text>
                            <Text style={styles.rowHint}>
                                Shake your phone 3 times while the app is open to log an expense in seconds.
                            </Text>
                        </View>
                        <Switch
                            value={shakeToLogEnabled}
                            onValueChange={handleToggleShake}
                            trackColor={{ false: '#333333', true: '#10B981' }}
                            thumbColor={shakeToLogEnabled ? '#FFFFFF' : '#666666'}
                            accessible={true}
                            accessibilityRole="switch"
                            accessibilityLabel="Enable shake gesture to log expenses"
                        />
                    </View>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={handleCycleSolonMethod}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Solon flagged spending')}
                    >
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>Solon flagged spending</Text>
                            <Text style={styles.rowHint}>
                                How a flagged purchase opens — ask each time, call Solon, or text Atlas.
                            </Text>
                        </View>
                        <View style={styles.rowRight}>
                            <Text style={styles.rowValue} numberOfLines={1}>
                                {solonMethod === 'ask' ? 'Ask each time' : solonMethod === 'call' ? 'Call Solon' : 'Text Atlas'}
                            </Text>
                            <ChevronRight size={18} color={COLORS.hint} strokeWidth={2.5} />
                        </View>
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={() => setSiriSheetOpen(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Set up Siri for spending, Solon calls, subscriptions and safe to spend"
                    >
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>Siri Shortcuts</Text>
                            <Text style={styles.rowHint}>
                                Log spending or call Solon with Siri. Set up your own phrases, including "Call an African mom".
                            </Text>
                        </View>
                        <View style={styles.rowRight}>
                            <ChevronRight size={18} color={COLORS.hint} strokeWidth={2.5} />
                        </View>
                    </Pressable>
                </View>

                <Text style={styles.caption}>{translateUiString('Food')}</Text>
                <View style={styles.card}>
                    {/* Halal-only food search — saves immediately. */}
                    <View style={styles.row}>
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>{translateUiString('Halal food filter')}</Text>
                            <Text style={styles.rowHint}>{translateUiString(halalHint)}</Text>
                            {!halalLoading && halalOnly == null ? (
                                <Pressable onPress={() => reloadHalalRef.current?.()} accessibilityRole="button">
                                    <Text style={styles.rowRetry}>{translateUiString('Try again')}</Text>
                                </Pressable>
                            ) : null}
                        </View>
                        {halalOnly == null ? (
                            halalLoading ? <ActivityIndicator size="small" color={COLORS.emerald} /> : null
                        ) : (
                            <Switch
                                value={halalOnly === true}
                                disabled={halalLoading || halalOnly == null || halalSaving}
                                onValueChange={async (v) => {
                                    if (!user || halalOnly == null || halalSavingRef.current) return;
                                    halalSavingRef.current = true;
                                    setHalalSaving(true);
                                    const previous = halalOnly;
                                    setHalalOnly(v);
                                    try {
                                        const ok = await updateHalalPreference(user.id, v, 'settings');
                                        if (!ok) {
                                            setHalalOnly(previous);
                                            Alert.alert(translateUiString("We couldn't save that. Please try again."));
                                        }
                                    } finally {
                                        halalSavingRef.current = false;
                                        setHalalSaving(false);
                                    }
                                }}
                                trackColor={{ false: '#333333', true: '#10B981' }}
                                thumbColor={halalOnly ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel={translateUiString('Halal food filter')}
                            />
                        )}
                    </View>
                </View>

                <Text style={styles.caption}>{translateUiString('Help')}</Text>
                <View style={styles.card}>
                    <Pressable
                        style={styles.row}
                        onPress={handleResetTips}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Reset feature tips"
                    >
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>Reset feature tips</Text>
                            <Text style={styles.rowHint}>
                                Show the dismissed in-app tips again — useful if you want to rediscover hidden features.
                            </Text>
                        </View>
                        <View style={styles.rowRight}>
                            <ChevronRight size={18} color={COLORS.hint} strokeWidth={2.5} />
                        </View>
                    </Pressable>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        onPress={() => setStashDoesTourVisible(true)}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="See what Stash can do"
                    >
                        <View style={styles.rowMain}>
                            <Text style={styles.rowLabel}>See what Stash can do</Text>
                            <Text style={styles.rowHint}>
                                A quick tour of what Stash can do for you — tap any card to try it.
                            </Text>
                        </View>
                        <View style={styles.rowRight}>
                            <ChevronRight size={18} color={COLORS.hint} strokeWidth={2.5} />
                        </View>
                    </Pressable>
                </View>
            </ScrollView>

            <SiriShortcutSetupSheet
                visible={siriSheetOpen}
                onClose={() => setSiriSheetOpen(false)}
            />

            {/* "See what Stash can do" — manual replay of the evergreen capability
                deck. Does NOT call markWhatsNewSeen: a manual viewing here must not
                interfere with the per-version What's New gate in lib/whatsNew.ts. */}
            {/* Conditionally mounted: FeatureTourModal latches closedRef and
                keeps its slide index for the life of the instance, so an
                always-mounted copy becomes un-closable on the second open. */}
            {stashDoesTourVisible && (
                <FeatureTourModal
                    visible
                    slides={stashDoesSlides}
                    onClose={() => setStashDoesTourVisible(false)}
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.bg,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    headerBack: {
        width: 44,
        height: 44,
        alignItems: 'flex-start',
        justifyContent: 'center',
    },
    headerSpacer: {
        width: 44,
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '600',
        color: COLORS.text,
    },
    content: {
        paddingHorizontal: 16,
        paddingBottom: 48,
    },
    caption: {
        fontSize: 13,
        fontWeight: '600',
        color: COLORS.textMuted,
        marginTop: 28,
        marginBottom: 8,
        marginLeft: 4,
    },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        paddingHorizontal: 16,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 52,
        paddingVertical: 12,
    },
    rowMain: {
        flex: 1,
        minWidth: 0,
    },
    rowLabel: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
    },
    rowHint: {
        fontSize: 12,
        color: COLORS.hint,
        marginTop: 2,
    },
    rowRetry: {
        fontSize: 14,
        color: COLORS.emerald,
        marginTop: 6,
    },
    rowRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    rowValue: {
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        color: COLORS.text,
        letterSpacing: -0.2,
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: COLORS.border,
    },
});
