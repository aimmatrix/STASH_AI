// app/auto-save.tsx — Auto-save & Round-ups settings (Feature E, Phase 2).
// Two sections: Roundups and Payday Auto-Save. FREE tier — no Pro gate.

import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack } from 'expo-router';
import { ArrowLeft, Lock } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Switch,
    View,
} from 'react-native';
import { Pressable } from '../components/Pressable';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { useCurrency } from '../context/CurrencyContext';
import { useAuth } from '../context/AuthContext';
import { Analytics } from '../lib/analytics';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { translateUiString } from '../lib/i18n/translationStore';
import { safeGoBack } from '../lib/navigation';
import { supabase } from '../lib/supabase';
import {
    getRoundupRule,
    getPaydaySweepRule,
    upsertRoundupRule,
    upsertPaydaySweepRule,
    type RoundupRule,
    type PaydaySweepRule,
} from '../lib/autoSaveRules';
import { lockPot, unlockPot, isPotLocked } from '../lib/potLock';
import { ROUND_TO_OPTIONS, DEFAULT_ROUND_TO } from '../lib/roundup';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Pot {
    id: string;
    name: string;
    emoji: string | null;
    amount_locked: number;
    lock_until: string | null;
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function AutoSaveScreen() {
    const { user } = useAuth();
    const { currencySymbol } = useCurrency();

    // ── Pots (reuse the pattern from spending.tsx) ────────────────────────────
    const [pots, setPots] = useState<Pot[]>([]);
    const [potsLoading, setPotsLoading] = useState(true);

    const fetchPots = useCallback(async () => {
        if (!user) return;
        setPotsLoading(true);
        try {
            const { data, error } = await supabase
                .from('pots')
                .select('id, name, emoji, amount_locked, lock_until')
                .eq('user_id', user.id)
                .neq('goal_type', 'debt_payoff')
                .order('created_at', { ascending: false });
            if (!error && data) setPots(data as Pot[]);
        } catch {
            // non-fatal
        } finally {
            setPotsLoading(false);
        }
    }, [user]);

    useEffect(() => { void fetchPots(); }, [fetchPots]);

    // ── Roundup rule ─────────────────────────────────────────────────────────
    const [roundupEnabled, setRoundupEnabled] = useState(true);
    const [roundTo, setRoundTo] = useState<number>(DEFAULT_ROUND_TO);
    const [minExpense, setMinExpense] = useState('0');
    const [roundupPotId, setRoundupPotId] = useState<string | null>(null);
    const [roundupLoading, setRoundupLoading] = useState(true);
    const [roundupSaving, setRoundupSaving] = useState(false);

    useEffect(() => {
        getRoundupRule().then((r) => {
            if (r) {
                setRoundupEnabled(r.enabled);
                setRoundTo(r.roundTo);
                setMinExpense(r.minExpense > 0 ? String(r.minExpense) : '0');
                setRoundupPotId(r.destinationPotId);
            }
        }).catch(() => {}).finally(() => setRoundupLoading(false));
    }, []);

    const handleSaveRoundup = async () => {
        if (roundupEnabled && !roundupPotId) {
            Alert.alert(
                translateUiString('Select a pot'),
                translateUiString('Please choose a destination pot for your round-ups.'),
            );
            return;
        }
        setRoundupSaving(true);
        try {
            const rule: RoundupRule = {
                enabled: roundupEnabled,
                destinationPotId: roundupPotId,
                roundTo,
                minExpense: parseMoneyInput(minExpense) || 0,
            };
            await upsertRoundupRule(rule);
            Analytics.roundupRuleSaved({ round_to: roundTo, enabled: roundupEnabled });
            Alert.alert(translateUiString('Saved'), translateUiString('Round-up settings saved.'));
        } catch {
            Alert.alert(translateUiString('Error'), translateUiString('Failed to save. Please try again.'));
        } finally {
            setRoundupSaving(false);
        }
    };

    // ── Payday sweep rule ─────────────────────────────────────────────────────
    const [sweepEnabled, setSweepEnabled] = useState(false);
    const [sweepMode, setSweepMode] = useState<'fixed' | 'topup_to'>('fixed');
    const [sweepAmountStr, setSweepAmountStr] = useState('');
    const [sweepPotId, setSweepPotId] = useState<string | null>(null);
    const [sweepLoading, setSweepLoading] = useState(true);
    const [sweepSaving, setSweepSaving] = useState(false);

    useEffect(() => {
        getPaydaySweepRule().then((r) => {
            if (r) {
                setSweepEnabled(r.enabled);
                setSweepMode(r.sweepMode);
                setSweepAmountStr(r.sweepAmount > 0 ? String(r.sweepAmount) : '');
                setSweepPotId(r.destinationPotId);
            }
        }).catch(() => {}).finally(() => setSweepLoading(false));
    }, []);

    const handleSaveSweep = async () => {
        const sweepAmount = parseMoneyInput(sweepAmountStr);
        if (sweepEnabled && (isNaN(sweepAmount) || sweepAmount <= 0)) {
            Alert.alert(
                translateUiString('Invalid amount'),
                translateUiString('Please enter a valid sweep amount.'),
            );
            return;
        }
        if (sweepEnabled && !sweepPotId) {
            Alert.alert(
                translateUiString('Select a pot'),
                translateUiString('Please choose a destination pot for your payday auto-save.'),
            );
            return;
        }
        setSweepSaving(true);
        try {
            const rule: PaydaySweepRule = {
                enabled: sweepEnabled,
                destinationPotId: sweepPotId,
                sweepMode,
                sweepAmount: sweepAmount || 0,
            };
            await upsertPaydaySweepRule(rule);
            Analytics.paydaySweepRuleSaved({ mode: sweepMode, enabled: sweepEnabled });
            Alert.alert(translateUiString('Saved'), translateUiString('Payday auto-save settings saved.'));
        } catch {
            Alert.alert(translateUiString('Error'), translateUiString('Failed to save. Please try again.'));
        } finally {
            setSweepSaving(false);
        }
    };

    // ── Pot locking ───────────────────────────────────────────────────────────
    // Date picker for lock_until
    const [lockingPotId, setLockingPotId] = useState<string | null>(null);
    const [lockDate, setLockDate] = useState(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [lockSaving, setLockSaving] = useState(false);

    const openLockPicker = (potId: string) => {
        const pot = pots.find((p) => p.id === potId);
        const existing = pot?.lock_until ? new Date(pot.lock_until) : new Date(Date.now() + 30 * 86400 * 1000);
        setLockDate(existing > new Date() ? existing : new Date(Date.now() + 30 * 86400 * 1000));
        setLockingPotId(potId);
        setShowDatePicker(true);
    };

    const handleLockConfirm = async (date: Date) => {
        if (!lockingPotId) return;
        if (Platform.OS === 'android') setShowDatePicker(false);
        setLockDate(date);
        setLockSaving(true);
        try {
            await lockPot(lockingPotId, date.toISOString());
            const days = Math.round((date.getTime() - Date.now()) / 86400000);
            Analytics.potLocked({ days: Math.max(1, days) });
            await fetchPots();
        } catch {
            Alert.alert(translateUiString('Error'), translateUiString('Failed to save. Please try again.'));
        } finally {
            setLockSaving(false);
        }
    };

    const handleUnlock = async (potId: string, potName: string) => {
        Alert.alert(
            translateUiString('Remove lock?'),
            `${translateUiString('Remove the lock from')} "${potName}"?`,
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                {
                    text: translateUiString('Remove lock'),
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await unlockPot(potId);
                            Analytics.potUnlocked();
                            await fetchPots();
                        } catch {
                            Alert.alert(translateUiString('Error'), translateUiString('Failed to save. Please try again.'));
                        }
                    },
                },
            ],
        );
    };

    // ── Helpers ───────────────────────────────────────────────────────────────

    const roundupPot = pots.find((p) => p.id === roundupPotId);
    const sweepPot = pots.find((p) => p.id === sweepPotId);

    const PotPickerRow = ({
        label,
        selectedId,
        onSelect,
    }: {
        label: string;
        selectedId: string | null;
        onSelect: (id: string) => void;
    }) => {
        const selected = pots.find((p) => p.id === selectedId);
        return (
            <View style={styles.potPicker}>
                <Text style={styles.fieldLabel}>{label}</Text>
                {pots.length === 0 ? (
                    <Text style={styles.hint}>{translateUiString('No pots yet — create one on the Spending tab.')}</Text>
                ) : (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                        {pots.map((pot) => {
                            const active = pot.id === selectedId;
                            return (
                                <Pressable
                                    key={pot.id}
                                    style={[styles.potChip, active && styles.potChipActive]}
                                    onPress={() => onSelect(pot.id)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected: active }}
                                >
                                    {pot.emoji ? <Text style={styles.potChipEmoji}>{pot.emoji}</Text> : null}
                                    <Text style={[styles.potChipText, active && styles.potChipTextActive]} numberOfLines={1}>
                                        {pot.name}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </ScrollView>
                )}
                {selected && (
                    <Text style={styles.potChipDesc}>
                        {selected.emoji ?? '🪙'} {selected.name}
                        {' · '}
                        {currencySymbol}{selected.amount_locked.toFixed(2)} {translateUiString('saved')}
                    </Text>
                )}
            </View>
        );
    };

    const isLoading = roundupLoading || sweepLoading || potsLoading;

    // ── Effect: track screen view ─────────────────────────────────────────────
    useEffect(() => { Analytics.autoSaveOpened(); }, []);

    // ─── Render ───────────────────────────────────────────────────────────────

    return (
        <SafeAreaView style={styles.safe}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Header */}
            <View style={styles.header}>
                <Pressable onPress={() => safeGoBack()} style={styles.backBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back">
                    <ArrowLeft color="#FFFFFF" size={22} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Auto-save & Round-ups')}</Text>
            </View>

            {isLoading ? (
                <View style={styles.loadingWrap}>
                    <ActivityIndicator color="#10B981" />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

                    {/* ── SECTION: Round-ups ─────────────────────────────────── */}
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>{translateUiString('Round-ups')}</Text>
                        <Text style={styles.sectionDesc}>
                            {translateUiString('Rounds each expense up and tucks the spare change into a pot.')}
                        </Text>
                    </View>

                    <View style={styles.card}>
                        {/* Enable toggle */}
                        <View style={styles.row}>
                            <Text style={styles.rowLabel}>{translateUiString('Enable round-ups')}</Text>
                            <Switch
                                value={roundupEnabled}
                                onValueChange={setRoundupEnabled}
                                trackColor={{ false: '#374151', true: '#10B981' }}
                                thumbColor="#FFFFFF"
                            />
                        </View>

                        {roundupEnabled && (
                            <>
                                {/* Round-to selector */}
                                <Text style={[styles.fieldLabel, { marginTop: 16 }]}>
                                    {translateUiString('Round up to nearest')}
                                </Text>
                                <View style={styles.chipRow}>
                                    {ROUND_TO_OPTIONS.map((opt) => (
                                        <Pressable
                                            key={opt}
                                            style={[styles.chip, roundTo === opt && styles.chipActive]}
                                            onPress={() => setRoundTo(opt)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: roundTo === opt }}
                                        >
                                            <Text style={[styles.chipText, roundTo === opt && styles.chipTextActive]}>
                                                {currencySymbol}{opt}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>

                                {/* Min expense */}
                                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                                    {translateUiString('Only round up expenses over')} {currencySymbol}
                                </Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="0"
                                    placeholderTextColor="#555555"
                                    keyboardType="decimal-pad"
                                    value={minExpense}
                                    onChangeText={setMinExpense}
                                />
                                <Text style={styles.hint}>
                                    {translateUiString('Skip tiny transactions below this amount.')}
                                </Text>

                                {/* Destination pot */}
                                <PotPickerRow
                                    label={translateUiString('Destination pot')}
                                    selectedId={roundupPotId}
                                    onSelect={setRoundupPotId}
                                />

                                {/* Description */}
                                {roundupPot && (
                                    <Text style={styles.descLine}>
                                        {translateUiString('Rounds each expense up to the nearest')} {currencySymbol}{roundTo}{' '}
                                        {translateUiString('and tucks the change into')} {roundupPot.emoji ?? '🪙'} {roundupPot.name}.
                                    </Text>
                                )}
                            </>
                        )}

                        <Pressable
                            style={[styles.saveBtn, roundupSaving && styles.saveBtnDisabled]}
                            onPress={handleSaveRoundup}
                            disabled={roundupSaving}
                        >
                            {roundupSaving
                                ? <ActivityIndicator color="#000000" />
                                : <Text style={styles.saveBtnText}>{translateUiString('Save round-up settings')}</Text>
                            }
                        </Pressable>
                    </View>

                    {/* ── SECTION: Payday Auto-Save ──────────────────────────── */}
                    <View style={[styles.sectionHeader, { marginTop: 24 }]}>
                        <Text style={styles.sectionTitle}>{translateUiString('Payday auto-save')}</Text>
                        <Text style={styles.sectionDesc}>
                            {translateUiString('Automatically move money into a pot on every payday.')}
                        </Text>
                    </View>

                    <View style={styles.card}>
                        <View style={styles.row}>
                            <Text style={styles.rowLabel}>{translateUiString('Enable payday auto-save')}</Text>
                            <Switch
                                value={sweepEnabled}
                                onValueChange={setSweepEnabled}
                                trackColor={{ false: '#374151', true: '#10B981' }}
                                thumbColor="#FFFFFF"
                            />
                        </View>

                        {sweepEnabled && (
                            <>
                                {/* Mode selector */}
                                <Text style={[styles.fieldLabel, { marginTop: 16 }]}>{translateUiString('Mode')}</Text>
                                <View style={styles.chipRow}>
                                    {(['fixed', 'topup_to'] as const).map((mode) => (
                                        <Pressable
                                            key={mode}
                                            style={[styles.chip, sweepMode === mode && styles.chipActive]}
                                            onPress={() => setSweepMode(mode)}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: sweepMode === mode }}
                                        >
                                            <Text style={[styles.chipText, sweepMode === mode && styles.chipTextActive]}>
                                                {mode === 'fixed' ? translateUiString('Fixed amount') : translateUiString('Top up to')}
                                            </Text>
                                        </Pressable>
                                    ))}
                                </View>

                                {/* Amount */}
                                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>
                                    {sweepMode === 'fixed'
                                        ? translateUiString('Amount to save on payday')
                                        : translateUiString('Top up pot to this amount')}
                                    {' '}{currencySymbol}
                                </Text>
                                <TextInput
                                    style={styles.input}
                                    placeholder="0.00"
                                    placeholderTextColor="#555555"
                                    keyboardType="decimal-pad"
                                    value={sweepAmountStr}
                                    onChangeText={setSweepAmountStr}
                                />

                                {/* Destination pot */}
                                <PotPickerRow
                                    label={translateUiString('Destination pot')}
                                    selectedId={sweepPotId}
                                    onSelect={setSweepPotId}
                                />

                                {/* Description */}
                                {sweepPot && sweepAmountStr.length > 0 && (
                                    <Text style={styles.descLine}>
                                        {sweepMode === 'fixed'
                                            ? `${translateUiString('On payday we\'ll move')} ${currencySymbol}${sweepAmountStr} ${translateUiString('into')} ${sweepPot.emoji ?? '🪙'} ${sweepPot.name}.`
                                            : `${translateUiString('On payday we\'ll top up')} ${sweepPot.emoji ?? '🪙'} ${sweepPot.name} ${translateUiString('to')} ${currencySymbol}${sweepAmountStr}.`
                                        }
                                    </Text>
                                )}
                            </>
                        )}

                        <Pressable
                            style={[styles.saveBtn, sweepSaving && styles.saveBtnDisabled]}
                            onPress={handleSaveSweep}
                            disabled={sweepSaving}
                        >
                            {sweepSaving
                                ? <ActivityIndicator color="#000000" />
                                : <Text style={styles.saveBtnText}>{translateUiString('Save payday settings')}</Text>
                            }
                        </Pressable>
                    </View>

                    {/* ── SECTION: Pot Locks ─────────────────────────────────── */}
                    {pots.length > 0 && (
                        <>
                            <View style={[styles.sectionHeader, { marginTop: 24 }]}>
                                <Text style={styles.sectionTitle}>{translateUiString('Pot locks')}</Text>
                                <Text style={styles.sectionDesc}>
                                    {translateUiString('Lock a pot until a date to stop yourself dipping in early.')}
                                </Text>
                            </View>

                            <View style={styles.card}>
                                {pots.map((pot) => {
                                    const locked = isPotLocked(pot.lock_until, new Date().toISOString());
                                    const lockLabel = pot.lock_until
                                        ? new Date(pot.lock_until).toLocaleDateString()
                                        : null;
                                    return (
                                        <View key={pot.id} style={styles.potLockRow}>
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.potLockName}>
                                                    {pot.emoji ?? '🪙'} {pot.name}
                                                </Text>
                                                {locked && lockLabel ? (
                                                    <Text style={styles.potLockUntil}>
                                                        <Lock size={11} color="#F59E0B" />{' '}
                                                        {translateUiString('Locked until')} {lockLabel}
                                                    </Text>
                                                ) : null}
                                            </View>
                                            {locked ? (
                                                <Pressable
                                                    style={styles.unlockBtn}
                                                    onPress={() => void handleUnlock(pot.id, pot.name)}
                                                    accessibilityRole="button"
                                                >
                                                    <Text style={styles.unlockBtnText}>{translateUiString('Remove lock')}</Text>
                                                </Pressable>
                                            ) : (
                                                <Pressable
                                                    style={styles.lockBtn}
                                                    onPress={() => openLockPicker(pot.id)}
                                                    accessibilityRole="button"
                                                >
                                                    <Lock size={13} color="#10B981" />
                                                    <Text style={styles.lockBtnText}>{translateUiString('Lock')}</Text>
                                                </Pressable>
                                            )}
                                        </View>
                                    );
                                })}
                                {lockSaving && (
                                    <View style={{ alignItems: 'center', paddingTop: 8 }}>
                                        <ActivityIndicator color="#10B981" />
                                    </View>
                                )}
                            </View>
                        </>
                    )}

                    <View style={{ height: 40 }} />
                </ScrollView>
            )}

            {/* Date picker for lock_until */}
            {showDatePicker && lockingPotId && (
                <DateTimePicker
                    value={lockDate}
                    mode="date"
                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                    minimumDate={new Date(Date.now() + 86400000)} // at least tomorrow
                    onChange={(_event, date) => {
                        if (!date) { setShowDatePicker(false); return; }
                        void handleLockConfirm(date);
                        if (Platform.OS === 'ios') setShowDatePicker(false);
                    }}
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: '#111827',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#1F2937',
    },
    backBtn: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    loadingWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: {
        padding: 16,
    },
    sectionHeader: {
        marginBottom: 10,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    sectionDesc: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#374151',
        padding: 16,
        gap: 4,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    rowLabel: {
        flex: 1,
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    fieldLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 6,
    },
    chipRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
    },
    chipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    chipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
    },
    chipTextActive: {
        color: '#000000',
        fontWeight: '700',
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#374151',
    },
    hint: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        marginTop: 4,
    },
    potPicker: {
        marginTop: 14,
        gap: 6,
    },
    potChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
        maxWidth: 160,
    },
    potChipActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    potChipEmoji: {
        fontSize: 14,
    },
    potChipText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        flexShrink: 1,
    },
    potChipTextActive: {
        color: '#000000',
        fontWeight: '700',
    },
    potChipDesc: {
        fontSize: 12,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
    descLine: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
        marginTop: 10,
        lineHeight: 18,
    },
    saveBtn: {
        marginTop: 18,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    saveBtnDisabled: {
        opacity: 0.5,
    },
    saveBtnText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    potLockRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: '#374151',
    },
    potLockName: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    potLockUntil: {
        fontSize: 12,
        color: '#F59E0B',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    lockBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#10B981',
    },
    lockBtnText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    unlockBtn: {
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#374151',
    },
    unlockBtnText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
});
