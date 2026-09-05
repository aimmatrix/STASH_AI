// app/summer/join.tsx
//
// Rules & consent — the trust pitch from the approved design. Each rule is an
// anti-cheat measure worded as a feature; "Accept & continue" stamps
// tos_accepted_at via the solo-join INSERT and returns to the hub.

import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, border, radius, surface, text } from '../../constants/designTokens';
import { isSummerChallengeEnabled } from '../../lib/featureFlags';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';
import { joinSummerSolo } from '../../lib/summerChallenge';
import FeatureUnavailable from '../../components/FeatureUnavailable';
import { isFeatureAvailable } from '../../lib/featureGates';

const t = translateUiString;

const RULES: { icon: string; title: string; body: string }[] = [
    {
        icon: '📷',
        title: 'In-app camera only',
        body: 'No gallery uploads. What you shoot here is your proof.',
    },
    {
        icon: '📍',
        title: 'Location at capture only',
        body: 'We check where the photo was taken — we never track you between shots.',
    },
    {
        icon: '✨',
        title: 'AI scores each photo',
        body: 'Confidence score = your points. 3 redos a day, keep your best.',
    },
    {
        icon: '🔒',
        title: 'Your budget is private',
        body: "It's spun from your Safe to Spend. Squadmates only ever see points.",
    },
    {
        icon: '🚫',
        title: 'Cheating loses the week',
        body: 'Flagged photos get human review. Fakes forfeit points and prizes.',
    },
];

function SummerJoinScreenInner() {
    const [joining, setJoining] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const onAccept = useCallback(async () => {
        setJoining(true);
        setErrorMsg(null);
        try {
            await joinSummerSolo();
            // Deep-link entry has an empty stack — back() would no-op and strand
            // the screen; safeGoBack always lands somewhere.
            safeGoBack('/summer');
        } catch (e) {
            setErrorMsg(e instanceof Error ? e.message : String(e));
        } finally {
            setJoining(false);
        }
    }, []);

    if (!isSummerChallengeEnabled()) {
        return (
            <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
                <View style={styles.centerFill}>
                    <Text style={styles.shellText}>{t('Coming soon.')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <View style={styles.headerRow}>
                <Pressable onPress={() => safeGoBack('/summer')} style={styles.backBtn} hitSlop={10} accessibilityLabel="Back">
                    <Text style={styles.backGlyph}>‹</Text>
                </Pressable>
                <Text style={styles.headerTitle}>{t('How it works')}</Text>
                <View style={{ width: 34 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.card}>
                    {RULES.map((rule, i) => (
                        <View key={rule.title} style={[styles.rule, i > 0 && styles.ruleBorder]}>
                            <View style={styles.ruleIcon}><Text style={{ fontSize: 14 }}>{rule.icon}</Text></View>
                            <View style={styles.ruleBody}>
                                <Text style={styles.ruleTitle}>{t(rule.title)}</Text>
                                <Text style={styles.ruleText}>{t(rule.body)}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            </ScrollView>

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
            <View style={styles.footer}>
                <Pressable onPress={onAccept} disabled={joining} style={[styles.btnFill, joining && styles.btnDisabled]}>
                    <Text style={styles.btnFillLabel}>{joining ? t('Joining…') : t('Accept & continue')}</Text>
                </Pressable>
                <Text style={styles.legalMeta}>
                    {t('By continuing you accept the Challenge T&Cs.')}{'\n'}
                    {t('Prizes paid by bank transfer after winner review.')}
                </Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen, paddingHorizontal: 18 },
    centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    shellText: { color: text.secondary, fontSize: 15 },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, marginBottom: 12 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    backGlyph: { color: text.secondary, fontSize: 20, marginTop: -2 },
    headerTitle: { color: text.primary, fontSize: 15, fontWeight: '700' },
    scroll: { paddingBottom: 16 },
    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.control + 2, paddingHorizontal: 12, paddingVertical: 4,
    },
    rule: { flexDirection: 'row', gap: 10, paddingVertical: 11 },
    ruleBorder: { borderTopWidth: 1, borderTopColor: border.divider },
    ruleIcon: {
        width: 30, height: 30, borderRadius: 10, backgroundColor: accent.washStrong,
        alignItems: 'center', justifyContent: 'center',
    },
    ruleBody: { flex: 1 },
    ruleTitle: { color: text.primary, fontSize: 13, fontWeight: '600' },
    ruleText: { color: text.secondary, fontSize: 11.5, lineHeight: 16, marginTop: 1 },
    footer: { paddingBottom: 8 },
    btnFill: {
        height: 48, borderRadius: radius.control, backgroundColor: accent.base,
        alignItems: 'center', justifyContent: 'center',
    },
    btnDisabled: { opacity: 0.5 },
    btnFillLabel: { color: accent.onAccent, fontSize: 15, fontWeight: '600' },
    legalMeta: { color: text.weekday, fontSize: 10, textAlign: 'center', marginTop: 12, lineHeight: 15 },
    errorText: { color: '#ef4444', fontSize: 12, textAlign: 'center', marginBottom: 8 },
});


export default function SummerJoinScreen() {
    if (!isFeatureAvailable('summerChallenge')) return <FeatureUnavailable />;
    return <SummerJoinScreenInner />;
}
