// Parked / dead-letter expenses — reachable from the offline banner tap and
// from the Profile index. One row per parked transaction; Retry all puts
// every row back on the queue and flushes; Remove drops a single row.
import { Stack } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useCurrency } from '../../context/CurrencyContext';
import { useNetwork } from '../../context/NetworkContext';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../../lib/offlineEvents';
import {
    flushQueueSafe,
    getDeadLetter,
    removeParked,
    restoreDeadLetter,
    type ParkedTransaction,
} from '../../lib/offlineQueue';
import { supabase } from '../../lib/supabase';

const C = {
    screen: '#111827',
    card: '#1F2937',
    divider: '#374151',
    text: '#F9FAFB',
    label: '#9CA3AF',
    faint: '#6B7280',
    accent: '#10B981',
    danger: '#EF4444',
    note: '#94A3B8',
} as const;

function formatParkedDate(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatSignedAmount(amount: number, formatMoney: (n: number) => string): string {
    const n = Number(amount);
    const formatted = formatMoney(Math.abs(Number.isFinite(n) ? n : 0));
    if (n < 0) return `−${formatted}`;
    if (n > 0) return `+${formatted}`;
    return formatted;
}

export default function NeedsAttentionScreen() {
    const { formatMoney } = useCurrency();
    const { isOnline } = useNetwork();
    const [rows, setRows] = useState<ParkedTransaction[]>([]);
    const [loading, setLoading] = useState(true);
    const [retrying, setRetrying] = useState(false);
    const [removingId, setRemovingId] = useState<string | null>(null);

    const load = useCallback(async () => {
        const parked = await getDeadLetter();
        setRows(parked);
        setLoading(false);
    }, []);

    useFocusEffect(useCallback(() => {
        let cancelled = false;
        setLoading(true);
        void getDeadLetter().then((parked) => {
            if (!cancelled) {
                setRows(parked);
                setLoading(false);
            }
        });
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, () => {
            void getDeadLetter().then((parked) => {
                if (!cancelled) setRows(parked);
            });
        });
        return () => {
            cancelled = true;
            sub.remove();
        };
    }, []));

    const handleRetryAll = useCallback(async () => {
        if (retrying || rows.length === 0) return;
        setRetrying(true);
        try {
            await restoreDeadLetter();
            await flushQueueSafe(supabase, undefined, { trigger: 'needs_attention_retry' });
        } finally {
            await load();
            setRetrying(false);
        }
    }, [load, retrying, rows.length]);

    const handleRemove = useCallback(async (localId: string) => {
        if (removingId) return;
        setRemovingId(localId);
        try {
            await removeParked(localId);
            await load();
        } finally {
            setRemovingId(null);
        }
    }, [load, removingId]);

    const canRetryAll = rows.length > 0 && !retrying && !loading && isOnline;

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={12}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft size={24} color={C.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{translateUiString('Needs attention')}</Text>
                {rows.length > 0 || retrying ? (
                    <Pressable
                        onPress={() => { void handleRetryAll(); }}
                        disabled={!canRetryAll}
                        hitSlop={8}
                        style={styles.headerAction}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Retry all')}
                    >
                        {retrying ? (
                            <ActivityIndicator color={C.accent} size="small" />
                        ) : (
                            <Text style={[styles.headerActionText, !canRetryAll && styles.headerActionDisabled]}>
                                {translateUiString('Retry all')}
                            </Text>
                        )}
                    </Pressable>
                ) : (
                    <View style={styles.headerSpacer} />
                )}
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {loading ? (
                    <View style={styles.empty}>
                        <ActivityIndicator color={C.label} />
                    </View>
                ) : rows.length === 0 ? (
                    <Text style={styles.note}>{translateUiString('Nothing needs attention.')}</Text>
                ) : (
                    <>
                        <Text style={styles.note}>
                            {translateUiString("These expenses couldn't be saved. Retry them, or remove them from this list.")}
                        </Text>
                        <View style={styles.card}>
                            {rows.map((row, index) => {
                                const isLast = index === rows.length - 1;
                                const merchant = row.merchant?.trim() || '—';
                                const amount = formatSignedAmount(row.amount, formatMoney);
                                const date = formatParkedDate(row.created_at || row.parkedAt);
                                return (
                                    <View key={row.localId} style={[styles.row, !isLast && styles.rowDivider]}>
                                        <View style={styles.rowMain}>
                                            <View style={styles.rowTop}>
                                                <Text style={styles.merchant} numberOfLines={1} translate={false}>
                                                    {merchant}
                                                </Text>
                                                <Text style={styles.amount} translate={false}>{amount}</Text>
                                            </View>
                                            {date ? (
                                                <Text style={styles.meta} translate={false}>{date}</Text>
                                            ) : null}
                                            {row.parkedReason ? (
                                                <Text style={styles.reason} translate={false}>
                                                    {fillTokens(translateUiString('Reason: {reason}'), {
                                                        '{reason}': row.parkedReason,
                                                    })}
                                                </Text>
                                            ) : null}
                                        </View>
                                        <Pressable
                                            onPress={() => { void handleRemove(row.localId); }}
                                            disabled={removingId === row.localId || retrying}
                                            hitSlop={8}
                                            style={styles.removeBtn}
                                            accessibilityRole="button"
                                            accessibilityLabel={translateUiString('Remove')}
                                        >
                                            {removingId === row.localId ? (
                                                <ActivityIndicator color={C.danger} size="small" />
                                            ) : (
                                                <Text style={styles.removeText}>{translateUiString('Remove')}</Text>
                                            )}
                                        </Pressable>
                                    </View>
                                );
                            })}
                        </View>
                    </>
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.screen },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        minHeight: 44,
    },
    backBtn: { minWidth: 88, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
    headerTitle: { flex: 1, textAlign: 'center', fontSize: 17, color: C.text, fontFamily: 'Inter_600SemiBold' },
    headerAction: { minWidth: 88, minHeight: 44, alignItems: 'flex-end', justifyContent: 'center' },
    headerActionText: { fontSize: 15, color: C.accent, fontFamily: 'Inter_600SemiBold' },
    headerActionDisabled: { color: C.faint },
    headerSpacer: { width: 88 },
    content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 },
    note: {
        fontSize: 14,
        lineHeight: 20,
        color: C.note,
        fontFamily: 'Inter_400Regular',
        marginBottom: 16,
        marginHorizontal: 4,
    },
    card: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 16 },
    row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.divider },
    rowMain: { flex: 1, minWidth: 0, gap: 4 },
    rowTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
    merchant: { flex: 1, fontSize: 16, color: C.text, fontFamily: 'Inter_600SemiBold', letterSpacing: -0.2 },
    amount: { fontSize: 16, color: C.text, fontFamily: 'JetBrainsMono_700Bold', letterSpacing: -0.2 },
    meta: { fontSize: 13, color: C.label, fontFamily: 'Inter_400Regular' },
    reason: { fontSize: 13, lineHeight: 18, color: C.faint, fontFamily: 'Inter_400Regular' },
    removeBtn: { minHeight: 44, justifyContent: 'center', paddingTop: 2 },
    removeText: { fontSize: 14, color: C.danger, fontFamily: 'Inter_600SemiBold' },
    empty: { paddingTop: 48, alignItems: 'center' },
});
