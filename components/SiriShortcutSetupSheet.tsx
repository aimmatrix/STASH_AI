import { Mic, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';

type Shortcut = 'expense' | 'subscription';

type Props = {
    visible: boolean;
    onClose: () => void;
    initialShortcut?: Shortcut;
};

const COPY: Record<Shortcut, { label: string; intentName: string; suggestedName: string; phrase: string }> = {
    expense: {
        label: 'Quick Expense',
        intentName: 'Quick Expense',
        suggestedName: 'Log expense',
        phrase: 'Hey Siri, log expense',
    },
    subscription: {
        label: 'Quick Subscription',
        intentName: 'Quick Subscription',
        suggestedName: 'Add subscription',
        phrase: 'Hey Siri, add subscription',
    },
};

export function SiriShortcutSetupSheet({ visible, onClose, initialShortcut = 'expense' }: Props) {
    const [active, setActive] = useState<Shortcut>(initialShortcut);

    if (Platform.OS !== 'ios') return null;

    const copy = COPY[active];

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <Pressable style={() => styles.backdropPress} /* no press-dim: this is a modal backdrop/scrim, dimming it on tap looks wrong */ onPress={onClose} />
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <View style={styles.headerIcon}>
                            <Mic size={20} color="#10B981" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.title}>Set up a Siri Shortcut</Text>
                            <Text style={styles.subtitle}>Log things hands-free in 30 seconds.</Text>
                        </View>
                        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
                            <X size={20} color="rgba(0,0,0,0.5)" />
                        </Pressable>
                    </View>

                    <View style={styles.tabRow}>
                        <Pressable
                            onPress={() => setActive('expense')}
                            style={[styles.tab, active === 'expense' && styles.tabActive]}
                            accessibilityRole="button"
                            accessibilityLabel="Quick Expense shortcut"
                        >
                            <Text style={[styles.tabText, active === 'expense' && styles.tabTextActive]}>
                                Quick Expense
                            </Text>
                        </Pressable>
                        <Pressable
                            onPress={() => setActive('subscription')}
                            style={[styles.tab, active === 'subscription' && styles.tabActive]}
                            accessibilityRole="button"
                            accessibilityLabel="Quick Subscription shortcut"
                        >
                            <Text style={[styles.tabText, active === 'subscription' && styles.tabTextActive]}>
                                Quick Subscription
                            </Text>
                        </Pressable>
                    </View>

                    <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 16 }}>
                        <Step n={1} text={'Open the iPhone "Shortcuts" app.'} />
                        <Step n={2} text={'Tap the + button to create a new shortcut.'} />
                        <Step n={3} text={`Search for "Stash AI" and tap "${copy.intentName}".`} />
                        <Step
                            n={4}
                            text={`Tap the shortcut name at the top and rename it to something like "${copy.suggestedName}".`}
                        />
                        <Step
                            n={5}
                            text={`Done. Now say "${copy.phrase}" any time — even when the app is closed.`}
                        />

                        <View style={styles.tipBox}>
                            <Text style={styles.tipTitle}>Power-user tip</Text>
                            <Text style={styles.tipBody}>
                                You can also trigger this from any deep link:{' '}
                                <Text style={styles.code}>
                                    stashai://{active === 'expense' ? 'quick-expense' : 'quick-subscription'}
                                </Text>
                            </Text>
                        </View>
                    </ScrollView>

                    <Pressable onPress={onClose} style={styles.doneBtn} accessibilityRole="button">
                        <Text style={styles.doneBtnText}>Got it</Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

function Step({ n, text }: { n: number; text: string }) {
    return (
        <View style={styles.step}>
            <View style={styles.stepNum}>
                <Text style={styles.stepNumText}>{n}</Text>
            </View>
            <Text style={styles.stepText}>{text}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'flex-end',
    },
    backdropPress: {
        ...StyleSheet.absoluteFillObject,
    },
    sheet: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 28,
        maxHeight: '85%',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 16,
    },
    headerIcon: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: '#10B98115',
        alignItems: 'center',
        justifyContent: 'center',
    },
    title: {
        fontSize: 17,
        fontWeight: '700',
        color: '#0F172A',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 13,
        color: '#64748B',
        marginTop: 2,
        fontFamily: 'Inter_400Regular',
    },
    tabRow: {
        flexDirection: 'row',
        backgroundColor: '#F1F5F9',
        borderRadius: 10,
        padding: 4,
        marginBottom: 16,
    },
    tab: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 7,
        alignItems: 'center',
    },
    tabActive: {
        backgroundColor: '#FFFFFF',
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 1 },
        elevation: 1,
    },
    tabText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#64748B',
        fontFamily: 'Inter_500Medium',
    },
    tabTextActive: {
        color: '#0F172A',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    body: {
        maxHeight: 340,
    },
    step: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        marginBottom: 12,
    },
    stepNum: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#10B98115',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
    },
    stepNumText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    stepText: {
        flex: 1,
        fontSize: 14,
        color: '#0F172A',
        lineHeight: 20,
        fontFamily: 'Inter_400Regular',
    },
    tipBox: {
        marginTop: 12,
        padding: 12,
        backgroundColor: '#F8FAFC',
        borderRadius: 10,
        borderColor: '#E2E8F0',
        borderWidth: 1,
    },
    tipTitle: {
        fontSize: 12,
        fontWeight: '700',
        color: '#475569',
        marginBottom: 4,
        fontFamily: 'Inter_700Bold',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    tipBody: {
        fontSize: 12,
        color: '#475569',
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    code: {
        fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
        fontSize: 11,
        color: '#0F172A',
    },
    doneBtn: {
        marginTop: 12,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    doneBtnText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
