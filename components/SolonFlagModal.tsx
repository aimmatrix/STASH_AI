import AsyncStorage from '@react-native-async-storage/async-storage';
import { Scale, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

const SEEN_KEY_PREFIX = 'solon_flag_modal_seen:';

export interface SolonFlaggedTxnRow {
    id: string;
    merchant: string;
    amount: number;
    category: string;
    solon_reason: string;
}

export type SolonFlagModalMode = 'reactive' | 'precheck_critical';

interface SolonFlagModalProps {
    mode?: SolonFlagModalMode;
    /** Controlled pre-check override (critical severity). Parent sets visible + precheck together. */
    visible?: boolean;
    precheck?: {
        amount: number;
        category: string;
        reason: string;
    } | null;
    onClosePrecheck?: () => void;
    onOverrideProceed?: () => void;
    /** Tapping "Discuss" opens Solon chat with the txn row (reactive). */
    onDiscuss?: (txn: SolonFlaggedTxnRow) => void;
    currencySymbol?: string;
}

/**
 * Reactive: first-open-after-flag full-screen prompt (transactions or legacy path).
 * Pre-check: older-sibling "override" script — user names their why, then confirms or backs down.
 */
export const SolonFlagModal = ({
    mode = 'reactive',
    visible: controlledVisible,
    precheck = null,
    onClosePrecheck,
    onOverrideProceed,
    onDiscuss,
    currencySymbol = '£',
}: SolonFlagModalProps) => {
    const { user } = useAuth();
    const [pendingTxn, setPendingTxn] = useState<SolonFlaggedTxnRow | null>(null);
    const [actioning, setActioning] = useState(false);
    const [overrideStep, setOverrideStep] = useState(0);
    const [whyText, setWhyText] = useState('');

    const precheckOpen = mode === 'precheck_critical' && controlledVisible === true && !!precheck;

    useEffect(() => {
        if (mode !== 'reactive') return;
        let cancelled = false;
        void (async () => {
            if (!user) return;
            const { data, error } = await supabase
                .from('transactions')
                .select('id, merchant, amount, category, solon_reason')
                .eq('user_id', user.id)
                .eq('solon_status', 'flagged_pending')
                .order('solon_flagged_at', { ascending: false })
                .limit(1);
            if (cancelled || error || !data || data.length === 0) return;
            const top = data[0];
            const seenKey = `${SEEN_KEY_PREFIX}${top.id}`;
            const seen = await AsyncStorage.getItem(seenKey);
            if (seen === '1') return;
            setPendingTxn({
                id: top.id,
                merchant: (top.merchant as string) ?? '',
                amount: Math.abs(Number(top.amount ?? 0)),
                category: (top.category as string) ?? 'Other',
                solon_reason: (top.solon_reason as string) ?? '',
            });
        })();
        return () => { cancelled = true; };
    }, [user, mode]);

    useEffect(() => {
        if (!precheckOpen) {
            setOverrideStep(0);
            setWhyText('');
        }
    }, [precheckOpen]);

    const dismissModalReactive = async (afterKey?: string) => {
        if (!pendingTxn) return;
        await AsyncStorage.setItem(`${SEEN_KEY_PREFIX}${pendingTxn.id}`, '1');
        setPendingTxn(null);
        void afterKey;
    };

    const handleDiscussReactive = async () => {
        const txn = pendingTxn;
        if (!txn) return;
        await dismissModalReactive();
        if (!onDiscuss) return;
        onDiscuss(txn);
    };

    const handleMarkAsNeeded = async () => {
        if (!pendingTxn || !user) return;
        setActioning(true);
        const { error } = await supabase
            .from('transactions')
            .update({ solon_status: 'dismissed' })
            .eq('id', pendingTxn.id)
            .eq('user_id', user.id);
        if (error) {
            console.warn('[solon-write-failed] transactions mark needed', error.message);
        }
        const { error: flagErr } = await supabase
            .from('solon_flags')
            .update({ status: 'dismissed', dismissed_at: new Date().toISOString() })
            .eq('user_id', user.id)
            .eq('transaction_id', pendingTxn.id)
            .eq('status', 'active');
        if (flagErr) {
            console.warn('[solon-write-failed] solon_flags mark needed', flagErr.message);
        }
        await dismissModalReactive();
        setActioning(false);
    };

    const handleUndo = async () => {
        if (!pendingTxn || !user) return;
        setActioning(true);
        const offsetMerchant = `Solon undo: ${pendingTxn.merchant || pendingTxn.category}`;
        const { error: insErr } = await supabase.from('transactions').insert({
            user_id: user.id,
            amount: pendingTxn.amount,
            merchant: offsetMerchant,
            category: pendingTxn.category,
            created_at: new Date().toISOString(),
        });
        if (insErr) {
            console.warn('[solon-write-failed] undo insert', insErr.message);
        }
        const { error: updErr } = await supabase
            .from('transactions')
            .update({ solon_status: 'undone' })
            .eq('id', pendingTxn.id)
            .eq('user_id', user.id);
        if (updErr) {
            console.warn('[solon-write-failed] undo status', updErr.message);
        }
        const { error: flagErr } = await supabase
            .from('solon_flags')
            .update({ status: 'dismissed', dismissed_at: new Date().toISOString() })
            .eq('user_id', user.id)
            .eq('transaction_id', pendingTxn.id)
            .eq('status', 'active');
        if (flagErr) {
            console.warn('[solon-write-failed] solon_flags undo', flagErr.message);
        }
        await dismissModalReactive();
        setActioning(false);
    };

    if (precheckOpen && precheck) {
        return (
            <Modal
                transparent
                animationType="fade"
                visible
                onRequestClose={() => onClosePrecheck?.()}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={styles.keyboardAvoider}
                >
                    <View style={styles.backdrop}>
                        <View style={[styles.card, { borderColor: '#DC2626' }]}>
                            <Pressable
                                style={styles.closeBtn}
                                onPress={() => onClosePrecheck?.()}
                                hitSlop={10}
                                accessibilityRole="button"
                                accessibilityLabel="Close"
                            >
                                <X size={20} color="#9CA3AF" />
                            </Pressable>

                            <View style={styles.brandRow}>
                                <Scale size={16} color="#DC2626" />
                                <Text style={styles.brandLabel}>Solon</Text>
                            </View>

                            {overrideStep === 0 && (
                                <>
                                    <Text style={styles.overrideHeadline}>Hold up — that purchase is in the red zone.</Text>
                                    <Text style={styles.overrideBody}>
                                        {precheck.reason}
                                    </Text>
                                    <Text style={styles.overrideBody}>
                                        I am not here to shame you; I am here to slow the spin. If you still want it, tell me why it matters — one honest line.
                                    </Text>
                                    <Pressable
                                        style={styles.primaryBtn}
                                        onPress={() => setOverrideStep(1)}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.primaryBtnText}>Okay, let me explain</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.secondaryBtn, styles.fullBleed]}
                                        onPress={() => onClosePrecheck?.()}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.secondaryBtnText}>Never mind — I will skip it</Text>
                                    </Pressable>
                                </>
                            )}

                            {overrideStep === 1 && (
                                <>
                                    <Text style={styles.heroAmount}>{currencySymbol}{precheck.amount.toFixed(2)}</Text>
                                    <Text style={styles.heroMerchant}>{precheck.category}</Text>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Because…"
                                        placeholderTextColor="#6B7280"
                                        value={whyText}
                                        onChangeText={setWhyText}
                                        multiline
                                    />
                                    <Pressable
                                        style={[styles.primaryBtn, actioning && styles.btnDisabled]}
                                        disabled={actioning}
                                        onPress={() => {
                                            setActioning(true);
                                            onOverrideProceed?.();
                                            setActioning(false);
                                            setOverrideStep(0);
                                            setWhyText('');
                                        }}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.primaryBtnText}>I still want to add it</Text>
                                    </Pressable>
                                    <Pressable
                                        style={[styles.secondaryBtn, styles.fullBleed]}
                                        onPress={() => onClosePrecheck?.()}
                                        accessibilityRole="button"
                                    >
                                        <Text style={styles.secondaryBtnText}>Actually — dropping it</Text>
                                    </Pressable>
                                </>
                            )}
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        );
    }

    if (!pendingTxn) return null;

    return (
        <Modal transparent animationType="fade" visible={!!pendingTxn} onRequestClose={() => dismissModalReactive()}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Pressable
                        style={styles.closeBtn}
                        onPress={() => dismissModalReactive()}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="Close"
                    >
                        <X size={20} color="#9CA3AF" />
                    </Pressable>

                    <View style={styles.brandRow}>
                        <Scale size={16} color="#DC2626" />
                        <Text style={styles.brandLabel}>Solon</Text>
                    </View>

                    <Text style={styles.heroAmount}>
                        {currencySymbol}{pendingTxn.amount.toFixed(2)}
                    </Text>
                    <Text style={styles.heroMerchant} numberOfLines={1}>
                        {pendingTxn.merchant || pendingTxn.category}
                    </Text>

                    <View style={styles.reasonBox}>
                        <Text style={styles.reasonText}>
                            {pendingTxn.solon_reason}
                        </Text>
                    </View>

                    <Pressable
                        style={[styles.primaryBtn, actioning && styles.btnDisabled]}
                        onPress={() => void handleDiscussReactive()}
                        disabled={actioning}
                        accessibilityRole="button"
                    >
                        <Text style={styles.primaryBtnText}>Discuss with Solon</Text>
                    </Pressable>

                    <View style={styles.secondaryRow}>
                        <Pressable
                            style={[styles.secondaryBtn, actioning && styles.btnDisabled]}
                            onPress={() => void handleMarkAsNeeded()}
                            disabled={actioning}
                            accessibilityRole="button"
                        >
                            <Text style={styles.secondaryBtnText}>Mark as needed</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.secondaryBtn, styles.undoBtn, actioning && styles.btnDisabled]}
                            onPress={() => void handleUndo()}
                            disabled={actioning}
                            accessibilityRole="button"
                        >
                            <Text style={[styles.secondaryBtnText, { color: '#DC2626' }]}>Undo</Text>
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    keyboardAvoider: {
        flex: 1,
    },
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.7)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    card: {
        width: '100%',
        backgroundColor: '#1A0F12',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#DC2626',
        padding: 22,
        gap: 12,
    },
    closeBtn: {
        position: 'absolute',
        top: 12,
        right: 12,
        padding: 4,
        zIndex: 1,
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    brandLabel: {
        color: '#DC2626',
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1.4,
        fontFamily: 'Inter_700Bold',
    },
    heroAmount: {
        color: '#FFFFFF',
        fontSize: 38,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    heroMerchant: {
        color: '#9CA3AF',
        fontSize: 14,
        marginTop: -8,
        fontFamily: 'Inter_400Regular',
    },
    reasonBox: {
        backgroundColor: '#0E0709',
        borderRadius: 12,
        padding: 14,
        marginTop: 4,
    },
    reasonText: {
        color: '#FFFFFF',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    primaryBtn: {
        backgroundColor: '#DC2626',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 4,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    secondaryRow: {
        flexDirection: 'row',
        gap: 8,
    },
    secondaryBtn: {
        flex: 1,
        backgroundColor: 'transparent',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        paddingVertical: 12,
        alignItems: 'center',
    },
    fullBleed: { flex: undefined, alignSelf: 'stretch', width: '100%' },
    undoBtn: {
        borderColor: '#DC2626',
    },
    secondaryBtnText: {
        color: '#9CA3AF',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    btnDisabled: {
        opacity: 0.5,
    },
    overrideHeadline: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        lineHeight: 24,
    },
    overrideBody: {
        color: '#D1D5DB',
        fontSize: 14,
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    input: {
        backgroundColor: '#0E0709',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#374151',
        color: '#FFFFFF',
        padding: 12,
        minHeight: 88,
        textAlignVertical: 'top',
        fontFamily: 'Inter_400Regular',
    },
});
