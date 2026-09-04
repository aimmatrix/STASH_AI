// app/giveaway/terms.tsx
//
// The giveaway's significant conditions, in the app (docs/GIVEAWAY_BTS_2026.md,
// launch runbook step 5). UK promotions must make these available before
// entry, and the consent line on the entry card / hub only counts as consent
// if the terms are one tap away — so they live here rather than only on the
// marketing site. The full legal terms + privacy policy link out.
//
// Copy is plain, one condition per line, and translated with the rest of the
// giveaway strings (constants/i18n/giveawayStrings.ts).

import { useRouter } from 'expo-router';
import React from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { accent, border, radius, surface, text } from '../../constants/designTokens';
import { LEGAL_URLS } from '../../constants/Legal';
import { translateUiString } from '../../lib/i18n/translationStore';
import { safeGoBack } from '../../lib/navigation';

const t = translateUiString;

/** Source-keyed i18n: one literal per line, never a template. */
function termLines(): string[] {
    return [
        t("Open to Stash AI users in the UK aged 16 or over. Entrants aged 16–17 need a parent or guardian's consent to claim the prize."),
        t('Runs from 5 September 2026 until 12am UK time on 1 October 2026. Entry and points close when the window closes.'),
        t('Prize: one MacBook Neo in the colour you picked, subject to availability. No cash alternative.'),
        t('Winner: a random draw where every point is one ticket. The draw seed is published so the result can be checked by anyone.'),
        t('Points: +2 for entering, +1 per day you log a spend, one-time setup quests, streak bonuses, and +1 for each of a referred friend\'s first 5 logged days, capped at 50.'),
        t('One entry per person and one prize per household. Duplicate, automated or fake accounts and their referral points are removed from the draw without notice.'),
        t('The winner is contacted in the app and by email, must confirm identity and age, and has 14 days to respond before a new winner is drawn.'),
        t('Promoter: STASH AI LTD, company 17428170. Not sponsored, endorsed or administered by Apple.'),
    ];
}

export default function GiveawayTermsScreen() {
    const router = useRouter();
    const lines = termLines();

    return (
        <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                <View style={styles.headerRow}>
                    <Pressable
                        onPress={() => (router.canGoBack() ? router.back() : safeGoBack('/giveaway'))}
                        style={styles.backBtn}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={t('Back')}
                    >
                        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                            <Path d="M15 5l-7 7 7 7" stroke={text.secondary} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                    </Pressable>
                    <Text style={styles.headerTitle} numberOfLines={1}>{t('Giveaway terms')}</Text>
                    <View style={styles.headerSpacer} />
                </View>

                <View style={styles.card}>
                    {lines.map((line, i) => (
                        <View key={i} style={[styles.row, i < lines.length - 1 && styles.rowRule]}>
                            <View style={styles.dot} />
                            <Text style={styles.line}>{line}</Text>
                        </View>
                    ))}
                </View>

                <Pressable
                    onPress={() => { void Linking.openURL(LEGAL_URLS.terms); }}
                    style={styles.linkBtn}
                    accessibilityRole="link"
                    testID="giveaway-terms-full"
                >
                    <Text style={styles.linkLabel}>{t('Full terms and privacy policy')}</Text>
                </Pressable>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: surface.screen },
    scroll: { paddingHorizontal: 20, paddingBottom: 40 },
    headerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, marginBottom: 8 },
    backBtn: {
        width: 34, height: 34, borderRadius: 10, backgroundColor: surface.subtle,
        alignItems: 'center', justifyContent: 'center',
    },
    headerTitle: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: text.primary },
    headerSpacer: { width: 36 },
    card: {
        backgroundColor: surface.card, borderWidth: 1, borderColor: border.hairline,
        borderRadius: radius.panel, paddingHorizontal: 16, paddingVertical: 4,
    },
    row: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12, gap: 10 },
    rowRule: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border.hairline },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: accent.light, marginTop: 7 },
    line: { flex: 1, fontSize: 14, lineHeight: 20, color: text.secondary },
    linkBtn: { alignSelf: 'center', marginTop: 18, paddingVertical: 10, paddingHorizontal: 14 },
    linkLabel: { fontSize: 14, fontWeight: '600', color: accent.light, textDecorationLine: 'underline' },
});
