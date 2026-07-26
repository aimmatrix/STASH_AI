// app/solon-transcripts.tsx
// Saved Solon voice-call transcripts. app/solon-call.tsx persists one entry
// per call (via lib/solonTranscript.ts) on a user-initiated hang-up with at
// least one turn. This is a read-only history — including the shop-check
// suggestion links from any "let me check options" turns, since those links
// never appear anywhere else in the app once the call has ended.

import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { ArrowLeft, ChevronDown, ChevronUp, ExternalLink, PhoneCall } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { HOME_ROUTE, safeGoBack } from '../lib/navigation';
import { translateUiString } from '../lib/i18n/translationStore';
import type { ShopSuggestion } from '../lib/gemini_v2';
import { openShopSuggestion } from '../lib/solon/shopLinks';
import { listCallTranscripts, type SolonCallTranscript, type SolonTranscriptTurn } from '../lib/solonTranscript';

const COLORS = {
    bg: '#070A12',
    surface: '#111827',
    border: '#1F2937',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    accent: '#10B981',
    link: '#60A5FA',
};

function formatCallDate(ms: number): string {
    return new Date(ms).toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function firstUserLine(t: SolonCallTranscript): string {
    const turn = t.turns.find((x) => x.role === 'user' && x.text.trim().length > 0);
    return turn?.text.trim() ?? '';
}

function turnLabel(role: SolonTranscriptTurn['role']): string {
    // Short caption labels — kept alongside the "SOLON" / "YOU SAID" style
    // already used on the live call screen (app/solon-call.tsx).
    return role === 'user' ? 'YOU' : 'SOLON';
}

export default function SolonTranscriptsScreen() {
    const [transcripts, setTranscripts] = useState<SolonCallTranscript[] | null>(null);
    const [expandedId, setExpandedId] = useState<string | null>(null);

    useEffect(() => {
        let mounted = true;
        void listCallTranscripts().then((list) => {
            if (mounted) setTranscripts(list);
        });
        return () => {
            mounted = false;
        };
    }, []);

    const toggleExpanded = useCallback((id: string) => {
        setExpandedId((prev) => (prev === id ? null : id));
    }, []);

    // Same helper the live call screen uses: http(s) only (these URLs are model
    // output), and a shopping-search fallback when the row's own link won't
    // open — a saved suggestion that silently does nothing reads as broken.
    const openSuggestion = useCallback(async (suggestion: ShopSuggestion) => {
        await openShopSuggestion(suggestion);
    }, []);

    const renderItem = ({ item }: { item: SolonCallTranscript }) => {
        const expanded = expandedId === item.id;
        const turnCount = item.turns.filter((t) => t.role === 'user').length;
        const preview = firstUserLine(item);

        return (
            <View style={styles.card}>
                <Pressable
                    onPress={() => toggleExpanded(item.id)}
                    style={styles.cardHeader}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                >
                    <View style={styles.cardHeaderIcon}>
                        <PhoneCall size={16} color={COLORS.accent} />
                    </View>
                    <View style={styles.cardHeaderBody}>
                        <Text style={styles.cardDate}>{formatCallDate(item.startedAt)}</Text>
                        <Text style={styles.cardMeta}>
                            {turnCount === 1
                                ? translateUiString('1 turn')
                                : translateUiString('{n} turns').split('{n}').join(String(turnCount))}
                        </Text>
                        {!!preview && !expanded && (
                            <Text style={styles.cardPreview} numberOfLines={1}>
                                {preview}
                            </Text>
                        )}
                    </View>
                    {expanded
                        ? <ChevronUp size={18} color={COLORS.textMuted} />
                        : <ChevronDown size={18} color={COLORS.textMuted} />}
                </Pressable>

                {expanded && (
                    <View style={styles.turnsList}>
                        {item.turns.map((turn, idx) => (
                            <View key={`${item.id}-${idx}`} style={styles.turnRow}>
                                <Text style={[styles.turnLabel, turn.role === 'user' ? styles.turnLabelUser : styles.turnLabelSolon]}>
                                    {turnLabel(turn.role)}
                                </Text>
                                <Text style={styles.turnText}>{turn.text}</Text>
                                {!!turn.suggestions?.length && (
                                    <View style={styles.suggestionsWrap}>
                                        {turn.suggestions.map((s, sIdx) => (
                                            <Pressable
                                                key={`${item.id}-${idx}-sugg-${sIdx}`}
                                                onPress={() => void openSuggestion(s)}
                                                style={styles.suggestionChip}
                                                accessibilityRole="link"
                                                accessibilityLabel={`${s.title}, ${s.price_label}`}
                                                accessibilityHint={s.is_search
                                                    ? translateUiString('Opens shopping results for this item')
                                                    : translateUiString('Opens the retailer')}
                                            >
                                                <ExternalLink size={13} color={COLORS.link} />
                                                <View style={styles.suggestionTextWrap}>
                                                    <Text style={styles.suggestionTitle} numberOfLines={1}>{s.title}</Text>
                                                    <Text style={styles.suggestionMeta} numberOfLines={1}>
                                                        {s.price_label}{s.source ? ` · ${s.source}` : ''}
                                                    </Text>
                                                </View>
                                            </Pressable>
                                        ))}
                                    </View>
                                )}
                            </View>
                        ))}
                    </View>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={() => safeGoBack(HOME_ROUTE)}
                    hitSlop={10}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Go back')}
                >
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>Solon calls</Text>
                <View style={styles.backBtn} />
            </View>

            {transcripts != null && transcripts.length === 0 ? (
                <View style={styles.empty}>
                    <PhoneCall size={32} color={COLORS.textMuted} />
                    <Text style={styles.emptyTitle}>No saved calls yet</Text>
                    <Text style={styles.emptyBody}>
                        Your call transcripts will appear here after you hang up.
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={transcripts ?? []}
                    keyExtractor={(t) => t.id}
                    renderItem={renderItem}
                    contentContainerStyle={styles.list}
                />
            )}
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
        borderBottomWidth: 1,
        borderBottomColor: COLORS.border,
    },
    backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontWeight: '600' },
    list: { padding: 16, paddingBottom: 40 },
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10 },
    emptyTitle: { color: COLORS.text, fontSize: 16, fontWeight: '600', marginTop: 4 },
    emptyBody: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', lineHeight: 18 },
    card: {
        backgroundColor: COLORS.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: COLORS.border,
        marginBottom: 12,
        overflow: 'hidden',
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 14,
    },
    cardHeaderIcon: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardHeaderBody: { flex: 1 },
    cardDate: { color: COLORS.text, fontSize: 14, fontWeight: '600' },
    cardMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
    cardPreview: { color: COLORS.textMuted, fontSize: 12, marginTop: 4, fontStyle: 'italic' },
    turnsList: {
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
        padding: 14,
        gap: 14,
    },
    turnRow: { gap: 4 },
    turnLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
    turnLabelUser: { color: COLORS.textMuted },
    turnLabelSolon: { color: COLORS.accent },
    turnText: { color: COLORS.text, fontSize: 14, lineHeight: 20 },
    suggestionsWrap: { marginTop: 6, gap: 8 },
    suggestionChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: 'rgba(96, 165, 250, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(96, 165, 250, 0.25)',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    suggestionTextWrap: { flex: 1 },
    suggestionTitle: { color: COLORS.link, fontSize: 13, fontWeight: '600' },
    suggestionMeta: { color: COLORS.textMuted, fontSize: 11, marginTop: 1 },
});
