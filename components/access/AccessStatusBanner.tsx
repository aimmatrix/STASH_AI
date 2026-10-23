/**
 * The free-Pro status on Home (BUILD-BRIEF §3 and §8 S06; ACCEPTANCE U04;
 * DECISIONS D15/D16).
 *
 * Near the top, in the existing Pro banner's place and visual language
 * (components/PromoBanner.tsx), and never a stack of promotions:
 *   eligible / not started  one green card (only if the automatic start on
 *                           arrival failed), "Start my free Pro"
 *   active                  one quiet line, "Pro access until …" (does not
 *                           compete with the money task below it). No price.
 *   ending soon (last 3 d)  amber, the exact end and the real price from the
 *                           store, "Keep Pro"; "See my recap" once it is open
 *   expired                 amber, "No payment was taken", "Subscribe"
 * Renders nothing outside the pilot, for subscribers, and while the state is
 * still being read (no flash of a paywall at a payer).
 */
import { router, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAccessOffer } from '../../hooks/useAccessOffer';
import { accessTermsCopy } from '../../lib/access/accessOffer';
import { formatAccessEndShort, grantDays, isAccessRecapOpen } from '../../lib/access/accessPolicy';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const AMBER = '#F59E0B';

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

export function AccessStatusBanner() {
    const access = useAccess();
    const { phase, grant } = access;
    // The price is read from the store only once it may be shown (D16).
    const offer = useAccessOffer(access.state?.experiment ?? null, phase === 'ending_soon');

    if (phase === 'eligible' || phase === 'not_started') {
        const days = grantDays(null, access.state?.grantHours);
        return (
            <View style={[styles.banner, styles.green]} testID="access-banner-start">
                <View style={styles.textWrap}>
                    <Text style={[styles.title, { color: accent.light }]}>{fillTokens(t('{days} days of Stash Pro, free'), { '{days}': String(days) })}</Text>
                    <Text style={styles.body}>{t('Every Pro feature is yours. No card, nothing to pay.')}</Text>
                    <Pressable ph-label="access-banner.start" onPress={() => access.openStart('home_banner')} accessibilityRole="button"
                        accessibilityLabel={t('Start my free Pro')} style={[styles.cta, { backgroundColor: accent.base }]} testID="access-banner-start-cta">
                        <Text style={styles.ctaText}>{t('Start my free Pro')}</Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    if (phase === 'active' && grant) {
        const label = fillTokens(t('Pro access until {date}'), { '{date}': formatAccessEndShort(grant.endsAt, locale()) });
        return (
            <Pressable ph-label="access-banner.details" onPress={() => router.push('/access?source=home_banner' as Href)}
                accessibilityRole="button" accessibilityLabel={`${label}. ${t('Free Pro details')}`}
                style={styles.quietRow} testID="access-banner-active">
                <View style={styles.quietDot} />
                <Text style={styles.quietText} numberOfLines={2}>{label}</Text>
                <Text style={styles.quietLink}>{t('Details')}</Text>
                <ChevronRight size={16} color={ink.muted} />
            </Pressable>
        );
    }

    if (phase === 'ending_soon' && grant) {
        const recapOpen = isAccessRecapOpen(grant, access.serverNow());
        const terms = offer.status === 'ready' ? accessTermsCopy(offer.terms) : null;
        return (
            <View style={[styles.banner, styles.amber]} testID="access-banner-ending">
                <View style={styles.textWrap}>
                    <Text style={[styles.title, { color: AMBER }]}>
                        {fillTokens(t('Your free Pro ends {date}'), { '{date}': formatAccessEndShort(grant.endsAt, locale()) })}
                    </Text>
                    <Text style={styles.body} testID="access-banner-terms">
                        {terms
                            ? `${t('To keep Pro:')} ${fillTokens(t(terms.template), terms.vars)}`
                            : t('Nothing is charged unless you choose to subscribe.')}
                    </Text>
                    <View style={styles.ctaRow}>
                        <Pressable ph-label="access-banner.keep" onPress={() => router.push('/access?source=home_banner' as Href)}
                            accessibilityRole="button" accessibilityLabel={t('Keep Pro')} style={[styles.cta, { backgroundColor: AMBER }]}
                            testID="access-banner-keep">
                            <Text style={styles.ctaText}>{t('Keep Pro')}</Text>
                        </Pressable>
                        {recapOpen ? (
                            <Pressable ph-label="access-banner.recap" onPress={() => router.push('/access/recap' as Href)}
                                accessibilityRole="button" accessibilityLabel={t('See my recap')} style={styles.link} testID="access-banner-recap">
                                <Text style={[styles.linkText, { color: AMBER }]}>{t('See my recap')}</Text>
                            </Pressable>
                        ) : null}
                    </View>
                </View>
            </View>
        );
    }

    if (phase === 'expired') {
        // While the server is not requiring a membership (soft pilot / pause),
        // "Subscribe to keep using Stash" would not be true.
        const expiredCta = access.state?.enforcementEnabled ? t('Subscribe to keep using Stash') : t('Keep Pro');
        return (
            <View style={[styles.banner, styles.amber]} testID="access-banner-expired">
                <View style={styles.textWrap}>
                    <Text style={[styles.title, { color: AMBER }]}>{t('Your free Pro has ended')}</Text>
                    <Text style={styles.body}>{t('No payment was taken. Your records are still here.')}</Text>
                    <Pressable ph-label="access-banner.subscribe" onPress={() => router.push('/access?source=home_banner' as Href)}
                        accessibilityRole="button" accessibilityLabel={expiredCta} style={[styles.cta, { backgroundColor: AMBER }]}
                        testID="access-banner-subscribe">
                        <Text style={styles.ctaText}>{expiredCta}</Text>
                    </Pressable>
                </View>
            </View>
        );
    }

    return null;
}

const styles = StyleSheet.create({
    banner: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12 },
    green: { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.25)' },
    amber: { backgroundColor: 'rgba(245, 158, 11, 0.12)', borderColor: 'rgba(245, 158, 11, 0.3)' },
    textWrap: { gap: 4 },
    title: { fontSize: 15, fontFamily: 'Inter_700Bold' },
    body: { fontSize: 13, fontFamily: 'Inter_400Regular', color: ink.primary, opacity: 0.88 },
    ctaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 6 },
    cta: { alignSelf: 'flex-start', marginTop: 6, minHeight: 44, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
    ctaText: { fontSize: 14, color: '#0B0F14', fontFamily: 'Inter_700Bold' },
    link: { minHeight: 44, justifyContent: 'center', marginTop: 6 },
    linkText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
    quietRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginBottom: 10, paddingHorizontal: 4 },
    quietDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: accent.base },
    quietText: { flex: 1, fontSize: 13, fontFamily: 'Inter_500Medium', color: ink.secondary },
    quietLink: { fontSize: 13, fontFamily: 'Inter_600SemiBold', color: accent.light },
});
