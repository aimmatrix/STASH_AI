// components/ScanSubscriptionReconcile.tsx
//
// Post-scan subscription reconcile sheet. After the user taps "Add N
// Transactions" in the screenshot scanner, any row the scanner flagged as a
// subscription that needs a decision is walked through here, one at a time,
// BEFORE the transactions are written:
//
//   • action 'add'      → not tracked yet  → "Add as a subscription?"
//   • action 'mismatch' → tracked, but the charge date disagrees with the saved
//                         schedule → "Wrong saved date" (auto-fix) vs
//                         "It's a different subscription" (add under a new name).
//
// The parent mounts this only while there are items to resolve and passes the
// list of handled merchant names to onComplete so the save step can skip the
// fire-and-forget billing-date auto-advance for them.

import * as Haptics from 'expo-haptics';
import { CalendarClock, Check, Repeat, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Analytics } from '../lib/analytics';
import { addSubscriptionFromScan, fixSubscriptionDate } from '../lib/scanSubscriptionActions';
import type { SubscriptionCycle } from '../lib/scanParsing';
import type { ReconcileSubscription } from '../lib/subscriptionReconcile';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { TextInput } from './TextInput';

const COLORS = {
    surface: '#1F2937',
    field: '#111827',
    border: '#374151',
    borderSoft: '#222222',
    text: '#FFFFFF',
    textMuted: '#9CA3AF',
    textFaint: '#666666',
    emerald: '#10B981',
    amber: '#F59E0B',
    rose: '#EF4444',
};

const CYCLE_OPTIONS: SubscriptionCycle[] = ['weekly', 'monthly', 'yearly'];

export interface ReconcileItem {
    /** Stable key (the scanned row id). */
    key: string;
    merchant: string;
    amount: number;
    category: string;
    dateISO: string;
    suggestedCycle: SubscriptionCycle | null;
    action: 'add' | 'mismatch';
    /** The tracked subscription this charge matched — present for 'mismatch'. */
    match?: ReconcileSubscription;
    /** Account the scanned charge was paid from. */
    sourceBankAccountId?: string | null;
}

interface Props {
    items: ReconcileItem[];
    currencySymbol: string;
    /** Called once every item is resolved, with lowercased merchant names that
     *  had a subscription action applied (add / fix / different). */
    onComplete: (handledMerchants: string[]) => void;
    /** Header ✕ / back gesture — return to review without saving. */
    onCancel: () => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function ordinal(n: number): string {
    const s = ['th', 'st', 'nd', 'rd'];
    const v = n % 100;
    return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

/** "2026-06-09" → "9 Jun". */
function formatChargeDate(dateISO: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateISO);
    if (!m) return dateISO;
    const month = MONTHS[Math.max(0, Math.min(11, Number(m[2]) - 1))];
    return `${Number(m[3])} ${month}`;
}

function cycleLabel(cycle: SubscriptionCycle): string {
    if (cycle === 'weekly') return 'Weekly';
    if (cycle === 'yearly') return 'Yearly';
    return 'Monthly';
}

export function ScanSubscriptionReconcile({ items, currencySymbol, onComplete, onCancel }: Props) {
    const [index, setIndex] = useState(0);
    const [busy, setBusy] = useState(false);
    const [renaming, setRenaming] = useState(false);
    const [nameDraft, setNameDraft] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [info, setInfo] = useState<string | null>(null);
    const [selectedCycle, setSelectedCycle] = useState<SubscriptionCycle>('monthly');
    const handledRef = useRef<string[]>([]);
    const promptedRef = useRef<Set<string>>(new Set());

    const item = items[index];

    useEffect(() => {
        if (!item) return;
        setSelectedCycle(item.suggestedCycle ?? 'monthly');
        setRenaming(false);
        setNameDraft('');
        setError(null);
        setInfo(null);
    }, [item]);

    useEffect(() => {
        if (!item) return;
        if (promptedRef.current.has(item.key)) return;
        promptedRef.current.add(item.key);
        Analytics.scanSubscriptionPromptShown({
            merchant_hash: Analytics.merchantHash(item.merchant),
            cycle: item.suggestedCycle ?? 'monthly',
            source: 'scan',
        });
    }, [item]);

    if (!item) return null;

    const finish = (handled: string[]) => {
        setBusy(false);
        onComplete(handled);
    };

    const advance = (opts?: { skipDeclinedAnalytics?: boolean }) => {
        setBusy(false);
        setRenaming(false);
        setNameDraft('');
        setError(null);
        setInfo(null);
        if (!opts?.skipDeclinedAnalytics) {
            Analytics.scanSubscriptionDeclined({
                merchant_hash: Analytics.merchantHash(item.merchant),
                cycle: selectedCycle,
                source: 'scan',
            });
        }
        const next = index + 1;
        if (next >= items.length) {
            finish(handledRef.current);
        } else {
            setIndex(next);
        }
    };

    const skipAll = () => {
        Haptics.selectionAsync().catch(() => {});
        finish(handledRef.current);
    };

    const markHandled = () => {
        handledRef.current.push(item.merchant.trim().toLowerCase());
    };

    const runAdd = async (nameOverride?: string) => {
        setBusy(true);
        setError(null);
        setInfo(null);
        Haptics.selectionAsync().catch(() => {});
        const ok = await addSubscriptionFromScan(
            {
                merchant: item.merchant,
                amount: item.amount,
                category: item.category,
                dateISO: item.dateISO,
                suggestedCycle: item.suggestedCycle,
                sourceBankAccountId: item.sourceBankAccountId,
            },
            nameOverride,
            selectedCycle,
        );
        if (ok) {
            markHandled();
            Analytics.scanSubscriptionAdded({
                merchant_hash: Analytics.merchantHash(nameOverride ?? item.merchant),
                cycle: selectedCycle,
                source: 'scan',
            });
            setBusy(false);
            setRenaming(false);
            setNameDraft('');
            setError(null);
            setInfo(null);
            const next = index + 1;
            if (next >= items.length) {
                finish(handledRef.current);
            } else {
                setIndex(next);
            }
            return;
        }
        setBusy(false);
        if (!nameOverride) {
            setInfo('Already tracked — skipped');
            markHandled();
            setTimeout(() => advance({ skipDeclinedAnalytics: true }), 900);
            return;
        }
        setError('You already track a subscription with that name — try a different one.');
    };

    const runFix = async () => {
        if (!item.match) { advance(); return; }
        setBusy(true);
        setError(null);
        setInfo(null);
        Haptics.selectionAsync().catch(() => {});
        const ok = await fixSubscriptionDate(item.match, item.dateISO);
        if (ok) {
            markHandled();
            Analytics.scanSubscriptionDateFixed({
                merchant_hash: Analytics.merchantHash(item.merchant),
                cycle: item.match.cycle,
                source: 'scan',
            });
            setBusy(false);
            setError(null);
            setInfo(null);
            const next = index + 1;
            if (next >= items.length) {
                finish(handledRef.current);
            } else {
                setIndex(next);
            }
        } else {
            setBusy(false);
            setError('Couldn’t update the date. Try again or leave it.');
        }
    };

    const amountLabel = `${currencySymbol}${item.amount.toFixed(2)}`;
    const dateLabel = formatChargeDate(item.dateISO);
    const counter = items.length > 1 ? `${index + 1} of ${items.length}` : '';

    return (
        <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.keyboardAvoider}
            >
                <View style={styles.backdrop}>
                    <View style={styles.sheet}>
                        <View style={styles.header}>
                            <View style={styles.iconRing}>
                                <Repeat size={18} color={COLORS.emerald} />
                            </View>
                            {!!counter && <Text style={styles.counter}>{counter}</Text>}
                            <Pressable
                                onPress={onCancel}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Close subscription prompts"
                                style={styles.closeBtn}
                            >
                                <X size={20} color={COLORS.textMuted} />
                            </Pressable>
                        </View>

                        <View style={styles.chargeRow}>
                            <Text style={styles.merchant} numberOfLines={1}>{item.merchant}</Text>
                            <Text style={styles.amount}>−{amountLabel}</Text>
                        </View>
                        <Text style={styles.chargeDate}>Charged {dateLabel}</Text>

                        <View style={styles.cycleBlock}>
                            <Text style={styles.cycleLabel}>Billing cycle</Text>
                            <View style={styles.cycleRow}>
                                {CYCLE_OPTIONS.map((cycle) => {
                                    const active = selectedCycle === cycle;
                                    return (
                                        <Pressable
                                            key={cycle}
                                            style={[styles.cycleChip, active && styles.cycleChipActive]}
                                            onPress={() => setSelectedCycle(cycle)}
                                            disabled={busy}
                                            accessibilityRole="button"
                                            accessibilityState={{ selected: active }}
                                        >
                                            <Text style={[styles.cycleChipText, active && styles.cycleChipTextActive]}>
                                                {cycleLabel(cycle)}
                                            </Text>
                                        </Pressable>
                                    );
                                })}
                            </View>
                        </View>

                        {/* ── Not tracked → offer to add ─────────────────────────── */}
                        {item.action === 'add' && !renaming && (
                            <>
                                <Text style={styles.body}>
                                    This looks like a subscription, but you’re not tracking it yet. Add it so Stash can
                                    warn you before it bills and count it in your budget?
                                </Text>
                                {info && <Text style={styles.infoText}>{info}</Text>}
                                {error && <Text style={styles.errorText}>{error}</Text>}
                                <Pressable
                                    style={[styles.primaryBtn, busy && styles.btnDisabled]}
                                    onPress={() => runAdd()}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Add ${item.merchant} as a subscription`}
                                >
                                    {busy ? <ActivityIndicator color="#000000" /> : (
                                        <>
                                            <Check size={16} color="#000000" strokeWidth={3} />
                                            <Text style={styles.primaryBtnText}>Add as subscription</Text>
                                        </>
                                    )}
                                </Pressable>
                                <Pressable style={styles.ghostBtn} onPress={() => advance()} disabled={busy} accessibilityRole="button">
                                    <Text style={styles.ghostBtnText}>Not a subscription</Text>
                                </Pressable>
                            </>
                        )}

                        {/* ── Tracked but date disagrees → fix vs different ───────── */}
                        {item.action === 'mismatch' && item.match && !renaming && (
                            <>
                                <View style={styles.mismatchNote}>
                                    <CalendarClock size={15} color={COLORS.amber} />
                                    <Text style={styles.mismatchText}>
                                        You track {item.match.merchant} billing on the {ordinal(item.match.billing_day)}, but
                                        this charge is dated {dateLabel}.
                                    </Text>
                                </View>
                                <Text style={styles.body}>Is the saved date wrong, or is this a different subscription?</Text>
                                {info && <Text style={styles.infoText}>{info}</Text>}
                                {error && <Text style={styles.errorText}>{error}</Text>}
                                <Pressable
                                    style={[styles.primaryBtn, busy && styles.btnDisabled]}
                                    onPress={runFix}
                                    disabled={busy}
                                    accessibilityRole="button"
                                    accessibilityLabel="Fix the saved billing date"
                                >
                                    {busy ? <ActivityIndicator color="#000000" /> : (
                                        <>
                                            <Check size={16} color="#000000" strokeWidth={3} />
                                            <Text style={styles.primaryBtnText}>Wrong date — fix it to {dateLabel}</Text>
                                        </>
                                    )}
                                </Pressable>
                                <Pressable
                                    style={styles.secondaryBtn}
                                    onPress={() => { setRenaming(true); setNameDraft(item.merchant); setError(null); setInfo(null); }}
                                    disabled={busy}
                                    accessibilityRole="button"
                                >
                                    <Text style={styles.secondaryBtnText}>It’s a different subscription</Text>
                                </Pressable>
                                <Pressable style={styles.ghostBtn} onPress={() => advance()} disabled={busy} accessibilityRole="button">
                                    <Text style={styles.ghostBtnText}>Leave it as is</Text>
                                </Pressable>
                            </>
                        )}

                        {/* ── Add a distinct "different one" (avoids UNIQUE clash) ── */}
                        {renaming && (
                            <>
                                <Text style={styles.body}>
                                    Add this as a separate subscription. Give it a name that’s different from the one you
                                    already track.
                                </Text>
                                <TextInput
                                    style={styles.nameInput}
                                    value={nameDraft}
                                    onChangeText={(t) => { setNameDraft(t); setError(null); setInfo(null); }}
                                    placeholder="Subscription name"
                                    placeholderTextColor={COLORS.textFaint}
                                    maxLength={60}
                                    autoFocus
                                />
                                {error && <Text style={styles.errorText}>{error}</Text>}
                                <Pressable
                                    style={[styles.primaryBtn, (busy || !nameDraft.trim()) && styles.btnDisabled]}
                                    onPress={() => runAdd(nameDraft.trim())}
                                    disabled={busy || !nameDraft.trim()}
                                    accessibilityRole="button"
                                    accessibilityLabel="Add as a new separate subscription"
                                >
                                    {busy ? <ActivityIndicator color="#000000" /> : (
                                        <Text style={styles.primaryBtnText}>Add separate subscription</Text>
                                    )}
                                </Pressable>
                                <Pressable style={styles.ghostBtn} onPress={() => { setRenaming(false); setError(null); setInfo(null); }} disabled={busy} accessibilityRole="button">
                                    <Text style={styles.ghostBtnText}>Back</Text>
                                </Pressable>
                            </>
                        )}

                        {items.length > 1 && (
                            <Pressable style={styles.skipAllBtn} onPress={skipAll} disabled={busy} accessibilityRole="button">
                                <Text style={styles.skipAllText}>Skip all</Text>
                            </Pressable>
                        )}
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    keyboardAvoider: { flex: 1 },
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
    sheet: {
        backgroundColor: COLORS.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        paddingBottom: Platform.OS === 'ios' ? 34 : 20,
        gap: 12,
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    iconRing: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: COLORS.emerald + '15',
        borderWidth: 1,
        borderColor: COLORS.emerald + '40',
        alignItems: 'center',
        justifyContent: 'center',
    },
    counter: { flex: 1, textAlign: 'center', fontSize: 12, color: COLORS.textFaint, fontFamily: 'Inter_500Medium', fontWeight: '500' },
    closeBtn: { width: 32, alignItems: 'flex-end', justifyContent: 'center' },
    chargeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    merchant: { flex: 1, fontSize: 18, color: COLORS.text, fontWeight: '700', fontFamily: 'Inter_700Bold' },
    amount: { fontSize: 16, color: COLORS.text, fontWeight: '700', fontFamily: 'Inter_700Bold' },
    chargeDate: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', marginTop: -6 },
    cycleBlock: { gap: 8 },
    cycleLabel: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_500Medium', fontWeight: '500' },
    cycleRow: { flexDirection: 'row', gap: 8 },
    cycleChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.field,
    },
    cycleChipActive: { borderColor: COLORS.emerald, backgroundColor: COLORS.emerald + '18' },
    cycleChipText: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_500Medium', fontWeight: '500' },
    cycleChipTextActive: { color: COLORS.emerald },
    body: { fontSize: 14, color: COLORS.textMuted, fontFamily: 'Inter_400Regular', lineHeight: 21 },
    mismatchNote: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        backgroundColor: COLORS.amber + '15',
        borderRadius: 10,
        padding: 12,
    },
    mismatchText: { flex: 1, fontSize: 13, color: COLORS.amber, fontFamily: 'Inter_400Regular', lineHeight: 19 },
    infoText: { fontSize: 13, color: COLORS.textMuted, fontFamily: 'Inter_400Regular' },
    errorText: { fontSize: 13, color: COLORS.rose, fontFamily: 'Inter_400Regular' },
    nameInput: {
        backgroundColor: COLORS.field,
        borderWidth: 1,
        borderColor: COLORS.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        color: COLORS.text,
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
        letterSpacing: 0,
    },
    primaryBtn: {
        flexDirection: 'row',
        gap: 8,
        backgroundColor: COLORS.emerald,
        borderRadius: 12,
        paddingVertical: 15,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    btnDisabled: { opacity: 0.5 },
    primaryBtnText: { fontSize: 15, fontWeight: '700', color: '#000000', fontFamily: 'Inter_700Bold' },
    secondaryBtn: {
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: COLORS.border,
        backgroundColor: COLORS.field,
    },
    secondaryBtnText: { fontSize: 14, fontWeight: '600', color: COLORS.text, fontFamily: 'Inter_600SemiBold' },
    ghostBtn: { paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
    ghostBtnText: { fontSize: 14, color: COLORS.textMuted, fontWeight: '500', fontFamily: 'Inter_500Medium' },
    skipAllBtn: { paddingVertical: 8, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    skipAllText: { fontSize: 13, color: COLORS.textFaint, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
});
