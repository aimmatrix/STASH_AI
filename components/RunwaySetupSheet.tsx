import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchBillSchedule } from '../lib/billScheduleStore';
import { reserveBills, type BillSchedule } from '../lib/billReserves';
import { nextFundingDate } from '../lib/plannedCashflows';
import { deriveLiquidCash } from '../lib/safeToSpend';
import { resolveWalletKnown } from '../lib/safeToSpendInputs';
import { manualWalletFromProfile } from '../lib/walletMath';
import { formatMoneyAnyCurrency } from '../constants/Currencies';
// components/RunwaySetupSheet.tsx
//
// Two inputs, zero friction: "How much have you got?" and "When does it need to
// last until?". The reason field is optional and deliberately last — asking a
// broke user to justify themselves before they get a number would be the wrong
// order.
//
// Opened from the dashboard widget empty state and the spending-tab row.

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useTranslation } from '../context/LanguageContext';
import { useCurrency } from '../context/CurrencyContext';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import {
    addDays,
    quickChipEndDate,
    startOfLocalDay,
    validateRunwayDraft,
    type RunwayQuickChip,
} from '../lib/runway';

const COLORS = {
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(16,185,129,0.22)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    danger: '#EF4444',
};

const CHIPS: RunwayQuickChip[] = ['one_week', 'two_weeks', 'end_of_month', 'custom'];

const CHIP_LABEL_KEY = {
    one_week: 'runway_setup_chip_one_week',
    two_weeks: 'runway_setup_chip_two_weeks',
    end_of_month: 'runway_setup_chip_end_of_month',
    custom: 'runway_setup_chip_custom',
} as const;

export interface RunwaySetupResult {
    amount: number;
    endDate: Date;
    reason: string | null;
}

interface Props {
    visible: boolean;
    onClose: () => void;
    /** Resolve true on success; the sheet stays open and shows an error on false. */
    onSubmit: (result: RunwaySetupResult) => Promise<boolean>;
}

export default function RunwaySetupSheet({ visible, onClose, onSubmit }: Props) {
    const { t } = useTranslation();
    const { currencySymbol, currencyCode } = useCurrency();
    const { user } = useAuth();
    const [schedule, setSchedule] = useState<BillSchedule | null>(null);
    const [loadingPlan, setLoadingPlan] = useState(false);
    const [planError, setPlanError] = useState(false);
    const editedDate = React.useRef(false);

    const [amountText, setAmountText] = useState('');
    const [chip, setChip] = useState<RunwayQuickChip>('one_week');
    const [endDate, setEndDate] = useState<Date>(() => quickChipEndDate('one_week'));
    const [showPicker, setShowPicker] = useState(false);
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<'amount' | 'end_date' | 'generic' | null>(null);

    // Re-seed on every open so a cancelled setup never leaks into the next one.
    useEffect(() => {
        if (!visible) return;
        setAmountText('');
        editedDate.current = false;
        setSchedule(null); setPlanError(false); setLoadingPlan(true);
        setChip('one_week');
        setEndDate(quickChipEndDate('one_week'));
        setShowPicker(false);
        setReason('');
        setError(null);
        setSaving(false);
        let cancelled = false;
        (async () => {
            try {
                if (!user) throw new Error('Sign in to load your plan');
                const [bills, profile, accounts] = await Promise.all([
                    fetchBillSchedule(user.id),
                    supabase.from('profiles').select('manual_wallet_balance, wallet_balance').eq('id', user.id).single(),
                    supabase.from('bank_accounts').select('account_type, balance_minor, currency, is_hidden').eq('user_id', user.id),
                ]);
                if (profile.error || accounts.error) throw profile.error || accounts.error;
                if (cancelled) return;
                setSchedule(bills);
                // A never-set wallet the biller took negative is unknown, not a known
                // negative balance: same probe the dashboard uses (one query, only when wallet <= 0).
                const walletKnown = await resolveWalletKnown(supabase, user.id, {
                    walletBalance: manualWalletFromProfile(profile.data),
                    transactions: null,
                });
                if (cancelled) return;
                const balance = deriveLiquidCash({ profile: profile.data, cashAccounts: (accounts.data ?? []).filter(a => !a.is_hidden), homeCurrency: currencyCode, walletKnown });
                if (balance != null && balance > 0) setAmountText(previous => previous || String(balance));
                const funding = nextFundingDate(bills.planned, currencyCode);
                if (funding && !editedDate.current) {
                    const lastSpendingDay = addDays(funding, -1);
                    if (lastSpendingDay > startOfLocalDay(new Date())) { setEndDate(lastSpendingDay); setChip('custom'); }
                }
            } catch { if (!cancelled) setPlanError(true); }
            finally { if (!cancelled) setLoadingPlan(false); }
        })();
        return () => { cancelled = true; };
    }, [visible, user, currencyCode]);

    const amount = useMemo(() => parseMoneyInput(amountText, currencyCode), [amountText, currencyCode]);

    const handleChip = useCallback((next: RunwayQuickChip) => {
        editedDate.current = true;
        void Haptics.selectionAsync().catch(() => { });
        setChip(next);
        setError(null);
        if (next === 'custom') {
            setShowPicker(true);
            return;
        }
        setShowPicker(false);
        setEndDate(quickChipEndDate(next));
    }, []);

    const handleSubmit = useCallback(async () => {
        if (saving || loadingPlan || planError || !schedule) return;
        const check = validateRunwayDraft({ amount, endDate });
        if (!check.ok) {
            setError(check.error);
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const ok = await onSubmit({
                amount,
                endDate,
                reason: reason.trim() ? reason.trim() : null,
            });
            if (!ok) {
                setError('generic');
                return;
            }
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
            onClose();
        } finally {
            setSaving(false);
        }
    }, [amount, endDate, onClose, onSubmit, reason, saving, loadingPlan, planError, schedule]);

    const errorText = error === 'amount'
        ? t('runway_setup_error_amount')
        : error === 'end_date'
            ? t('runway_setup_error_date')
            : error === 'generic'
                ? t('runway_setup_error_generic')
                : null;

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <Pressable style={styles.overlay} onPress={onClose}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={styles.kav}
                >
                    {/* Swallow taps inside the sheet so they don't dismiss it. */}
                    <Pressable style={styles.sheet} onPress={() => { }}>
                        {/* Fields scroll; the actions below are PINNED outside this
                            ScrollView. Inside it, the primary CTA sat past the
                            fold on a 6.3" screen with the number pad up — the
                            user could fill the form and never see the button. */}
                        <ScrollView
                            style={styles.fields}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                        >
                            <Text style={styles.title}>{t('runway_setup_title')}</Text>

                            <Text style={styles.label}>Total money for this plan, before bills</Text>
                            <View style={styles.amountRow}>
                                <Text style={styles.currency}>{currencySymbol}</Text>
                                <TextInput
                                    style={styles.amountInput}
                                    value={amountText}
                                    onChangeText={(v) => { setAmountText(v); setError(null); }}
                                    keyboardType="decimal-pad"
                                    placeholder="0"
                                    placeholderTextColor={COLORS.textMuted}
                                    autoFocus
                                    testID="runway-amount-input"
                                />
                            </View>

                            <Text style={styles.label}>{t('runway_setup_date_label')}</Text>
                            <View style={styles.chipRow}>
                                {CHIPS.map((c) => (
                                    <Pressable
                                        key={c}
                                        style={[styles.chip, chip === c && styles.chipActive]}
                                        onPress={() => handleChip(c)}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: chip === c }}
                                    >
                                        <Text style={[styles.chipText, chip === c && styles.chipTextActive]}>
                                            {t(CHIP_LABEL_KEY[c])}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>

                            <Text style={styles.dateEcho}>{endDate.toDateString()}</Text>

                            {showPicker && (
                                <View style={styles.pickerWrap}>
                                    <DateTimePicker
                                        value={endDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        // The DB CHECK requires end_date > start_date, so tomorrow
                                        // is the earliest selectable day.
                                        minimumDate={addDays(startOfLocalDay(new Date()), 1)}
                                        themeVariant="dark"
                                        onChange={(_e: unknown, date?: Date) => {
                                            if (Platform.OS === 'android') setShowPicker(false);
                                            if (date) { editedDate.current = true; setEndDate(startOfLocalDay(date)); setError(null); }
                                        }}
                                    />
                                    {Platform.OS === 'ios' && (
                                        <Pressable style={styles.pickerDone} onPress={() => setShowPicker(false)}>
                                            <Text style={styles.pickerDoneText}>{t('done')}</Text>
                                        </Pressable>
                                    )}
                                </View>
                            )}

                            {loadingPlan && <ActivityIndicator color={COLORS.emerald} />}
                            {planError && <Text style={styles.error}>Could not load your bills and balance. Close and reopen to try again.</Text>}
                            {schedule && (() => {
                                const reserve = reserveBills(schedule, currencyCode, endDate).reserved;
                                const days = Math.max(1, Math.round((endDate.getTime() - startOfLocalDay(new Date()).getTime()) / 86400000) + 1);
                                return <Text style={styles.dateEcho}>{formatMoneyAnyCurrency(reserve, currencyCode)} reserved for bills. {formatMoneyAnyCurrency(Math.max(0, amount - reserve) / days, currencyCode)} per day for everyday spending. Your end date includes that day.</Text>;
                            })()}
                            <Text style={styles.label}>{t('runway_setup_reason_label')}</Text>
                            <TextInput
                                style={styles.reasonInput}
                                value={reason}
                                onChangeText={setReason}
                                placeholder={t('runway_setup_reason_placeholder')}
                                placeholderTextColor={COLORS.textMuted}
                                maxLength={80}
                            />

                            {errorText && <Text style={styles.error}>{errorText}</Text>}
                        </ScrollView>

                        <View style={styles.actions}>
                            <Pressable style={styles.secondary} onPress={onClose} disabled={saving}>
                                <Text style={styles.secondaryText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primary, saving && styles.primaryDisabled]}
                                onPress={handleSubmit}
                                disabled={saving || loadingPlan || planError || !schedule}
                                testID="runway-setup-submit"
                            >
                                {saving
                                    ? <ActivityIndicator size="small" color="#000000" />
                                    : <Text style={styles.primaryText}>{t('runway_setup_submit')}</Text>}
                            </Pressable>
                        </View>
                    </Pressable>
                </KeyboardAvoidingView>
            </Pressable>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'flex-end',
    },
    kav: {
        width: '100%',
    },
    sheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 20,
        paddingBottom: 34,
        maxHeight: '85%',
    },
    // flexShrink (not flex:1) so the sheet still hugs short content, but gives
    // way to the pinned actions row when the fields would overflow.
    fields: {
        flexShrink: 1,
    },
    title: {
        color: COLORS.text,
        fontSize: 20,
        fontFamily: 'Inter_700Bold',
        marginBottom: 18,
    },
    label: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 8,
        marginTop: 14,
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    currency: {
        color: COLORS.emerald,
        fontSize: 28,
        fontFamily: 'Inter_700Bold',
    },
    amountInput: {
        flex: 1,
        color: COLORS.text,
        fontSize: 28,
        fontFamily: 'Inter_700Bold',
        padding: 0,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 999,
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    chipActive: {
        backgroundColor: 'rgba(16,185,129,0.16)',
        borderColor: COLORS.emerald,
    },
    chipText: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
    },
    chipTextActive: {
        color: COLORS.emerald,
    },
    dateEcho: {
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        marginTop: 12,
    },
    pickerWrap: {
        marginTop: 8,
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 14,
        overflow: 'hidden',
    },
    pickerDone: {
        paddingVertical: 12,
        alignItems: 'center',
    },
    pickerDoneText: {
        color: COLORS.emerald,
        fontSize: 14,
        fontFamily: 'Inter_700Bold',
    },
    reasonInput: {
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 13,
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
    },
    error: {
        color: COLORS.danger,
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
        marginTop: 12,
    },
    actions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 22,
    },
    secondary: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        backgroundColor: COLORS.surfaceAlt,
    },
    secondaryText: {
        color: COLORS.textMuted,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
    },
    primary: {
        flex: 2,
        paddingVertical: 14,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    primaryDisabled: {
        opacity: 0.6,
    },
    primaryText: {
        color: '#000000',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
});
