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

const COPY: Record<Shortcut, { label: string; intentName: string; suggestedName: string; phrase: string; detail: string }> = {
    expense: {
        label: 'Log spending', intentName: 'Log Spoken Expense', suggestedName: 'Log that',
        phrase: '“Hey Siri, Stash it.”',
        detail: 'Wait for “What did you spend?”, then say it naturally: “I just spent £15 at Tesco.” Stash saves one purchase for today and deducts it from your manual wallet.',
    },
    subscription: {
        label: 'Add subscription', intentName: 'Quick Subscription', suggestedName: 'Add subscription',
        phrase: 'Hey Siri, add subscription in Stash AI',
        detail: 'Opens the form to track a recurring charge or a free trial.',
    },
    'next-subscription': {
        label: 'Next subscription', intentName: 'Next Subscription', suggestedName: 'When is my next subscription',
        phrase: 'Hey Siri, when is my next subscription in Stash AI',
        detail: 'Siri reads your next tracked subscription, its amount, and when it is due.',
    },
    'call-solon': {
        label: 'Call Solon', intentName: 'Call Solon', suggestedName: 'Call Solon',
        phrase: 'Hey Siri, call Solon in Stash AI',
        detail: 'Opens your Solon voice call with your selected voice. You can also say “Call an African mom in Stash AI” or “Call an African mum in Stash AI”. Your usual call access and microphone permission apply.',
    },
    'safe-to-spend': {
        label: 'Safe to spend', intentName: 'Daily Safe to Spend', suggestedName: 'What is my daily safe to spend',
        phrase: 'Hey Siri, what’s my daily safe to spend in Stash AI',
        detail: 'Siri reads what you have left today, after today’s spending. You can also ask “How much do I have left in my daily safe to spend in Stash AI?”',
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
                        <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Close">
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
                        {active === 'expense' && <>
                            <Text style={styles.detail}>No command to remember: tap Speak an expense below, then say the amount and shop. Or put “Speak an Expense” on your Action button or Home Screen.</Text>
                            <Text style={styles.tipBody}>Siri needs to choose Stash before hearing the purchase. Saying “£15 at Tesco” to Siri first can send it to the wrong app. If “Stash it” is not recognised, try “Log expense in Stash AI” and wait for the question.</Text>
                        </>}
                        <Text style={styles.detail}>Stash opens to handle your request. Sign in and unlock it if asked. A connection is needed to save or refresh your figures.</Text>
                        <Disclosure title={active === 'expense' ? 'Action button, Home Screen, or your own Siri phrase' : 'Use your own Siri phrase'} expanded={expanded} onExpandedChange={setExpanded}>
                            {active === 'expense' && <>
                                <Text style={styles.tipTitle}>Action button</Text>
                                <Text style={styles.detail}>In iPhone Settings → Action Button, choose Shortcut → Stash AI → Speak an Expense. Hold the Action button, wait for Listening, then say your purchase. Your iPhone must support the Action button.</Text>
                                <Text style={styles.tipTitle}>Home Screen</Text>
                                <Text style={styles.detail}>In Shortcuts, create a shortcut with Stash AI → Speak an Expense. Open its details and choose Add to Home Screen.</Text>
                                <Text style={styles.tipTitle}>A personal Siri phrase</Text>
                            </>}
                            <Step n={1} text={'Open Shortcuts, tap +, and search for Stash AI.'} />
                            <Step n={2} text={`Add “${copy.intentName}”${active === 'expense' ? ' and set Expense to Ask Each Time' : ''}.`} />
                            <Step n={3} text={`Name the shortcut “${copy.suggestedName}”. Then say “Hey Siri, ${copy.suggestedName.toLowerCase()}”.`} />
                            {active === 'call-solon' && <Text style={styles.tipBody}>For “Hey Siri, call an African mom”, create another shortcut with the same “Call Solon” action and name it “Call an African mom”. You can use “mum” in the name instead.</Text>}
                            {active === 'expense' && <Text style={styles.tipBody}>Say “Log that”, wait for Siri’s question, then describe the purchase. Each completed run logs a new purchase; check Activity before repeating an unconfirmed request.</Text>}
                            <Text style={styles.tipBody}>Siri recognises phrases differently across iOS versions and languages. A named shortcut gives you a short phrase without saying the app name.</Text>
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
                        <Text style={styles.doneBtnText}>{active === 'expense' ? 'Speak an expense' : 'Got it'}</Text>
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
