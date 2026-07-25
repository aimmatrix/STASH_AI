// components/SolonImpulseModal.tsx
//
// Pre-purchase impulse-guard prompt. The user is *about* to buy something
// — they tap "Impulsive purchase?" on the dashboard, enter what + how
// much, and Solon evaluates whether it's a hit-pause moment.
//
// Powered by the existing pre-spend evaluator (lib/solon/useSolonPreCheck)
// and rendered with SolonVerdictCard so the visual language matches the
// post-spend verdicts the user has already seen.

import * as Haptics from 'expo-haptics';
import { Scale, X } from 'lucide-react-native';
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { TextInput } from './TextInput';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { CATEGORIES } from '../constants/Categories';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import { encodeImpulseHandoff } from '../lib/solon/impulseSeed';
import { useSolonPreCheck } from '../lib/solon/useSolonPreCheck';
import { Analytics } from '../lib/analytics';
import type { SolonVerdictData } from '../lib/solon/verdictTypes';
import { SolonVerdictCard } from './SolonVerdictCard';

interface SolonImpulseModalProps {
    visible: boolean;
    onClose: () => void;
    currencySymbol?: string;
}

const C = {
    bg: '#111827', surface: '#1F2937', border: '#374151',
    text: '#F9FAFB', muted: '#9CA3AF', emerald: '#10B981', rose: '#EF4444',
};

export function SolonImpulseModal({ visible, onClose, currencySymbol = '$' }: SolonImpulseModalProps) {
    const router = useRouter();
    const [item, setItem] = useState('');
    const [amountStr, setAmountStr] = useState('');
    const [category, setCategory] = useState('Shopping');
    const [showResult, setShowResult] = useState(false);

    const amountNum = parseMoneyInput(amountStr);
    const amountSafe = Number.isFinite(amountNum) && amountNum > 0 ? amountNum : 0;

    const preCheck = useSolonPreCheck(amountSafe, category);

    const verdict: SolonVerdictData = (() => {
        if (!preCheck.shouldFlag) {
            return {
                verdict: 'allow',
                reasoning: [
                    'Nothing in the recent activity is flagging this purchase as impulsive.',
                    `${currencySymbol}${amountSafe.toFixed(2)} on ${category.toLowerCase()} fits within what you can safely spend today.`,
                ],
                alternatives: [
                    'Still worth a 10-minute pause if it\'s a want, not a need.',
                ],
            };
        }
        // Map severity → verdict. caution=reconsider, warn/critical=reject.
        const verdictTier: SolonVerdictData['verdict'] =
            preCheck.severity === 'critical' ? 'reject'
            : preCheck.severity === 'warn' ? 'reject'
            : 'reconsider';

        return {
            verdict: verdictTier,
            reasoning: [preCheck.reason].filter(Boolean),
            alternatives: [
                'Sleep on it for 24 hours and see if you still want it tomorrow.',
                `Check whether this is a need vs a nice-to-have — write the answer down.`,
                'If it\'s a need, can you defer it to your next pay cycle?',
            ],
        };
    })();

    const reset = () => {
        setItem('');
        setAmountStr('');
        setCategory('Shopping');
        setShowResult(false);
    };

    const handleClose = () => {
        reset();
        onClose();
    };

    const handleAsk = async () => {
        Keyboard.dismiss();
        if (amountSafe <= 0) return;
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        setShowResult(true);
    };

    // Hand off to Solon's *text* chat, not Atlas — this is Solon's verdict, and
    // the user asked to keep talking about it. The payload carries the verdict so
    // the chat can't contradict the card they're looking at (lib/solon/impulseSeed).
    const handleDiscuss = () => {
        const payload = encodeImpulseHandoff({
            kind: 'pre_spend',
            item,
            amount: amountSafe,
            category,
            verdict: verdict.verdict,
            reason: preCheck.reason || '',
            currencySymbol,
        });
        try { Analytics.solonTextTapped({ source: 'verdict_card', seeded: true }); } catch { /* best-effort */ }
        handleClose();
        router.push(`/assistant/solon?solonImpulse=${payload}` as never);
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={handleClose}
        >
            <View style={styles.container}>
                <View style={styles.header}>
                    <View style={styles.headerIconWrap}>
                        <Scale size={18} color={C.emerald} />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.eyebrow}>SOLON</Text>
                        <Text style={styles.title}>Impulsive purchase?</Text>
                    </View>
                    <Pressable onPress={handleClose} hitSlop={12} accessibilityLabel="Close" accessibilityRole="button">
                        <X size={22} color={C.muted} />
                    </Pressable>
                </View>

                <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
                        {!showResult ? (
                            <>
                                <Text style={styles.subtitle}>
                                    Tell Solon what you're about to buy — it'll pause-check it against
                                    your spending today and recent patterns. No purchase made; just a
                                    sanity check.
                                </Text>

                                <Text style={styles.label}>What are you buying?</Text>
                                <TextInput
                                    style={styles.input}
                                    value={item}
                                    onChangeText={setItem}
                                    placeholder="e.g., AirPods, new jacket"
                                    placeholderTextColor="#6B7280"
                                    maxLength={80}
                                />

                                <Text style={styles.label}>How much?</Text>
                                <View style={styles.amountRow}>
                                    <Text style={styles.amountPrefix}>{currencySymbol}</Text>
                                    <TextInput
                                        style={[styles.input, styles.amountInput]}
                                        value={amountStr}
                                        onChangeText={setAmountStr}
                                        placeholder="0.00"
                                        placeholderTextColor="#6B7280"
                                        keyboardType="decimal-pad"
                                        returnKeyType="done"
                                    />
                                </View>

                                <Text style={styles.label}>Category</Text>
                                <View style={styles.categoryGrid}>
                                    {CATEGORIES.map((cat) => {
                                        const active = category === cat.name;
                                        return (
                                            <Pressable
                                                key={cat.name}
                                                onPress={() => setCategory(cat.name)}
                                                style={[styles.categoryChip, active && styles.categoryChipActive]}
                                            >
                                                <Text style={[styles.categoryChipText, active && styles.categoryChipTextActive]}>
                                                    {cat.emoji} {cat.name}
                                                </Text>
                                            </Pressable>
                                        );
                                    })}
                                </View>

                                <Pressable
                                    style={[styles.primaryBtn, amountSafe <= 0 && styles.primaryBtnDisabled]}
                                    onPress={handleAsk}
                                    disabled={amountSafe <= 0 || preCheck.loading}
                                    accessibilityRole="button"
                                    accessibilityLabel="Ask Solon about this purchase"
                                >
                                    <Text style={styles.primaryBtnText}>
                                        {preCheck.loading ? 'Thinking…' : 'Ask Solon'}
                                    </Text>
                                </Pressable>
                            </>
                        ) : (
                            <>
                                <Text style={styles.resultLead}>
                                    {item
                                        ? `${currencySymbol}${amountSafe.toFixed(2)} on ${item} (${category.toLowerCase()})`
                                        : `${currencySymbol}${amountSafe.toFixed(2)} on ${category.toLowerCase()}`}
                                </Text>
                                <SolonVerdictCard
                                    verdict_data={verdict}
                                    onPrimaryAction={handleClose}
                                    primaryActionLabel="Got it"
                                    onDiscuss={handleDiscuss}
                                />
                                <Pressable
                                    style={styles.secondaryBtn}
                                    onPress={() => setShowResult(false)}
                                    accessibilityRole="button"
                                    accessibilityLabel="Ask about a different purchase"
                                >
                                    <Text style={styles.secondaryBtnText}>Ask about something else</Text>
                                </Pressable>
                            </>
                        )}
                    </ScrollView>
                </KeyboardAvoidingView>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: C.border,
    },
    headerIconWrap: {
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        alignItems: 'center', justifyContent: 'center',
    },
    eyebrow: {
        color: C.emerald, fontSize: 11, fontWeight: '700',
        fontFamily: 'Inter_700Bold', letterSpacing: 1,
    },
    title: {
        color: C.text, fontSize: 19, fontWeight: '700',
        fontFamily: 'Inter_700Bold', marginTop: 2,
    },
    body: { padding: 16, paddingBottom: 48, gap: 12 },
    subtitle: { color: C.muted, fontSize: 13, lineHeight: 19, marginBottom: 6 },
    label: { color: C.text, fontSize: 13, fontWeight: '600', marginTop: 8 },
    input: {
        backgroundColor: C.surface, color: C.text, borderRadius: 10,
        paddingHorizontal: 12, paddingVertical: 12, fontSize: 15,
        borderWidth: 1, borderColor: C.border, marginTop: 4,
    },
    amountRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    amountPrefix: { color: C.emerald, fontSize: 18, fontWeight: '700' },
    amountInput: { flex: 1, marginTop: 0 },
    categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    categoryChip: {
        paddingHorizontal: 12, paddingVertical: 8,
        borderRadius: 18, backgroundColor: C.surface,
        borderWidth: 1, borderColor: C.border,
    },
    categoryChipActive: { backgroundColor: '#10B98115', borderColor: C.emerald },
    categoryChipText: { color: C.muted, fontSize: 12, fontWeight: '500' },
    categoryChipTextActive: { color: C.emerald, fontWeight: '600' },
    primaryBtn: {
        backgroundColor: C.emerald, padding: 16, borderRadius: 12,
        alignItems: 'center', marginTop: 20,
    },
    primaryBtnDisabled: { opacity: 0.5 },
    primaryBtnText: { color: '#0B1220', fontSize: 15, fontWeight: '700' },
    secondaryBtn: {
        padding: 14, borderRadius: 12, alignItems: 'center', marginTop: 8,
        borderWidth: 1, borderColor: C.border,
    },
    secondaryBtnText: { color: C.text, fontSize: 14, fontWeight: '600' },
    resultLead: { color: C.muted, fontSize: 13, marginBottom: 8 },
});
