/** @jsxImportSource stash-keep-colours */ // already written light
import { Mic, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Linking, Modal, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useRouter } from 'expo-router';
import { Disclosure } from './ui/Disclosure';

type Shortcut = 'expense' | 'subscription' | 'next-subscription' | 'call-solon' | 'safe-to-spend';

type Props = {
    visible: boolean;
    onClose: () => void;
    initialShortcut?: Shortcut;
};

// Static strings throughout: the app translates by exact source text, so an
// interpolated sentence could never be translated.
const COPY: Record<Shortcut, { label: string; phrase: string; detail: string; steps: string[] }> = {
    expense: {
        label: 'Log spending',
        phrase: '“Hey Siri, Stash it.”',
        detail: 'Stash opens listening. Say what you spent, then pause. It’s saved to your manual wallet.',
        steps: [
            'Open Shortcuts, tap +, and add Stash AI → Speak an Expense.',
            'Name the shortcut “I just spent”.',
            'Say “Hey Siri, I just spent”, pause, then say the purchase.',
        ],
    },
    subscription: {
        label: 'Add subscription',
        phrase: '“Hey Siri, add subscription in Stash AI.”',
        detail: 'Opens the form to track a recurring charge or a free trial.',
        steps: [
            'Open Shortcuts, tap +, and add Stash AI → Quick Subscription.',
            'Name the shortcut “Add subscription”.',
            'Say “Hey Siri, add subscription”.',
        ],
    },
    'next-subscription': {
        label: 'Next subscription',
        phrase: '“Hey Siri, when is my next subscription in Stash AI?”',
        detail: 'Siri reads your next tracked subscription, its amount, and when it is due.',
        steps: [
            'Open Shortcuts, tap +, and add Stash AI → Next Subscription.',
            'Name the shortcut “When is my next subscription”.',
            'Say “Hey Siri, when is my next subscription”.',
        ],
    },
    'call-solon': {
        label: 'Call Solon',
        phrase: '“Hey Siri, call Solon in Stash AI.”',
        detail: 'Opens your Solon voice call with your selected voice. “Call an African mom in Stash AI” works too. Your usual call access applies.',
        steps: [
            'Open Shortcuts, tap +, and add Stash AI → Call Solon.',
            'Name the shortcut “Call Solon”, or “Call an African mom”.',
            'Say “Hey Siri, call Solon”.',
        ],
    },
    'safe-to-spend': {
        label: 'Safe to spend',
        phrase: '“Hey Siri, what’s my weekly safe to spend in Stash AI?”',
        detail: 'Siri reads what you have left to spend this week, and about what that is a day.',
        steps: [
            'Open Shortcuts, tap +, and add Stash AI → Weekly Safe to Spend.',
            'Name the shortcut “What is my weekly safe to spend”.',
            'Say “Hey Siri, what is my weekly safe to spend”.',
        ],
    },
};

export function SiriShortcutSetupSheet({ visible, onClose, initialShortcut = 'expense' }: Props) {
    const router = useRouter();
    const [active, setActive] = useState<Shortcut>(initialShortcut);
    const [shortcutsError, setShortcutsError] = useState(false);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        if (visible) { setActive(initialShortcut); setShortcutsError(false); setExpanded(false); }
    }, [visible, initialShortcut]);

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
                            <Text style={styles.subtitle}>Log spending, check your money, or call Solon.</Text>
                        </View>
                        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                            <X size={20} color="rgba(0,0,0,0.5)" />
                        </Pressable>
                    </View>

                    <View style={styles.tabRow}>
                        {(Object.keys(COPY) as Shortcut[]).map(shortcut => (
                            <Pressable key={shortcut} onPress={() => { setActive(shortcut); setExpanded(false); setShortcutsError(false); }}
                                style={[styles.tab, active === shortcut && styles.tabActive]}
                                accessibilityRole="button" accessibilityState={{ selected: active === shortcut }}>
                                <Text style={[styles.tabText, active === shortcut && styles.tabTextActive]}>{COPY[shortcut].label}</Text>
                            </Pressable>
                        ))}
                    </View>

                    <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 16 }}>
                        <Text style={styles.phrase}>{copy.phrase}</Text>
                        <Text style={styles.detail}>{copy.detail}</Text>
                        {active === 'expense' && <Text style={styles.tipBody}>Say “Stash it” first. Siri can’t send a purchase to Stash until it hears “Stash”, so “I spent £15 at Tesco” on its own goes elsewhere.</Text>}
                        <Disclosure title={active === 'expense' ? 'Action button, Back Tap, or your own phrase' : 'Use your own Siri phrase'} expanded={expanded} onExpandedChange={setExpanded}>
                            {active === 'expense' && <>
                                <Text style={styles.tipTitle}>Action button</Text>
                                <Text style={styles.detail}>Settings → Action Button → Shortcut → Stash AI → Speak an Expense. Press it, then say the purchase.</Text>
                                <Text style={styles.tipTitle}>Any iPhone: Back Tap</Text>
                                <Text style={styles.detail}>Make the shortcut below, then choose it in Settings → Accessibility → Touch → Back Tap.</Text>
                                <Text style={styles.tipTitle}>Your own phrase</Text>
                            </>}
                            {copy.steps.map((step, index) => <Step key={step} n={index + 1} text={step} />)}
                            <Pressable accessibilityRole="button" style={styles.shortcutsBtn} onPress={async () => {
                                setShortcutsError(false);
                                try { await Linking.openURL('shortcuts://'); }
                                catch { setShortcutsError(true); }
                            }}>
                                <Text style={styles.shortcutsBtnText}>Open Shortcuts</Text>
                            </Pressable>
                            {shortcutsError && <Text style={styles.tipBody} accessibilityRole="alert">Could not open Shortcuts. Open the Shortcuts app from your Home Screen, or install it from the App Store.</Text>}
                        </Disclosure>
                    </ScrollView>

                    <Pressable onPress={() => { onClose(); if (active === 'expense') router.push('/voice-expense'); }} style={styles.doneBtn} accessibilityRole="button">
                        <Text style={styles.doneBtnText}>{active === 'expense' ? 'Try it now' : 'Got it'}</Text>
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
    phrase: { fontSize: 18, fontWeight: '600', color: '#0F172A', lineHeight: 26, marginBottom: 12 },
    detail: { fontSize: 14, color: '#475569', lineHeight: 21, marginBottom: 12 },
    tabRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        backgroundColor: '#F1F5F9',
        borderRadius: 10,
        padding: 4,
        marginBottom: 16,
    },
    tab: {
        paddingHorizontal: 10,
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
    shortcutsBtn: { paddingVertical: 12, marginTop: 8, alignItems: 'center', borderRadius: 10, backgroundColor: '#E2E8F0' },
    shortcutsBtnText: { color: '#0F172A', fontWeight: '600', fontSize: 14 },
    doneBtnText: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});
