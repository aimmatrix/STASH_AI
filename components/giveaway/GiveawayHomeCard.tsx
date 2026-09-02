// components/giveaway/GiveawayHomeCard.tsx
//
// Compact dashboard card for the back-to-school giveaway (docs/GIVEAWAY_BTS_2026.md).
// Purely presentational — the dashboard owns the fetch, so this never shows a
// skeleton: it is only mounted once a status has loaded.

import { ChevronRight, UserPlus } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { accent, border, moneyFont, radius, surface, text, type } from '../../constants/designTokens';
import {
    GIVEAWAY_COLOUR_META,
    giveawayDaysLeft,
    giveawayRankLabel,
    type GiveawayStatus,
} from '../../lib/giveaway';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';

const t = translateUiString;

export interface GiveawayHomeCardProps {
    status: GiveawayStatus;
    onPress: () => void;
    onPickColour: () => void;
    onInvite: () => void;
}

export function GiveawayHomeCard({ status, onPress, onPickColour, onInvite }: GiveawayHomeCardProps) {
    const daysLeft = giveawayDaysLeft(status.ends_at);
    const daysLine = t('{n} days left').replace('{n}', String(daysLeft));

    if (!status.entered) {
        return (
            <Pressable
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                onPress={onPress}
                accessibilityRole="button"
                testID="giveaway-home-card"
            >
                <View style={styles.headRow}>
                    <View style={styles.headText}>
                        <Text style={styles.title}>{t('MacBook Neo giveaway')}</Text>
                        <Text style={styles.subtitle}>{t('Pick your colour to enter')}</Text>
                    </View>
                    <ChevronRight size={18} color={text.muted} />
                </View>
                <Pressable
                    style={styles.cta}
                    onPress={onPickColour}
                    accessibilityRole="button"
                    testID="giveaway-home-pick"
                >
                    <Text style={styles.ctaLabel}>{t('Pick colour')}</Text>
                </Pressable>
                <Text style={styles.meta}>{daysLine}</Text>
            </Pressable>
        );
    }

    // Guarded: status.colour is a server value, and an unknown one must not
    // become an undefined meta object mid-render.
    const meta = status.colour ? (GIVEAWAY_COLOUR_META[status.colour] ?? null) : null;
    const rankLine = t('{rank} of {n}')
        .replace('{rank}', giveawayRankLabel(status.rank))
        .replace('{n}', status.participants.toLocaleString());

    return (
        <Pressable
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            onPress={onPress}
            accessibilityRole="button"
            testID="giveaway-home-card"
        >
            <View style={styles.headRow}>
                <View style={styles.headText}>
                    <View style={styles.pointsRow}>
                        <Text style={styles.points}>{status.points.total.toLocaleString()}</Text>
                        <Text style={styles.pointsLabel}>{t('points')}</Text>
                    </View>
                    <Text style={styles.rank}>{rankLine}</Text>
                </View>
                {meta ? (
                    <View style={styles.miniLidWrap} testID="giveaway-home-swatch">
                        <View style={[styles.miniLid, { backgroundColor: meta.hex, borderColor: meta.rim }]} />
                        <View style={[styles.miniBase, { backgroundColor: meta.rim }]} />
                    </View>
                ) : null}
            </View>

            <Text style={[styles.today, status.today_logged && styles.todayOn]}>
                {status.today_logged
                    ? t("Today's ticket earned ✓")
                    : t('Log a spend today for +1')}
            </Text>

            <View style={styles.footRow}>
                <Pressable
                    style={styles.invite}
                    onPress={onInvite}
                    accessibilityRole="button"
                    testID="giveaway-home-invite"
                >
                    <UserPlus size={13} color={accent.light} />
                    <Text style={styles.inviteLabel}>
                        {t('Invite friends · +{n} each').replace('{n}', String(status.referral.points_per_friend))}
                    </Text>
                </Pressable>
                <Text style={styles.metaInline}>{daysLine}</Text>
            </View>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: surface.card,
        borderRadius: radius.panel,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: border.hairline,
        paddingHorizontal: 16,
        paddingVertical: 16,
        marginBottom: 12,
    },
    pressed: {
        opacity: 0.7,
    },
    headRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headText: {
        flex: 1,
        paddingRight: 12,
    },
    title: {
        ...type.button,
        color: text.primary,
    },
    subtitle: {
        ...type.label,
        color: text.secondary,
        marginTop: 3,
    },
    pointsRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
    },
    points: {
        fontFamily: moneyFont,
        fontSize: 30,
        lineHeight: 36,
        color: text.bright,
    },
    pointsLabel: {
        ...type.label,
        color: text.secondary,
        marginLeft: 7,
    },
    rank: {
        ...type.meta,
        color: text.muted,
        marginTop: 2,
    },
    miniLidWrap: {
        alignItems: 'center',
    },
    miniLid: {
        width: 34,
        height: 21,
        borderRadius: 4,
        borderWidth: StyleSheet.hairlineWidth,
    },
    miniBase: {
        width: 40,
        height: 3,
        borderRadius: 2,
        marginTop: 2,
    },
    today: {
        ...type.label,
        color: text.primary,
        marginTop: 12,
    },
    todayOn: {
        color: accent.light,
    },
    cta: {
        height: 40,
        borderRadius: radius.control,
        backgroundColor: accent.wash,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: border.accentStrong,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 14,
    },
    ctaLabel: {
        ...type.label,
        color: accent.light,
    },
    footRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 12,
    },
    invite: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 30,
        paddingHorizontal: 11,
        borderRadius: 15,
        backgroundColor: accent.washStrong,
    },
    inviteLabel: {
        ...type.meta,
        color: accent.light,
    },
    meta: {
        ...type.meta,
        color: text.muted,
        marginTop: 8,
    },
    metaInline: {
        ...type.meta,
        color: text.muted,
    },
});

export default GiveawayHomeCard;
