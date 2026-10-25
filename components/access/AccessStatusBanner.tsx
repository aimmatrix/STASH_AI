/**
 * The free-Pro status on Home (BUILD-BRIEF §3 and §8 S06; ACCEPTANCE U04;
 * DECISIONS D15/D16/D22; design benchmark 25 Oct 2026).
 *
 * Near the top, in the existing Pro banner's place, and never a stack of
 * promotions:
 *   eligible / not started  nothing while the automatic start is on its way
 *                           (Home opens the notice itself). The green card
 *                           "Start my free Pro" shows ONLY if that start failed
 *                           (or never opened), so the screen never carries two
 *                           filled green buttons.
 *   active                  one quiet line, "Free Pro until Fri 6 Nov · 12 days
 *                           left" ("Last day" on the last), a ring of the days
 *                           left, one chevron. No price.
 *   ending soon (last 3 d)  amber: the end, the personal line from the recap, the
 *                           real store price with both prices at equal weight,
 *                           "Keep Pro" (outlined until the last 24 h, then
 *                           filled), "See my recap"
 *   expired                 amber, "No payment was taken", "Add new things with Pro"
 * Renders nothing outside the pilot, for subscribers, and while the state is
 * still being read (no flash of a paywall at a payer).
 */
import { router, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { accent, radius, text as ink } from '../../constants/designTokens';
import { useAccess } from '../../context/accessValue';
import { useAuth } from '../../context/AuthContext';
import { useAccessOffer } from '../../hooks/useAccessOffer';
import {
    accessDaysLeft,
    accessRemainingShare,
    formatAccessDay,
    formatAccessTime,
    grantDays,
    isAccessRecapOpen,
    isLastDay,
} from '../../lib/access/accessPolicy';
import { accessPersonalLine, loadAccessRecapFacts, type AccessRecapFacts } from '../../lib/access/accessRecap';
import { fillTokens, getActiveTranslationLanguage, translateUiString as t } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { AMBER_BORDER, AMBER_WASH } from './accessStyles';
import { AccessPriceBlock } from './AccessPriceBlock';
import { AccessProgressRing } from './AccessRing';
import { AMBER_LINE, AMBER_TEXT } from '../onboarding/plan/ui/Alert';
import { useReducedMotion } from '../onboarding/plan/ui/useReducedMotion';

/** Near-black label on a filled amber or green button (8.95:1 on amber). */
const ON_FILL = '#0B0F14';
/**
 * How long Home may take to open the start notice before the green card shows
 * anyway. The notice normally opens within a second of arrival; this only
 * guarantees there is always a way in if it never does.
 */
export const START_CARD_GRACE_MS = 15_000;

const locale = () => {
    const lang = getActiveTranslationLanguage();
    return lang === 'en' ? 'en-GB' : lang;
};

/** Split a translated template at a token so the value can be styled on its own. */
export function splitAtToken(template: string, token: string): [string, string] {
    const at = template.indexOf(token);
    return at < 0 ? [template, ''] : [template.slice(0, at), template.slice(at + token.length)];
}

/** The Home line as a template with {date} left in, and the plain text for a screen reader. */
export function activeLineParts(daysLeft: number, date: string): { template: string; spoken: string } {
    const template = daysLeft <= 0
        ? t('Free Pro until {date} · Last day')
        : daysLeft === 1
            ? t('Free Pro until {date} · 1 day left')
            : fillTokens(t('Free Pro until {date} · {count} days left'), { '{count}': String(daysLeft) });
    return { template, spoken: fillTokens(template, { '{date}': date }) };
}

export function AccessStatusBanner() {
    const access = useAccess();
    const { user } = useAuth();
    const reduceMotion = useReducedMotion();
    const { phase, grant } = access;
    // The price is read from the store only once it may be shown (D16).
    const offer = useAccessOffer(access.state?.experiment ?? null, phase === 'ending_soon');
    const [facts, setFacts] = useState<AccessRecapFacts | null>(null);

    // The automatic start is expected: hold the green card back, but never forever.
    const armedPhase = phase === 'eligible' || phase === 'not_started';
    const [stalled, setStalled] = useState(false);
    useEffect(() => {
        if (!armedPhase) { setStalled(false); return; }
        const timer = setTimeout(() => setStalled(true), START_CARD_GRACE_MS);
        return () => clearTimeout(timer);
    }, [armedPhase]);

    // The personal line of the ending-soon banner: what the person did in the window.
    const userId = user?.id;
    const grantId = grant?.id;
    useEffect(() => {
        if (phase !== 'ending_soon' || !userId || !grant) return;
        let cancelled = false;
        void loadAccessRecapFacts(userId, grant, access.serverNow()).then(f => { if (!cancelled) setFacts(f); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- the window is the grant; the clock only trims its end
    }, [phase, userId, grantId]);

    if (armedPhase) {
        if (!access.startFailed && !stalled) return null;
        const days = grantDays(null, access.state?.grantHours);
        return (
            <View style={[styles.card, styles.green]} testID="access-banner-start">
                <Text style={[styles.title, { color: accent.light }]} translate={false}>
                    {fillTokens(t('{days} days of Stash Pro, free'), { '{days}': String(days) })}
                </Text>
                <Text style={styles.body}>{t('Every Pro feature is yours. No card, nothing to pay.')}</Text>
                <Pressable ph-label="access-banner.start" onPress={() => access.openStart('home_banner')} accessibilityRole="button"
                    accessibilityLabel={t('Start my free Pro')} style={({ pressed }) => [styles.cta, styles.ctaGreen, pressed && styles.pressed]}
                    testID="access-banner-start-cta">
                    <Text style={styles.ctaText}>{t('Start my free Pro')}</Text>
                </Pressable>
            </View>
        );
    }

    if (phase === 'active' && grant) {
        const now = access.serverNow();
        const date = formatAccessDay(grant.endsAt, locale());
        const { template, spoken } = activeLineParts(accessDaysLeft(grant, now), date);
        const [before, after] = splitAtToken(template, '{date}');
        return (
            <Pressable ph-label="access-banner.details" onPress={() => router.push('/access?source=home_banner' as Href)}
                accessibilityRole="button" accessibilityLabel={`${spoken}. ${t('Free Pro details')}`}
                style={styles.quietRow} testID="access-banner-active">
                <AccessProgressRing share={accessRemainingShare(grant, now)} testID="access-banner-ring" />
                <Text style={styles.quietText} numberOfLines={2} translate={false} maxFontSizeMultiplier={1.6}>
                    {before}
                    <Text style={styles.quietDate} translate={false}>{date}</Text>
                    {after}
                </Text>
                <ChevronRight size={16} color={ink.muted} />
            </Pressable>
        );
    }

    if (phase === 'ending_soon' && grant) {
        const now = access.serverNow();
        const recapOpen = isAccessRecapOpen(grant, now);
        const lastDay = isLastDay(grant, now);
        const terms = offer.status === 'ready' ? offer.terms : null;
        const personal = accessPersonalLine(facts);
        return (
            <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(240)} style={[styles.card, styles.amber]} testID="access-banner-ending">
                <Text style={[styles.endingTitle, { color: AMBER_TEXT }]} accessibilityRole="header" translate={false} maxFontSizeMultiplier={1.6}>
                    {fillTokens(t('Your free Pro ends {date}'), { '{date}': formatAccessDay(grant.endsAt, locale()) })}
                </Text>
                {!lastDay ? (
                    <Text style={styles.endingTime} translate={false} testID="access-banner-time">
                        {fillTokens(t('at {time}'), { '{time}': formatAccessTime(grant.endsAt, locale()) })}
                    </Text>
                ) : null}
                <Text style={styles.personal} translate={false} testID="access-banner-personal">{personal}</Text>
                <View style={styles.priceWrap} testID="access-banner-terms">
                    {terms ? (
                        <>
                            <AccessPriceBlock terms={terms} />
                            <Text style={styles.fine}>{t('Cancel any time in your store settings.')}</Text>
                        </>
                    ) : (
                        <Text style={styles.body}>{t('Nothing is charged unless you choose to subscribe.')}</Text>
                    )}
                </View>
                <Pressable ph-label="access-banner.keep" onPress={() => router.push('/access?source=home_banner' as Href)}
                    accessibilityRole="button" accessibilityLabel={t('Keep Pro')}
                    style={({ pressed }) => [styles.cta, lastDay ? styles.ctaAmberFilled : styles.ctaAmberOutline, pressed && styles.pressed]}
                    testID="access-banner-keep">
                    <Text style={lastDay ? styles.ctaText : styles.ctaAmberOutlineText}>{t('Keep Pro')}</Text>
                </Pressable>
                {recapOpen ? (
                    <Pressable ph-label="access-banner.recap" onPress={() => router.push('/access/recap' as Href)}
                        accessibilityRole="button" accessibilityLabel={t('See my recap')} style={styles.link} testID="access-banner-recap">
                        <Text style={[styles.linkText, { color: AMBER_TEXT }]}>{t('See my recap')}</Text>
                    </Pressable>
                ) : null}
            </Animated.View>
        );
    }

    if (phase === 'expired') {
        // While the server is not requiring a membership (soft pilot / pause),
        // "Add new things with Pro" would not be true: the plain offer stays.
        const expiredCta = access.state?.enforcementEnabled ? t('Add new things with Pro') : t('Keep Pro');
        return (
            <View style={[styles.card, styles.amber]} testID="access-banner-expired">
                <Text style={[styles.endingTitle, { color: AMBER_TEXT }]} accessibilityRole="header">{t('Your free Pro has ended')}</Text>
                <Text style={styles.body}>{t('No payment was taken. Your records are still here.')}</Text>
                <Pressable ph-label="access-banner.subscribe" onPress={() => router.push('/access?source=home_banner' as Href)}
                    accessibilityRole="button" accessibilityLabel={expiredCta}
                    style={({ pressed }) => [styles.cta, styles.ctaAmberFilled, pressed && styles.pressed]}
                    testID="access-banner-subscribe">
                    <Text style={styles.ctaText}>{expiredCta}</Text>
                </Pressable>
            </View>
        );
    }

    return null;
}

const styles = StyleSheet.create({
    card: { borderWidth: 1, borderRadius: radius.panel, padding: 16, marginBottom: 12, gap: 4 },
    green: { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.25)' },
    amber: { backgroundColor: AMBER_WASH, borderColor: AMBER_BORDER },
    title: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
    endingTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
    endingTime: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: ink.secondary },
    personal: { marginTop: 4, fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.primary },
    priceWrap: { marginTop: 12, gap: 6 },
    body: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: ink.primary },
    fine: { fontSize: 13, lineHeight: 18, fontWeight: '400', color: ink.muted },
    cta: { alignSelf: 'stretch', marginTop: 12, minHeight: 48, borderRadius: radius.control, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
    ctaGreen: { backgroundColor: accent.base },
    ctaAmberFilled: { backgroundColor: AMBER_LINE },
    ctaAmberOutline: { borderWidth: 1.5, borderColor: AMBER_LINE, backgroundColor: 'transparent' },
    ctaText: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: ON_FILL },
    ctaAmberOutlineText: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: AMBER_TEXT },
    pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
    link: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
    linkText: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
    quietRow: { flexDirection: 'row', alignItems: 'center', columnGap: 10, minHeight: 44, marginBottom: 10, paddingHorizontal: 4 },
    quietText: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '500', color: ink.secondary },
    quietDate: { fontWeight: '600', color: ink.primary },
});
