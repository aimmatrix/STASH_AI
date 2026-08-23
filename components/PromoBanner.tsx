/**
 * PromoBanner — announces the "all Pro features free until 30 September" promo
 * on the dashboard. The promo itself is granted entirely server-side (every
 * profile gets a Pro window — see lib/subscription.ts / lib/serverGrant.ts);
 * this banner just tells people about it, so it needs to:
 *   - stay hidden for real RevenueCat subscribers (they're not gaining
 *     anything the promo would give them)
 *   - disappear on its own once the promo window ends (lib/promo.ts)
 *   - respect a one-time dismissal, persisted locally
 *
 * Mirrors the mint-accent banner language used by the map-mode banner in
 * app/assistant/[id].tsx (styles.mapModeBanner): rounded card, translucent
 * green fill + border, row layout with an icon, title/body column, and a
 * dismiss control using the shared Pressable (components/Pressable.tsx) —
 * NOT react-native's, per the repo-wide iOS Fabric workaround.
 */

import { Sparkles, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable } from '../components/Pressable';
import { Text } from '../components/Text';
import { translateUiString } from '../lib/i18n/translationStore';
import { getSubscriptionStatus } from '../lib/subscription';
import { isPromoWindowActive, promoDaysLeft, shouldShowPromoBanner } from '../lib/promo';

const DISMISSED_KEY = '@stashai:promo_aug2026_banner_dismissed';

function fillTemplate(template: string, vars: Record<string, string>): string {
    return Object.entries(vars).reduce(
        (acc, [token, value]) => acc.split(token).join(value),
        translateUiString(template),
    );
}

export const PromoBanner = React.memo(function PromoBanner() {
    const [visible, setVisible] = useState(false);
    const [daysLeft, setDaysLeft] = useState(0);

    useEffect(() => {
        let cancelled = false;

        (async () => {
            try {
                if (!isPromoWindowActive()) return;

                const dismissed = await AsyncStorage.getItem(DISMISSED_KEY);
                if (cancelled || dismissed === '1') return;

                const status = await getSubscriptionStatus();
                if (cancelled) return;

                if (shouldShowPromoBanner({ customerInfo: status.customerInfo })) {
                    setDaysLeft(promoDaysLeft());
                    setVisible(true);
                }
            } catch {
                // Any failure (AsyncStorage, RevenueCat) — stay hidden. This is an
                // announcement banner, never worth surfacing an error state for.
            }
        })();

        return () => {
            cancelled = true;
        };
    }, []);

    const handleDismiss = React.useCallback(() => {
        setVisible(false);
        AsyncStorage.setItem(DISMISSED_KEY, '1').catch(() => {});
    }, []);

    if (!visible) return null;

    const daysLeftLabel = fillTemplate('{days} days left', { '{days}': String(daysLeft) });

    return (
        <View style={styles.banner} testID="promo-banner">
            <Sparkles size={18} color="#10B981" />
            <View style={styles.textWrap}>
                <View style={styles.titleRow}>
                    <Text style={styles.title}>
                        {translateUiString('All Pro features are free 🎉')}
                    </Text>
                    <View style={styles.chip}>
                        <Text style={styles.chipText}>{daysLeftLabel}</Text>
                    </View>
                </View>
                <Text style={styles.body}>
                    {translateUiString(
                        'Everything is unlocked for everyone until 30 September — unlimited Atlas, Solon calls, bank linking, cashflow and more.',
                    )}
                </Text>
            </View>
            <Pressable
                onPress={handleDismiss}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Dismiss promo banner')}
                testID="promo-banner-dismiss"
            >
                <X size={16} color="#10B981" />
            </Pressable>
        </View>
    );
});

const styles = StyleSheet.create({
    banner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginHorizontal: 16,
        marginBottom: 12,
    },
    textWrap: {
        flex: 1,
        gap: 4,
    },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    title: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 12,
        color: '#10B981',
        opacity: 0.85,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    chip: {
        backgroundColor: 'rgba(16, 185, 129, 0.2)',
        borderRadius: 8,
        paddingHorizontal: 6,
        paddingVertical: 2,
    },
    chipText: {
        fontSize: 10,
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
    },
});

export default PromoBanner;
