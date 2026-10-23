// Frequently asked questions — pushed from the Profile index. Renders
// FAQ_SECTIONS (constants/faqContent.ts) as expandable rows in the profile's
// ledger card vocabulary (see app/profile/referrals.tsx).
import { Stack } from 'expo-router';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, LayoutAnimation, Platform, ScrollView, StyleSheet, UIManager, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { LEGAL_URLS } from '../../constants/Legal';
import { FAQ_ACCESS_PILOT_ANSWERS, FAQ_SECTIONS } from '../../constants/faqContent';
import { useAccess } from '../../context/accessValue';
import { isPilotPhase } from '../../lib/access/accessPolicy';
import { translateUiString } from '../../lib/i18n/translationStore';
import { HOME_ROUTE, safeGoBack } from '../../lib/navigation';
import { Analytics } from '../../lib/analytics';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const C = {
    screen: '#111827',
    card: '#1F2937',
    divider: '#374151',
    text: '#F9FAFB',
    label: '#9CA3AF',
    accent: '#10B981',
    note: '#94A3B8',
} as const;

function keyFor(sectionIndex: number, entryIndex: number): string {
    return `${sectionIndex}-${entryIndex}`;
}

export default function FaqScreen() {
    const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
    // Seven-day access pilot members read the answers that match their terms.
    const { phase } = useAccess();
    const pilotMember = isPilotPhase(phase) || phase === 'subscribed';

    useEffect(() => { Analytics.faqOpened(); }, []);

    // `question` is the English source string — the stable key across all 7
    // languages, so the counts stay comparable however the reader has the app set.
    const toggle = (key: string, question: string) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setOpenKeys((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else {
                next.add(key);
                Analytics.faqQuestionOpened({ question });
            }
            return next;
        });
    };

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
                <Text style={styles.headerTitle}>{translateUiString('Frequently asked questions')}</Text>
                <View style={{ width: 44 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {FAQ_SECTIONS.map((section, sectionIndex) => (
                    <View key={section.title}>
                        <Text style={styles.sectionTitle}>{translateUiString(section.title)}</Text>
                        <View style={styles.card}>
                            {section.entries.map((entry, entryIndex) => {
                                const key = keyFor(sectionIndex, entryIndex);
                                const expanded = openKeys.has(key);
                                const isLast = entryIndex === section.entries.length - 1;
                                return (
                                    <View key={key} style={!isLast ? styles.rowDivider : null}>
                                        <Pressable
                                            style={styles.row}
                                            onPress={() => toggle(key, entry.q)}
                                            accessibilityRole="button"
                                            accessibilityState={{ expanded }}
                                        >
                                            <Text style={styles.question}>{translateUiString(entry.q)}</Text>
                                            {expanded ? (
                                                <ChevronUp size={20} color={C.label} />
                                            ) : (
                                                <ChevronDown size={20} color={C.label} />
                                            )}
                                        </Pressable>
                                        {expanded ? (
                                            <Text style={styles.answer}>{translateUiString((pilotMember && FAQ_ACCESS_PILOT_ANSWERS[entry.q]) || entry.a)}</Text>
                                        ) : null}
                                    </View>
                                );
                            })}
                        </View>
                    </View>
                ))}

                <View style={styles.footer}>
                    <Text style={styles.footerNote}>{translateUiString('Still stuck?')}</Text>
                    <Pressable
                        onPress={() => Linking.openURL(LEGAL_URLS.support)}
                        accessibilityRole="link"
                        accessibilityLabel={translateUiString('Email support')}
                    >
                        <Text style={styles.footerLink}>{translateUiString('Email support')}</Text>
                    </Pressable>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: C.screen },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 44 },
    backBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 17, color: C.text, fontFamily: 'Inter_600SemiBold' },
    content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 },
    sectionTitle: { fontSize: 13, color: C.label, fontFamily: 'Inter_600SemiBold', marginTop: 28, marginBottom: 8, marginLeft: 4 },
    card: { backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 16 },
    rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.divider },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, paddingVertical: 14 },
    question: { flex: 1, fontSize: 15, color: C.text, fontFamily: 'Inter_600SemiBold' },
    answer: { fontSize: 14, lineHeight: 20, color: C.label, fontFamily: 'Inter_400Regular', paddingBottom: 16 },
    footer: { alignItems: 'center', marginTop: 32, gap: 4 },
    footerNote: { fontSize: 14, color: C.note, fontFamily: 'Inter_400Regular' },
    footerLink: { fontSize: 14, color: C.accent, fontFamily: 'Inter_600SemiBold' },
});
