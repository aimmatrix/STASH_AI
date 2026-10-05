// app/auto-save.tsx — Auto-save & Round-ups settings (Feature E, Phase 2).
// Two sections: Roundups and Payday Auto-Save. FREE tier — no Pro gate.

import DateTimePicker from '@react-native-community/datetimepicker';
import { Stack } from 'expo-router';
import { ArrowLeft, Lock } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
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
import { MathWithdrawChallenge } from '../components/MathWithdrawChallenge';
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
import { DEFAULT_ROUND_TO, getDefaultRoundTo, getRoundToOptions, sanitizeRoundTo } from '../lib/roundup';
import { useIncomeMode } from '../hooks/useIncomeMode';

// ─── Types ────────────────────────────────────────────────────────────────────

interface Pot {
    id: string;
    name: string;
    amount_locked: number;
    lock_until: string | null;
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function AutoSaveScreen() {
    const { hidePaydayFeatures } = useIncomeMode();
    const { user } = useAuth();
    const { currencySymbol, currencyCode } = useCurrency();

    // ── Pots (reuse the pattern from spending.tsx) ────────────────────────────
    const [pots, setPots] = useState<Pot[]>([]);
    const [potsLoading, setPotsLoading] = useState(true);

    const fetchPots = useCallback(async () => {
        if (!user) return;
        setPotsLoading(true);
        try {
            const { data, error } = await supabase
                .from('pots')
                .select('id, name, amount_locked, lock_until')
                .eq('user_id', user.id)
                .neq('goal_type', 'debt_payoff')
                .order('created_at', { ascending: false });
            if (!error && data) setPots(data as Pot[]);
        } catch (err) {
            if (__DEV__) console.error('[AutoSave] fetchPots error:', err);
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

    // roundToOptions is currency-aware (e.g. NGN → [100, 200, 500, 1000] instead
    // of the GBP-tier [0.5, 1, 2, 5]) so an NGN user isn't offered a meaningless
    // "round up to nearest ₦1" chip.
    const roundToOptions = getRoundToOptions(currencyCode);

    // hasExistingRuleRef: true once getRoundupRule() resolves with a persisted
    // rule — the currency-aware default effect below must never clobber a
    // user's saved value. roundTouchedRef: true once the user has explicitly
    // picked a preset or custom step this session — same guard for the case
    // where there's no persisted rule yet but the user has already chosen.
    const hasExistingRuleRef = useRef(false);
    const roundTouchedRef = useRef(false);

    useEffect(() => {
        getRoundupRule().then((r) => {
            if (r) {
                hasExistingRuleRef.current = true;
                setRoundupEnabled(r.enabled);
                setRoundTo(r.roundTo);
                setMinExpense(r.minExpense > 0 ? String(r.minExpense) : '0');
                setRoundupPotId(r.destinationPotId);
            }
        }).catch(() => {}).finally(() => setRoundupLoading(false));
    }, []);

    // Apply the currency-aware default once the rule fetch has settled, but
    // only while there's no persisted rule and the user hasn't touched the
    // selector yet. currencyCode is a dependency because CurrencyContext
    // resolves it asynchronously after mount (it starts at the 'GBP'
    // placeholder while its own profile fetch is in flight), so this must
    // re-run when the real currency arrives, not just once on load.
    useEffect(() => {
        if (roundupLoading) return;
        if (hasExistingRuleRef.current) return;
        if (roundTouchedRef.current) return;
        setRoundTo(getDefaultRoundTo(currencyCode));
    }, [currencyCode, roundupLoading]);

    // ── Custom round-up amount modal ─────────────────────────────────────────
    const [customModalVisible, setCustomModalVisible] = useState(false);
    const [customAmountInput, setCustomAmountInput] = useState('');

    const openCustomRoundToModal = () => {
        const isCustom = !roundToOptions.includes(roundTo);
        setCustomAmountInput(isCustom ? String(roundTo) : '');
        setCustomModalVisible(true);
    };

    const handleConfirmCustomRoundTo = () => {
        const parsed = parseMoneyInput(customAmountInput, currencyCode);
        const step = sanitizeRoundTo(parsed, currencyCode);
        if (step == null) {
            Alert.alert(
                translateUiString('Invalid amount'),
                translateUiString('Please enter a valid amount.'),
            );
            return;
        }
        roundTouchedRef.current = true;
        setRoundTo(step);
        setCustomModalVisible(false);
    };

    // ── Payday sweep rule ─────────────────────────────────────────────────────
    const [sweepEnabled, setSweepEnabled] = useState(false);
    const [sweepMode, setSweepMode] = useState<'fixed' | 'topup_to'>('fixed');
    const [sweepAmountStr, setSweepAmountStr] = useState('');
    const [sweepPotId, setSweepPotId] = useState<string | null>(null);
    const [sweepLoading, setSweepLoading] = useState(true);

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

    // ── Unified save — persists BOTH rules in one tap ─────────────────────────
    // Previously each section had its own Save button, so enabling payday
    // auto-save and tapping the round-up Save (or vice-versa) silently dropped
    // the other section. One button now saves both, so nothing is lost.
    const [saving, setSaving] = useState(false);

    const handleSaveAll = async () => {
        if (roundupEnabled && !roundupPotId) {
            Alert.alert(
                translateUiString('Select a pot'),
                translateUiString('Please choose a destination pot for your round-ups.'),
            );
            return;
        }
        const sweepAmount = parseMoneyInput(sweepAmountStr, currencyCode);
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
        setSaving(true);
        try {
            const roundupRule: RoundupRule = {
                enabled: roundupEnabled,
                destinationPotId: roundupPotId,
                roundTo,
                minExpense: parseMoneyInput(minExpense, currencyCode) || 0,
            };
            const paydayRule: PaydaySweepRule = {
                enabled: sweepEnabled,
                destinationPotId: sweepPotId,
                sweepMode,
                sweepAmount: sweepAmount || 0,
            };
            await upsertRoundupRule(roundupRule);
            await upsertPaydaySweepRule(paydayRule);
            Analytics.roundupRuleSaved({ round_to: roundTo, enabled: roundupEnabled });
            Analytics.paydaySweepRuleSaved({ mode: sweepMode, enabled: sweepEnabled });
            Alert.alert(translateUiString('Saved'), translateUiString('Your auto-save settings are saved.'));
        } catch {
            Alert.alert(translateUiString('Error'), translateUiString('Failed to save. Please try again.'));
        } finally {
            setSaving(false);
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

    // Second gate before an early unlock: a math challenge (same friction the
    // pot-withdraw flow already uses) between the confirm alert and actually
    // removing the lock. `mathChallengePot` drives the modal below.
    const [mathChallengePot, setMathChallengePot] = useState<{ id: string; name: string } | null>(null);

    const handleUnlock = async (potId: string, potName: string) => {
        Alert.alert(
            translateUiString('Remove lock?'),
            `${translateUiString('Remove the lock from')} "${potName}"?`,
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                {
                    text: translateUiString('Remove lock'),
                    style: 'destructive',
                    onPress: () => setMathChallengePot({ id: potId, name: potName }),
                },
            ],
        );
    };

    const handleUnlockMathVerified = async () => {
        const pot = mathChallengePot;
        setMathChallengePot(null);
        if (!pot) return;
        try {
            await unlockPot(pot.id);
            Analytics.potUnlocked();
            await fetchPots();
        } catch {
            Alert.alert(translateUiString('Error'), translateUiString('Failed to save. Please try again.'));
        }
    };

    const handleUnlockMathLockedOut = () => {
        setMathChallengePot(null);
        Alert.alert(translateUiString('Unlock cancelled'), translateUiString('Too many incorrect answers.'));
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
                                    <Text style={styles.potChipEmoji}>{'🪙'}</Text>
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
                        {'🪙'} {selected.name}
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
                                    {roundToOptions.map((opt) => (
                                        <Pressable
                                            key={opt}
                                            style={[styles.chip, roundTo === opt && styles.chipActive]}
                                            onPress={() => { roundTouchedRef.current = true; setRoundTo(opt); }}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: roundTo === opt }}
                                        >
                                            <Text style={[styles.chipText, roundTo === opt && styles.chipTextActive]}>
                                                {currencySymbol}{opt}
                                            </Text>
                                        </Pressable>
                                    ))}
                                    {(() => {
                                        const isCustomActive = !roundToOptions.includes(roundTo);
                                        return (
                                            <Pressable
                                                key="custom"
                                                style={[styles.chip, isCustomActive && styles.chipActive]}
                                                onPress={openCustomRoundToModal}
                                                accessibilityRole="button"
                                                accessibilityState={{ selected: isCustomActive }}
                                            >
                                                <Text style={[styles.chipText, isCustomActive && styles.chipTextActive]}>
                                                    {isCustomActive ? `${currencySymbol}${roundTo}` : translateUiString('Custom')}
                                                </Text>
                                            </Pressable>
                                        );
                                    })()}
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
                                        {translateUiString('and tucks the change into')} {'🪙'} {roundupPot.name}.
                                    </Text>
                                )}
                            </>
                        )}
                    </View>

                    {/* ── SECTION: Payday Auto-Save ────────────────────────────
                        Hidden for users whose money doesn't arrive on a payday —
                        the rule would never fire and the section only confuses. */}
                    {!hidePaydayFeatures && (
                    <>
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
                                            ? `${translateUiString('On payday we\'ll move')} ${currencySymbol}${sweepAmountStr} ${translateUiString('into')} ${'🪙'} ${sweepPot.name}.`
                                            : `${translateUiString('On payday we\'ll top up')} ${'🪙'} ${sweepPot.name} ${translateUiString('to')} ${currencySymbol}${sweepAmountStr}.`
                                        }
                                    </Text>
                                )}
                            </>
                        )}

                        {sweepEnabled && (
                            <Text style={styles.hint}>
                                {translateUiString('Runs automatically on your payday — separate from round-ups, which save spare change every time you log an expense.')}
                            </Text>
                        )}
                    </View>
                    </>
                    )}

                    {/* ── Unified save (both sections) ───────────────────────── */}
                    <Pressable
                        style={[styles.saveBtn, styles.saveBtnWide, saving && styles.saveBtnDisabled]}
                        onPress={handleSaveAll}
                        disabled={saving}
                    >
                        {saving
                            ? <ActivityIndicator color="#000000" />
                            : <Text style={styles.saveBtnText}>{translateUiString('Save auto-save settings')}</Text>
                        }
                    </Pressable>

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
                                                    {'🪙'} {pot.name}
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

            {/* Math challenge gate before an early pot unlock */}
            <Modal
                visible={!!mathChallengePot}
                transparent
                animationType="fade"
                onRequestClose={() => setMathChallengePot(null)}
            >
                <View style={styles.mathBackdrop}>
                    <View style={styles.mathCard}>
                        {mathChallengePot ? (
                            <MathWithdrawChallenge
                                onVerified={handleUnlockMathVerified}
                                onLockedOut={handleUnlockMathLockedOut}
                            />
                        ) : null}
                        <Pressable
                            onPress={() => setMathChallengePot(null)}
                            style={styles.mathCancelBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel unlock"
                        >
                            <Text style={styles.mathCancelText}>{translateUiString('Cancel')}</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>

            {/* Custom round-up amount */}
            <Modal
                visible={customModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setCustomModalVisible(false)}
            >
                <KeyboardAvoidingView
                    style={styles.mathBackdrop}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.mathCard}>
                        <Text style={styles.customModalTitle}>{translateUiString('Custom round-up amount')}</Text>
                        <View style={styles.inputWrapper}>
                            <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                            <TextInput
                                style={styles.amountInput}
                                value={customAmountInput}
                                onChangeText={setCustomAmountInput}
                                placeholder="500"
                                placeholderTextColor="#555555"
                                keyboardType="decimal-pad"
                                autoFocus
                            />
                        </View>
                        <Text style={styles.hint}>
                            {translateUiString('Round each expense up to the nearest multiple you choose.')}
                        </Text>
                        <View style={styles.customModalActions}>
                            <Pressable
                                onPress={() => setCustomModalVisible(false)}
                                style={styles.customModalCancelBtn}
                                accessibilityRole="button"
                            >
                                <Text style={styles.mathCancelText}>{translateUiString('Cancel')}</Text>
                            </Pressable>
                            <Pressable
                                onPress={handleConfirmCustomRoundTo}
                                style={styles.customModalSetBtn}
                                accessibilityRole="button"
                            >
                                <Text style={styles.customModalSetText}>{translateUiString('Set')}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    mathBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    mathCard: {
        width: '100%',
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        gap: 12,
    },
    mathCancelBtn: {
        paddingVertical: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#333333',
        alignItems: 'center',
        marginTop: 4,
    },
    mathCancelText: {
        fontSize: 16,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    customModalTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#374151',
        paddingHorizontal: 14,
    },
    currencyPrefix: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold',
        marginRight: 4,
    },
    amountInput: {
        flex: 1,
        paddingVertical: 12,
        fontSize: 15,
        color: '#FFFFFF',
    },
    customModalActions: {
        flexDirection: 'row',
        gap: 10,
    },
    customModalCancelBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#333333',
        alignItems: 'center',
        marginTop: 4,
    },
    customModalSetBtn: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        backgroundColor: '#10B981',
        alignItems: 'center',
        marginTop: 4,
    },
    customModalSetText: {
        fontSize: 16,
        color: '#000000',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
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
    saveBtnWide: {
        marginTop: 16,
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
