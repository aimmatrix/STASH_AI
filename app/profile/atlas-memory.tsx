// app/profile/atlas-memory.tsx
//
// Profile -> Atlas memory. What Atlas remembers because the user told it, in one
// plain list, with the controls to turn it off and delete any of it.
//
// Every control here works without an AI call or a chat quota: reads are table
// reads and writes are RPCs (lib/atlasMemory.ts). A failed delete never removes
// a row from the screen, and "unknown" (a failed read) is never shown as "off".
//
// Atlas memory V2: each row is a plain statement (describeMemory): a title, one
// detail line and one quiet status chip. A row opens to say where it came from,
// why Atlas kept it, and offers "Don't bring this up", Discuss and Forget. Rows
// the user said were not theirs ("retracted") are hidden but still deleted by
// Clear all. Nothing here shows confidence, reason codes or schema.
//
// Shell modeled on app/profile/app-security.tsx: own Stack.Screen with
// headerShown:false, SafeAreaView and its own back button.

import { Stack, router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import {
    clearAllMemories,
    describeMemory,
    fetchMemories,
    fetchMemorySettings,
    forgetMemoryConfirmed,
    isMemoryHidden,
    isMemoryStoreFull,
    memorySourceLabel,
    setMemoryCallbacksSuppressed,
    setMemoryEnabled,
    subscribeMemoriesChanged,
    type MemoryRow,
} from '../../lib/atlasMemory';

const COLORS = {
    bg: '#111827',
    surface: '#1F2937',
    border: '#374151',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    hint: '#6B7280',
    emerald: '#10B981',
    danger: '#F87171',
};

export default function AtlasMemoryScreen() {
    const [enabled, setEnabled] = useState<boolean | null>(null);
    const [rows, setRows] = useState<MemoryRow[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    // A refresh that failed while rows are showing: say so once, quietly.
    const [refreshFailed, setRefreshFailed] = useState(false);
    const [switchSaving, setSwitchSaving] = useState(false);
    const [switchError, setSwitchError] = useState(false);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [rowErrors, setRowErrors] = useState<Record<string, true>>({});
    const [forgettingId, setForgettingId] = useState<string | null>(null);
    const [clearing, setClearing] = useState(false);
    const [clearFailed, setClearFailed] = useState(false);
    // "Don't bring this up": shown at once, reverted if the server refuses.
    const [suppressOverride, setSuppressOverride] = useState<Record<string, boolean>>({});
    const [suppressErrors, setSuppressErrors] = useState<Record<string, true>>({});
    const loadGen = useRef(0);
    const loadedRef = useRef(false);
    const switchBusy = useRef(false);
    const forgetBusy = useRef(false);
    const suppressBusy = useRef(false);

    const load = useCallback(async () => {
        const gen = ++loadGen.current;
        try {
            const [settings, memories] = await Promise.all([fetchMemorySettings(), fetchMemories()]);
            if (gen !== loadGen.current) return;
            // A save in flight owns the switch: do not let a read race its value back.
            if (!switchBusy.current) setEnabled(settings.enabled === true);
            setRows(memories);
            setSuppressOverride({});
            setLoadFailed(false);
            setRefreshFailed(false);
            loadedRef.current = true;
            setLoaded(true);
        } catch {
            if (gen !== loadGen.current) return;
            // A refresh that fails keeps what is already on screen; only a first
            // load with nothing to show becomes the error state.
            if (!loadedRef.current) setLoadFailed(true);
            else setRefreshFailed(true);
        }
    }, []);

    useFocusEffect(useCallback(() => {
        void load();
    }, [load]));

    useEffect(() => subscribeMemoriesChanged(() => { void load(); }), [load]);
    useEffect(() => () => { loadGen.current += 1; }, []);

    const onToggle = useCallback(async (next: boolean) => {
        if (switchBusy.current) return;
        switchBusy.current = true;
        const previous = enabled;
        setEnabled(next);
        setSwitchSaving(true);
        setSwitchError(false);
        try {
            const res = await setMemoryEnabled(next);
            if (!res.ok) {
                setEnabled(previous);
                setSwitchError(true);
            } else {
                void Haptics.selectionAsync().catch(() => {});
            }
        } catch {
            setEnabled(previous);
            setSwitchError(true);
        } finally {
            switchBusy.current = false;
            setSwitchSaving(false);
        }
    }, [enabled]);

    const doForget = useCallback(async (row: MemoryRow) => {
        if (forgetBusy.current) return;
        forgetBusy.current = true;
        setForgettingId(row.id);
        setRowErrors((prev) => { const { [row.id]: _gone, ...rest } = prev; return rest; });
        try {
            const ok = await forgetMemoryConfirmed(row.id);
            if (ok) {
                setRows((prev) => prev.filter((r) => r.id !== row.id));
                setExpandedId((cur) => (cur === row.id ? null : cur));
            } else {
                // Nothing was deleted, so the row stays.
                setRowErrors((prev) => ({ ...prev, [row.id]: true }));
            }
        } catch {
            setRowErrors((prev) => ({ ...prev, [row.id]: true }));
        } finally {
            forgetBusy.current = false;
            setForgettingId(null);
        }
    }, []);

    const onSuppress = useCallback(async (row: MemoryRow, next: boolean) => {
        if (suppressBusy.current) return;
        suppressBusy.current = true;
        setSuppressErrors((prev) => { const { [row.id]: _gone, ...rest } = prev; return rest; });
        setSuppressOverride((prev) => ({ ...prev, [row.id]: next }));
        try {
            const ok = await setMemoryCallbacksSuppressed(row.id, next);
            if (ok) {
                void Haptics.selectionAsync().catch(() => {});
            } else {
                setSuppressOverride((prev) => { const { [row.id]: _gone, ...rest } = prev; return rest; });
                setSuppressErrors((prev) => ({ ...prev, [row.id]: true }));
            }
        } catch {
            setSuppressOverride((prev) => { const { [row.id]: _gone, ...rest } = prev; return rest; });
            setSuppressErrors((prev) => ({ ...prev, [row.id]: true }));
        } finally {
            suppressBusy.current = false;
        }
    }, []);

    const confirmForget = useCallback((row: MemoryRow) => {
        Alert.alert(
            translateUiString('Forget this?'),
            translateUiString('Atlas will no longer remember it. Bills and goals in Stash stay.'),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                { text: translateUiString('Forget'), style: 'destructive', onPress: () => { void doForget(row); } },
            ],
        );
    }, [doForget]);

    const doClearAll = useCallback(async () => {
        if (clearing) return;
        setClearing(true);
        setClearFailed(false);
        try {
            const res = await clearAllMemories();
            if (res.ok) {
                setRows([]);
                setExpandedId(null);
            } else {
                setClearFailed(true);
            }
        } catch {
            setClearFailed(true);
        } finally {
            setClearing(false);
        }
    }, [clearing]);

    const confirmClearAll = useCallback(() => {
        const count = rows.length;
        const template = count === 1
            ? 'This deletes 1 memory Atlas saved. Bills and goals in Stash stay.'
            : 'This deletes {count} memories Atlas saved. Bills and goals in Stash stay.';
        Alert.alert(
            translateUiString('Clear all memories?'),
            fillTokens(translateUiString(template), { '{count}': String(count) }),
            [
                { text: translateUiString('Cancel'), style: 'cancel' },
                { text: translateUiString('Clear all memories'), style: 'destructive', onPress: () => { void doClearAll(); } },
            ],
        );
    }, [rows.length, doClearAll]);

    const discuss = useCallback((row: MemoryRow) => {
        router.push(`/assistant/atlas?memory=${encodeURIComponent(row.id)}` as never);
    }, []);

    const hint = enabled === true
        ? 'Atlas keeps useful things you mention, like plans, bills coming up and preferences, and uses them in future chats. Chat history is separate.'
        : "Atlas won't save or use memories. What's already saved stays here until you delete it. Chat history is separate.";

    // Rows the user said were not theirs stay out of sight, but Clear all still deletes them.
    const visibleRows = rows.filter((r) => !isMemoryHidden(r));
    const storeFull = isMemoryStoreFull(rows);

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
                <Text style={styles.headerTitle}>Atlas memory</Text>
                <View style={styles.headerSpacer} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {!loaded && !loadFailed ? (
                    <View style={styles.center} testID="memory-loading">
                        <ActivityIndicator color={COLORS.textMuted} accessibilityLabel={translateUiString('Loading')} />
                    </View>
                ) : null}

                {loadFailed ? (
                    <View style={styles.center} testID="memory-error">
                        <Text style={styles.message}>Couldn't load your memories.</Text>
                        <Pressable
                            style={styles.retryButton}
                            onPress={() => { setLoadFailed(false); void load(); }}
                            accessibilityRole="button"
                            accessibilityLabel={translateUiString('Try again')}
                            testID="memory-retry"
                        >
                            <Text style={styles.retryText}>Try again</Text>
                        </Pressable>
                    </View>
                ) : null}

                {loaded ? (
                    <>
                        {refreshFailed ? (
                            <View style={styles.refreshRow} testID="memory-refresh-failed">
                                <Text style={styles.refreshText}>Couldn't refresh. Showing what was loaded.</Text>
                                <Pressable
                                    onPress={() => { void load(); }}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Try again')}
                                    style={styles.refreshLink}
                                    testID="memory-refresh-retry"
                                >
                                    <Text style={styles.refreshLinkText}>Try again</Text>
                                </Pressable>
                            </View>
                        ) : null}
                        <Text style={styles.explainer}>
                            What you tell Atlas, saved so it can plan with you. Your balances and bills in Stash don't change because of it.
                        </Text>
                        <View style={styles.card}>
                            <View style={styles.switchRow}>
                                <View style={styles.rowMain}>
                                    <Text style={styles.rowLabel}>Remember things I tell Atlas</Text>
                                    <Text style={styles.rowHint}>{hint}</Text>
                                    {switchError ? (
                                        <Text style={styles.errorLine} testID="memory-switch-error">
                                            Couldn't change that. Try again.
                                        </Text>
                                    ) : null}
                                </View>
                                <Switch
                                    value={enabled === true}
                                    onValueChange={onToggle}
                                    disabled={switchSaving}
                                    trackColor={{ false: '#333333', true: '#10B981' }}
                                    thumbColor={enabled === true ? '#FFFFFF' : '#666666'}
                                    accessible={true}
                                    accessibilityRole="switch"
                                    accessibilityLabel={translateUiString('Remember things I tell Atlas')}
                                    testID="memory-switch"
                                />
                            </View>
                        </View>

                        {storeFull ? (
                            <Text style={styles.fullBanner} testID="memory-full-banner">
                                Atlas memory is full. Forget a few things so new ones can be saved.
                            </Text>
                        ) : null}

                        <Text style={styles.caption}>Saved memories</Text>
                        {visibleRows.length === 0 ? (
                            <Text style={styles.empty} testID="memory-empty">
                                Nothing saved yet. Tell Atlas about a plan, a bill coming up or a preference and it can remember it.
                            </Text>
                        ) : (
                            <View style={styles.card}>
                                {visibleRows.map((row, i) => (
                                    <MemoryListRow
                                        key={row.id}
                                        row={row}
                                        last={i === visibleRows.length - 1}
                                        expanded={expandedId === row.id}
                                        forgetting={forgettingId === row.id}
                                        failed={rowErrors[row.id] === true}
                                        suppressed={suppressOverride[row.id] ?? row.callback_suppressed_at != null}
                                        suppressFailed={suppressErrors[row.id] === true}
                                        onToggle={() => setExpandedId((cur) => (cur === row.id ? null : row.id))}
                                        onDiscuss={() => discuss(row)}
                                        onForget={() => confirmForget(row)}
                                        onSuppress={(next) => { void onSuppress(row, next); }}
                                    />
                                ))}
                            </View>
                        )}

                        {rows.length > 0 ? (
                            <View style={styles.clearWrap}>
                                {clearFailed ? (
                                    <Text style={styles.errorLine} testID="memory-clear-error">
                                        Couldn't clear your memories. Try again.
                                    </Text>
                                ) : null}
                                <Pressable
                                    style={styles.clearLink}
                                    onPress={confirmClearAll}
                                    disabled={clearing}
                                    accessibilityRole="button"
                                    accessibilityLabel={translateUiString('Clear all memories')}
                                    testID="memory-clear-all"
                                >
                                    {clearing
                                        ? <ActivityIndicator size="small" color={COLORS.danger} />
                                        : <Text style={styles.clearText}>Clear all memories</Text>}
                                </Pressable>
                            </View>
                        ) : null}
                    </>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

function MemoryListRow({ row, last, expanded, forgetting, failed, suppressed, suppressFailed, onToggle, onDiscuss, onForget, onSuppress }: {
    row: MemoryRow;
    last: boolean;
    expanded: boolean;
    forgetting: boolean;
    failed: boolean;
    suppressed: boolean;
    suppressFailed: boolean;
    onToggle: () => void;
    onDiscuss: () => void;
    onForget: () => void;
    onSuppress: (next: boolean) => void;
}) {
    const now = new Date();
    const locale = getActiveTranslationLanguage();
    const { title, detail, status } = describeMemory(row, { locale, now });
    const source = memorySourceLabel(row, { locale, now });
    const why = row.reason_text ? fillTokens(translateUiString('Why: {reason}'), { '{reason}': row.reason_text }) : null;
    const Chevron = expanded ? ChevronUp : ChevronDown;
    const resolved = row.status === 'resolved';
    return (
        <View style={!last && styles.rowDivider}>
            <Pressable
                style={styles.listRow}
                onPress={onToggle}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={[title, detail, status].filter(Boolean).join(', ')}
                accessibilityState={{ expanded }}
                testID={`memory-row-${row.id}`}
            >
                <View style={styles.rowMain}>
                    {/* No numberOfLines: at large text sizes the statement wraps, it is never cut to one line. */}
                    <Text style={[styles.fact, resolved && styles.factResolved]} translate={false}>{title}</Text>
                    {detail ? <Text style={styles.detail} translate={false}>{detail}</Text> : null}
                    {status ? (
                        <View style={styles.badge} testID={`memory-status-${row.id}`}>
                            <Text style={styles.badgeText} translate={false}>{status}</Text>
                        </View>
                    ) : null}
                </View>
                <Chevron size={18} color={COLORS.hint} strokeWidth={2.5} />
            </Pressable>
            {expanded ? (
                <View style={styles.detailPane}>
                    {source ? <Text style={styles.meta} translate={false} testID={`memory-source-${row.id}`}>{source}</Text> : null}
                    {why ? <Text style={styles.meta} translate={false} testID={`memory-why-${row.id}`}>{why}</Text> : null}
                    <View style={styles.suppressRow}>
                        <View style={styles.rowMain}>
                            <Text style={styles.suppressLabel}>Don't bring this up</Text>
                            <Text style={styles.rowHint}>Atlas won't bring it up on its own. It can still use it when you ask.</Text>
                        </View>
                        <Switch
                            value={suppressed}
                            onValueChange={onSuppress}
                            trackColor={{ false: '#333333', true: '#10B981' }}
                            thumbColor={suppressed ? '#FFFFFF' : '#666666'}
                            accessible={true}
                            accessibilityRole="switch"
                            accessibilityLabel={translateUiString("Don't bring this up")}
                            testID={`memory-suppress-${row.id}`}
                        />
                    </View>
                    {suppressFailed ? <Text style={styles.errorLine} testID={`memory-suppress-error-${row.id}`}>Couldn't change that. Try again.</Text> : null}
                    <Pressable
                        style={styles.primaryButton}
                        onPress={onDiscuss}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Discuss with Atlas')}
                        testID={`memory-discuss-${row.id}`}
                    >
                        <Text style={styles.primaryText}>Discuss with Atlas</Text>
                    </Pressable>
                    {failed ? <Text style={styles.errorLine}>Couldn't forget that. Try again.</Text> : null}
                    <Pressable
                        style={styles.forgetLink}
                        onPress={onForget}
                        disabled={forgetting}
                        accessibilityRole="button"
                        accessibilityLabel={translateUiString('Forget this')}
                        testID={`memory-forget-${row.id}`}
                    >
                        {forgetting
                            ? <ActivityIndicator size="small" color={COLORS.danger} />
                            : <Text style={styles.forgetText}>Forget this</Text>}
                    </Pressable>
                </View>
            ) : null}
        </View>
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
    headerBack: { width: 44, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
    headerSpacer: { width: 44 },
    headerTitle: { fontSize: 17, fontWeight: '600', color: COLORS.text },
    content: { paddingHorizontal: 16, paddingBottom: 48 },
    center: { alignItems: 'center', gap: 12, paddingVertical: 40 },
    message: { fontSize: 15, color: COLORS.textMuted, textAlign: 'center' },
    retryButton: {
        minHeight: 44,
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    retryText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
    refreshRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    refreshText: { flexShrink: 1, fontSize: 12, color: COLORS.hint },
    refreshLink: { minHeight: 44, justifyContent: 'center' },
    refreshLinkText: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
    fullBanner: { fontSize: 13, lineHeight: 19, color: COLORS.textMuted, marginTop: 16 },
    explainer: { fontSize: 14, lineHeight: 20, color: COLORS.textMuted, marginBottom: 16 },
    caption: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted, marginTop: 28, marginBottom: 8, marginLeft: 4 },
    card: { backgroundColor: COLORS.surface, borderRadius: 16, paddingHorizontal: 16 },
    switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, paddingVertical: 12 },
    rowMain: { flex: 1, minWidth: 0, gap: 2 },
    rowLabel: { fontSize: 15, color: COLORS.text, fontWeight: '600' },
    rowHint: { fontSize: 12, color: COLORS.hint, marginTop: 2, lineHeight: 17 },
    errorLine: { fontSize: 12, color: COLORS.danger, marginTop: 6 },
    empty: { fontSize: 14, lineHeight: 20, color: COLORS.textMuted, marginLeft: 4 },
    // minHeight, never a fixed height: a row grows with large text.
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 14 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.border },
    fact: { fontSize: 15, color: COLORS.text, fontWeight: '600' },
    factResolved: { color: COLORS.textMuted },
    detail: { fontSize: 13, color: COLORS.textMuted },
    meta: { fontSize: 12, color: COLORS.hint },
    badge: {
        alignSelf: 'flex-start',
        marginTop: 4,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: 'rgba(16,185,129,0.15)',
    },
    badgeText: { fontSize: 11, color: COLORS.emerald, fontWeight: '600' },
    detailPane: { paddingBottom: 14, gap: 8 },
    suppressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, paddingVertical: 4 },
    suppressLabel: { fontSize: 14, color: COLORS.text, fontWeight: '600' },
    primaryButton: {
        minHeight: 44,
        borderRadius: 999,
        backgroundColor: COLORS.emerald,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    primaryText: { fontSize: 14, fontWeight: '700', color: '#0B1220', textAlign: 'center' },
    forgetLink: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    forgetText: { fontSize: 13, fontWeight: '600', color: COLORS.danger },
    clearWrap: { alignItems: 'center', marginTop: 24 },
    clearLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
    clearText: { fontSize: 13, fontWeight: '600', color: COLORS.danger },
});
