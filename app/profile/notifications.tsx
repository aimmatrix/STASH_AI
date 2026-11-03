// app/profile/notifications.tsx
//
// Notifications settings — pushed out of the Profile screen's "Notifications"
// accordion card (app/(tabs)/profile.tsx). All state, hydration, persistence,
// and OS-permission handling here is a byte-for-byte behavioural move from
// that card: same Supabase table/columns, same debounce, same normalizers.
//
// Screen shell modeled on app/personal-details.tsx (own Stack.Screen with
// headerShown:false, SafeAreaView, own back button via safeGoBack).

import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import { AlertTriangle, ArrowLeft, ChevronRight } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useAuth } from '../../context/AuthContext';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import { translateUiString } from '../../lib/i18n/translationStore';
import { supabase } from '../../lib/supabase';
import {
    cancelStreakReminder,
    getNotificationStatus,
    registerPushToken,
    requestPermissionsInteractively,
    rescheduleSavedIncomeNotification,
} from '../../lib/notificationService';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    danger: '#EF4444',
    chipBgSelected: 'rgba(16, 185, 129, 0.13)',
    chipBgUnselected: '#111827',
};

const CARD_LEAD_CHIP_VALUES = [14, 7, 3, 1, 0] as const;
type CardLeadChipValue = (typeof CARD_LEAD_CHIP_VALUES)[number];
const DEFAULT_CARD_LEAD_DAYS: CardLeadChipValue[] = [7, 3, 1];

const UTILIZATION_THRESHOLD_CHIPS = [50, 60, 70, 80, 90, 100] as const;
const SUB_PRICE_INCREASE_CHIPS = [5, 10, 15, 20, 25] as const;

function normalizeCardUtilizationThreshold(raw: unknown): number {
    const fallback = 90;
    const allowed: readonly number[] = UTILIZATION_THRESHOLD_CHIPS;
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : fallback;
    const clamped = Math.min(100, Math.max(50, n));
    if (allowed.includes(clamped)) return clamped;
    return allowed.reduce((best, v) => (Math.abs(v - clamped) < Math.abs(best - clamped) ? v : best), fallback);
}

function normalizeSubPriceIncreasePct(raw: unknown): number {
    const fallback = 10;
    const allowed: readonly number[] = SUB_PRICE_INCREASE_CHIPS;
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : fallback;
    const clamped = Math.min(100, Math.max(1, n));
    if (allowed.includes(clamped)) return clamped;
    return allowed.reduce((best, v) => (Math.abs(v - clamped) < Math.abs(best - clamped) ? v : best), fallback);
}

function normalizeCardLeadDays(raw: unknown): CardLeadChipValue[] {
    const allowed = new Set<number>([...CARD_LEAD_CHIP_VALUES]);
    if (!Array.isArray(raw)) {
        return [...DEFAULT_CARD_LEAD_DAYS];
    }
    const nums = raw.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 30 && allowed.has(x));
    const uniq = [...new Set(nums)];
    const ordered = CARD_LEAD_CHIP_VALUES.filter((v) => uniq.includes(v));
    if (ordered.length === 0) {
        return [...DEFAULT_CARD_LEAD_DAYS];
    }
    return ordered.slice(0, 5);
}

export default function NotificationsScreen() {
    const router = useRouter();
    const { user } = useAuth();

    const [notifyStreakReminder, setNotifyStreakReminder] = useState(true);
    const [notifyCardDue, setNotifyCardDue] = useState(true);
    const [cardDueLeadDays, setCardDueLeadDays] = useState<CardLeadChipValue[]>([...DEFAULT_CARD_LEAD_DAYS]);
    const [notifyCardUtilization, setNotifyCardUtilization] = useState(true);
    const [cardUtilizationThreshold, setCardUtilizationThreshold] = useState(90);
    const [notifySubPriceIncrease, setNotifySubPriceIncrease] = useState(true);
    const [subPriceIncreasePct, setSubPriceIncreasePct] = useState(10);
    const [notifyOverduePayment, setNotifyOverduePayment] = useState(true);
    const [notifyPersonalityDrift, setNotifyPersonalityDrift] = useState(true);
    const [notifySplitReminder, setNotifySplitReminder] = useState(true);
    const [notifyAppUpdate, setNotifyAppUpdate] = useState(true);
    // False until the 20260915172238 columns actually load — hiding the
    // toggles (and omitting them from upsert) so a missing migration cannot
    // break every other pref on this screen.
    const [nudgePrefsSupported, setNudgePrefsSupported] = useState(false);
    // Stash Bot care pushes (stash_bot_lifecycle). null = this server has no such column yet, so no row.
    const [notifyStashBot, setNotifyStashBot] = useState<boolean | null>(null);
    const [cardPrefsLoading, setCardPrefsLoading] = useState(false);
    const [cardPrefsError, setCardPrefsError] = useState<string | null>(null);
    const cardPrefsHydratedRef = useRef(false);
    const skipNextCardPrefsPersistRef = useRef(false);

    const [osNotifStatus, setOsNotifStatus] = useState<'granted' | 'denied' | 'undetermined' | null>(null);
    const lastTokenRegisterAtRef = useRef(0);

    // Hydrate from Supabase — identical to the profile.tsx effect this was
    // moved from (same table/columns, same fallbacks on missing row / error).
    useEffect(() => {
        let cancelled = false;

        async function fetchCardNotificationPrefs() {
            if (!user?.id) {
                setNotifyCardDue(true);
                setCardDueLeadDays([...DEFAULT_CARD_LEAD_DAYS]);
                setNotifyCardUtilization(true);
                setCardUtilizationThreshold(90);
                setNotifySubPriceIncrease(true);
                setSubPriceIncreasePct(10);
                setNotifyOverduePayment(true);
                cardPrefsHydratedRef.current = false;
                setCardPrefsLoading(false);
                return;
            }

            setCardPrefsLoading(true);
            cardPrefsHydratedRef.current = false;

            const BASE_PREF_COLS =
                'notify_streak_reminder, notify_card_due, card_due_lead_days, notify_card_utilization, card_utilization_threshold, notify_sub_price_increase, sub_price_increase_pct, notify_overdue_payment, notify_personality_drift';
            const NUDGE_PREF_COLS = 'notify_split_reminder, notify_app_update';

            // Declared up front (rather than inferred from the first query) so
            // both the wide select and the narrower 42703 fallback can assign
            // into it without a structural type mismatch between the two.
            type NotificationPrefsRow = {
                notify_streak_reminder: boolean | null;
                notify_card_due: boolean | null;
                card_due_lead_days: number[] | null;
                notify_card_utilization: boolean | null;
                card_utilization_threshold: number | null;
                notify_sub_price_increase: boolean | null;
                sub_price_increase_pct: number | null;
                notify_overdue_payment: boolean | null;
                notify_personality_drift: boolean | null;
                notify_split_reminder?: boolean | null;
                notify_app_update?: boolean | null;
            };

            const first = await supabase
                .from('user_notification_prefs')
                .select(`${BASE_PREF_COLS}, ${NUDGE_PREF_COLS}`)
                .eq('user_id', user.id)
                .maybeSingle();
            let data = first.data as NotificationPrefsRow | null;
            let error = first.error;
            let nudgeSupported = !error;
            if (error?.code === '42703') {
                const fallback = await supabase
                    .from('user_notification_prefs')
                    .select(BASE_PREF_COLS)
                    .eq('user_id', user.id)
                    .maybeSingle();
                data = fallback.data as NotificationPrefsRow | null;
                error = fallback.error;
                nudgeSupported = false;
            }

            if (cancelled) return;

            if (error) {
                console.error('[profile/notifications] card notification prefs load:', error.message);
                setNotifyStreakReminder(true);
                setNotifyCardDue(true);
                setCardDueLeadDays([...DEFAULT_CARD_LEAD_DAYS]);
                setNotifyCardUtilization(true);
                setCardUtilizationThreshold(90);
                setNotifySubPriceIncrease(true);
                setSubPriceIncreasePct(10);
                setNotifyOverduePayment(true);
                setNotifyPersonalityDrift(true);
                setNotifySplitReminder(true);
                setNotifyAppUpdate(true);
                setNudgePrefsSupported(false);
                setCardPrefsError('Could not load reminder settings.');
            } else if (!data) {
                setNotifyStreakReminder(true);
                setNotifyCardDue(true);
                setCardDueLeadDays([...DEFAULT_CARD_LEAD_DAYS]);
                setNotifyCardUtilization(true);
                setCardUtilizationThreshold(90);
                setNotifySubPriceIncrease(true);
                setSubPriceIncreasePct(10);
                setNotifyOverduePayment(true);
                setNotifyPersonalityDrift(true);
                setNotifySplitReminder(true);
                setNotifyAppUpdate(true);
                setNudgePrefsSupported(nudgeSupported);
                setCardPrefsError(null);
            } else {
                const row = data as NotificationPrefsRow;
                setNotifyStreakReminder(row.notify_streak_reminder ?? true);
                setNotifyCardDue(row.notify_card_due ?? true);
                setCardDueLeadDays(normalizeCardLeadDays(row.card_due_lead_days));
                setNotifyCardUtilization(row.notify_card_utilization ?? true);
                setCardUtilizationThreshold(normalizeCardUtilizationThreshold(row.card_utilization_threshold));
                setNotifySubPriceIncrease(row.notify_sub_price_increase ?? true);
                setSubPriceIncreasePct(normalizeSubPriceIncreasePct(row.sub_price_increase_pct));
                setNotifyOverduePayment(row.notify_overdue_payment ?? true);
                setNotifyPersonalityDrift(row.notify_personality_drift ?? true);
                setNotifySplitReminder(row.notify_split_reminder ?? true);
                setNotifyAppUpdate(row.notify_app_update ?? true);
                setNudgePrefsSupported(nudgeSupported);
                setCardPrefsError(null);
            }

            if (cancelled) return;

            setCardPrefsLoading(false);
            cardPrefsHydratedRef.current = true;
            skipNextCardPrefsPersistRef.current = true;
        }

        void fetchCardNotificationPrefs();

        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    // FIX (push-notif-batch U3b): re-check OS permission status every time this
    // screen regains focus, so returning from iOS Settings (after tapping "Open
    // Settings" on a 'denied' banner) updates the banner without needing a
    // relaunch. On 'granted' we also (re-)register the push token — a user who
    // enabled permission from Settings directly (bypassing our in-app flows)
    // would otherwise never get a token written.
    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            (async () => {
                const status = await getNotificationStatus();
                if (cancelled) return;
                setOsNotifStatus(status);
                // Throttled: getExpoPushTokenAsync is a network round-trip and
                // the upsert is idempotent — once an hour per session is plenty
                // for the self-heal (the banner's Enable path stays unthrottled).
                if (
                    status === 'granted' && user?.id &&
                    Date.now() - lastTokenRegisterAtRef.current > 60 * 60 * 1000
                ) {
                    lastTokenRegisterAtRef.current = Date.now();
                    registerPushToken(user.id).catch(() => {});
                }
            })();
            return () => {
                cancelled = true;
            };
        }, [user?.id]),
    );

    const handleNotifStatusBannerPress = useCallback(() => {
        if (osNotifStatus === 'denied') {
            Linking.openSettings();
            return;
        }
        (async () => {
            const status = await requestPermissionsInteractively();
            setOsNotifStatus(status);
            if (status === 'granted' && user?.id) {
                registerPushToken(user.id).catch(() => {});
                rescheduleSavedIncomeNotification(user.id).catch(() => {});
            }
        })();
    }, [osNotifStatus, user?.id]);

    // Debounced persistence — identical shape/columns/onConflict to the
    // profile.tsx effect this was moved from.
    useEffect(() => {
        if (!user?.id || !cardPrefsHydratedRef.current) return;
        if (skipNextCardPrefsPersistRef.current) {
            skipNextCardPrefsPersistRef.current = false;
            return;
        }

        const handle = setTimeout(() => {
            void (async () => {
                setCardPrefsError(null);
                const payload: Record<string, unknown> = {
                    user_id: user.id,
                    notify_streak_reminder: notifyStreakReminder,
                    notify_card_due: notifyCardDue,
                    card_due_lead_days: cardDueLeadDays,
                    notify_card_utilization: notifyCardUtilization,
                    card_utilization_threshold: cardUtilizationThreshold,
                    notify_sub_price_increase: notifySubPriceIncrease,
                    sub_price_increase_pct: subPriceIncreasePct,
                    notify_overdue_payment: notifyOverduePayment,
                    notify_personality_drift: notifyPersonalityDrift,
                };
                if (nudgePrefsSupported) {
                    payload.notify_split_reminder = notifySplitReminder;
                    payload.notify_app_update = notifyAppUpdate;
                }
                const { error } = await supabase
                    .from('user_notification_prefs')
                    .upsert(payload, { onConflict: 'user_id' });

                if (error) {
                    console.error('[profile/notifications] notification prefs save:', error.message);
                    setCardPrefsError('Could not save reminder settings. Try again.');
                }
            })();
        }, 400);

        return () => clearTimeout(handle);
    }, [
        notifyStreakReminder,
        notifyCardDue,
        cardDueLeadDays,
        notifyCardUtilization,
        cardUtilizationThreshold,
        notifySubPriceIncrease,
        subPriceIncreasePct,
        notifyOverduePayment,
        notifyPersonalityDrift,
        notifySplitReminder,
        notifyAppUpdate,
        nudgePrefsSupported,
        user?.id,
    ]);

    // Kept apart from the shared prefs load/save above: an older server without
    // notify_stash_bot must not break the other toggles, it just hides this one.
    useEffect(() => {
        if (!user?.id) { setNotifyStashBot(null); return; }
        let cancelled = false;
        void (async () => {
            const { data, error } = await supabase
                .from('user_notification_prefs')
                .select('notify_stash_bot')
                .eq('user_id', user.id)
                .maybeSingle();
            if (cancelled) return;
            if (error) { setNotifyStashBot(null); return; }
            setNotifyStashBot((data as { notify_stash_bot?: boolean | null } | null)?.notify_stash_bot ?? true);
        })();
        return () => { cancelled = true; };
    }, [user?.id]);

    const changeNotifyStashBot = useCallback((v: boolean) => {
        if (!user?.id) return;
        setNotifyStashBot(v);
        Haptics.selectionAsync().catch(() => {});
        void (async () => {
            const { error } = await supabase
                .from('user_notification_prefs')
                .upsert({ user_id: user.id, notify_stash_bot: v }, { onConflict: 'user_id' });
            if (error) {
                setNotifyStashBot(!v);
                setCardPrefsError('Could not save reminder settings. Try again.');
            }
        })();
    }, [user?.id]);

    const toggleCardLeadChip = (value: CardLeadChipValue) => {
        setCardDueLeadDays((prev) => {
            const next = new Set(prev);
            if (next.has(value)) {
                if (next.size <= 1) return prev;
                next.delete(value);
            } else {
                next.add(value);
            }
            return CARD_LEAD_CHIP_VALUES.filter((v) => next.has(v));
        });
        Haptics.selectionAsync().catch(() => {});
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.headerButton}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={24} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Notifications</Text>
                <View style={styles.headerButton} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {osNotifStatus && osNotifStatus !== 'granted' && (
                    <View style={styles.card}>
                        <View style={styles.row}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                <AlertTriangle size={16} color="#F59E0B" accessible={false} />
                                <Text style={styles.rowLabel}>Notifications are off for Stash</Text>
                            </View>
                            <Pressable
                                onPress={handleNotifStatusBannerPress}
                                style={styles.turnOnButton}
                                hitSlop={8}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel={translateUiString('Turn on notifications')}
                            >
                                <Text style={styles.turnOnButtonText}>
                                    Turn on
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                )}

                <View style={styles.card}>
                    <View style={styles.row}>
                        <Text style={styles.rowLabel}>Streak reminders</Text>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color={COLORS.emerald} />
                        ) : (
                            <Switch
                                value={notifyStreakReminder}
                                onValueChange={(v) => {
                                    setNotifyStreakReminder(v);
                                    if (!v) cancelStreakReminder().catch(() => {});
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifyStreakReminder ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Streak reminder notifications"
                            />
                        )}
                    </View>

                    <View style={styles.divider} />

                    <Pressable
                        style={styles.row}
                        accessibilityRole="button"
                        onPress={() => router.push('/logging-reminder' as any)}
                    >
                        <Text style={styles.linkRowLabel}>Daily logging reminder</Text>
                        <ChevronRight size={18} color="#6B7280" strokeWidth={2.5} />
                    </Pressable>

                    <View style={styles.divider} />

                    <View style={styles.row}>
                        <Text style={styles.rowLabel}>Card payment reminders</Text>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color={COLORS.emerald} />
                        ) : (
                            <Switch
                                value={notifyCardDue}
                                onValueChange={(v) => {
                                    setNotifyCardDue(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifyCardDue ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Card payment reminders"
                            />
                        )}
                    </View>

                    {notifyCardDue && (
                        <>
                            <View style={styles.chipCaptionRow}>
                                <Text style={styles.chipCaption}>Notify me this many days before a payment is due</Text>
                            </View>
                            <View style={styles.chipRow}>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.chipScroll}
                                >
                                    {CARD_LEAD_CHIP_VALUES.map((value) => {
                                        const selected = cardDueLeadDays.includes(value);
                                        const label = value === 0 ? 'Day of' : String(value);
                                        return (
                                            <Pressable
                                                key={value}
                                                onPress={() => toggleCardLeadChip(value)}
                                                style={[styles.chip, selected && styles.chipSelected]}
                                                disabled={cardPrefsLoading}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={
                                                    value === 0
                                                        ? 'Day of payment due'
                                                        : 'days before payment due'
                                                }
                                            >
                                                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                                                    {label}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        </>
                    )}

                    <View style={styles.divider} />

                    <View style={styles.row}>
                        <Text style={styles.rowLabel}>High card utilization</Text>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color={COLORS.emerald} />
                        ) : (
                            <Switch
                                value={notifyCardUtilization}
                                onValueChange={(v) => {
                                    setNotifyCardUtilization(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifyCardUtilization ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="High card utilization alerts"
                            />
                        )}
                    </View>

                    {notifyCardUtilization ? (
                        <>
                            <View style={styles.chipCaptionRow}>
                                <Text style={styles.chipCaption}>Alert me when a card balance hits</Text>
                            </View>
                            <View style={styles.chipRow}>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.chipScroll}
                                >
                                    {UTILIZATION_THRESHOLD_CHIPS.map((value) => {
                                        const selected = cardUtilizationThreshold === value;
                                        return (
                                            <Pressable
                                                key={value}
                                                onPress={() => {
                                                    setCardUtilizationThreshold(value);
                                                    Haptics.selectionAsync().catch(() => {});
                                                }}
                                                style={[styles.chip, selected ? styles.chipSelected : null]}
                                                disabled={cardPrefsLoading}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={`${value} ${translateUiString('percent utilization')}`}
                                            >
                                                <Text style={[styles.chipText, selected ? styles.chipTextSelected : null]}>
                                                    {value}%
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        </>
                    ) : null}

                    <View style={styles.divider} />

                    <View style={styles.row}>
                        <Text style={styles.rowLabel}>Subscription price changes</Text>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color={COLORS.emerald} />
                        ) : (
                            <Switch
                                value={notifySubPriceIncrease}
                                onValueChange={(v) => {
                                    setNotifySubPriceIncrease(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifySubPriceIncrease ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Subscription price change alerts"
                            />
                        )}
                    </View>

                    {notifySubPriceIncrease ? (
                        <>
                            <View style={styles.chipCaptionRow}>
                                <Text style={styles.chipCaption}>Threshold for price increase</Text>
                            </View>
                            <View style={styles.chipRow}>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.chipScroll}
                                >
                                    {SUB_PRICE_INCREASE_CHIPS.map((value) => {
                                        const selected = subPriceIncreasePct === value;
                                        return (
                                            <Pressable
                                                key={value}
                                                onPress={() => {
                                                    setSubPriceIncreasePct(value);
                                                    Haptics.selectionAsync().catch(() => {});
                                                }}
                                                style={[styles.chip, selected ? styles.chipSelected : null]}
                                                disabled={cardPrefsLoading}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected }}
                                                accessibilityLabel={`${translateUiString('Plus')} ${value} ${translateUiString('percent price increase threshold')}`}
                                            >
                                                <Text style={[styles.chipText, selected ? styles.chipTextSelected : null]}>
                                                    +{value}%
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                            </View>
                        </>
                    ) : null}

                    <View style={styles.divider} />

                    <View style={styles.row}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.rowLabel}>Overdue card payments</Text>
                            <Text style={styles.rowHint}>Always recommended</Text>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color={COLORS.emerald} />
                        ) : (
                            <Switch
                                value={notifyOverduePayment}
                                onValueChange={(v) => {
                                    setNotifyOverduePayment(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifyOverduePayment ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Overdue card payment alerts"
                            />
                        )}
                    </View>

                    <View style={styles.divider} />

                    <View style={[styles.row, !nudgePrefsSupported && styles.rowLast]}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.rowLabel}>Spending habit changes</Text>
                            <Text style={styles.rowHint}>A heads-up when your spending shifts from your usual</Text>
                        </View>
                        {cardPrefsLoading ? (
                            <ActivityIndicator color={COLORS.emerald} />
                        ) : (
                            <Switch
                                value={notifyPersonalityDrift}
                                onValueChange={(v) => {
                                    setNotifyPersonalityDrift(v);
                                    Haptics.selectionAsync().catch(() => {});
                                }}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifyPersonalityDrift ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel="Spending habit change alerts"
                            />
                        )}
                    </View>

                    {nudgePrefsSupported ? (
                        <>
                            <View style={styles.divider} />
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>{translateUiString('Split bill reminders')}</Text>
                                {cardPrefsLoading ? (
                                    <ActivityIndicator color={COLORS.emerald} />
                                ) : (
                                    <Switch
                                        value={notifySplitReminder}
                                        onValueChange={(v) => {
                                            setNotifySplitReminder(v);
                                            Haptics.selectionAsync().catch(() => {});
                                        }}
                                        trackColor={{ false: '#333333', true: COLORS.emerald }}
                                        thumbColor={notifySplitReminder ? '#FFFFFF' : '#666666'}
                                        accessible={true}
                                        accessibilityRole="switch"
                                        accessibilityLabel={translateUiString('Split bill reminders')}
                                    />
                                )}
                            </View>
                            <View style={styles.divider} />
                            <View style={[styles.row, styles.rowLast]}>
                                <Text style={styles.rowLabel}>{translateUiString('App updates')}</Text>
                                {cardPrefsLoading ? (
                                    <ActivityIndicator color={COLORS.emerald} />
                                ) : (
                                    <Switch
                                        value={notifyAppUpdate}
                                        onValueChange={(v) => {
                                            setNotifyAppUpdate(v);
                                            Haptics.selectionAsync().catch(() => {});
                                        }}
                                        trackColor={{ false: '#333333', true: COLORS.emerald }}
                                        thumbColor={notifyAppUpdate ? '#FFFFFF' : '#666666'}
                                        accessible={true}
                                        accessibilityRole="switch"
                                        accessibilityLabel={translateUiString('App updates')}
                                    />
                                )}
                            </View>
                        </>
                    ) : null}
                </View>

                {notifyStashBot !== null ? (
                    <View style={[styles.card, { marginTop: 12 }]}>
                        <View style={[styles.row, styles.rowLast]}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.rowLabel} translate={false}>Stash Bot</Text>
                                <Text style={styles.rowHint}>When its battery is low or it’s switched off</Text>
                            </View>
                            <Switch
                                value={notifyStashBot}
                                onValueChange={changeNotifyStashBot}
                                trackColor={{ false: '#333333', true: COLORS.emerald }}
                                thumbColor={notifyStashBot ? '#FFFFFF' : '#666666'}
                                accessible={true}
                                accessibilityRole="switch"
                                accessibilityLabel={translateUiString('Stash Bot alerts')}
                                testID="notify-stash-bot"
                            />
                        </View>
                    </View>
                ) : null}

                {cardPrefsError ? <Text style={styles.errorText}>{cardPrefsError}</Text> : null}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    headerButton: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        color: COLORS.text,
        fontSize: 17,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    content: {
        padding: 16,
        paddingBottom: 40,
    },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 16,
        paddingHorizontal: 16,
        marginBottom: 16,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        minHeight: 52,
    },
    rowLast: {
        // no additional styling needed — divider logic already omits the
        // trailing divider after the last row in each card.
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: COLORS.border,
    },
    rowLabel: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
    },
    rowHint: {
        fontSize: 12,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
        opacity: 0.8,
    },
    linkRowLabel: {
        fontSize: 14,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
    },
    linkRowChevron: {
        fontSize: 16,
        color: COLORS.textMuted,
    },
    turnOnButton: {
        paddingHorizontal: 4,
        paddingVertical: 12,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    turnOnButtonText: {
        fontSize: 14,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        color: COLORS.emerald,
    },
    chipCaptionRow: {
        paddingTop: 8,
    },
    chipCaption: {
        fontSize: 13,
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
        marginBottom: 8,
    },
    chipRow: {
        paddingBottom: 14,
    },
    chipScroll: {
        gap: 8,
    },
    chip: {
        height: 36,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 4,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.chipBgUnselected,
    },
    chipSelected: {
        backgroundColor: COLORS.chipBgSelected,
    },
    chipText: {
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        color: COLORS.textMuted,
    },
    chipTextSelected: {
        color: COLORS.emerald,
    },
    errorText: {
        fontSize: 13,
        color: COLORS.danger,
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
        paddingHorizontal: 4,
    },
});
