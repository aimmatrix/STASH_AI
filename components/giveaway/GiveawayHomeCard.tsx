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
    GIVEAWAY_COLOURS,
    giveawayRankLabel,
    giveawayScheduleState,
    type GiveawayStatus,
} from '../../lib/giveaway';
import { translateUiString } from '../../lib/i18n/translationStore';
import { LidPhoto } from './LidPhoto';
import { giveawayScheduleLine } from './scheduleLine';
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
    // One line for every surface (components/giveaway/scheduleLine.ts).
    const scheduleLine = giveawayScheduleLine(status);
    // Before starts_at a log earns nothing, so the daily line must not ask for one.
    const upcoming = giveawayScheduleState(status).kind === 'upcoming';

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
                <View style={styles.lidRow} testID="giveaway-home-lid-row">
                    {GIVEAWAY_COLOURS.map((c) => (
                        <LidPhoto key={c} colour={c} width={28} radius={5} />
                    ))}
                </View>
                <Pressable
                    style={styles.cta}
                    onPress={onPickColour}
                    accessibilityRole="button"
                    testID="giveaway-home-pick"
                >
                    <Text style={styles.ctaLabel}>{t('Pick colour')}</Text>
                </Pressable>
                <Text style={styles.meta}>{scheduleLine}</Text>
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
                {meta && status.colour ? (
                    <View testID="giveaway-home-swatch">
                        <LidPhoto colour={status.colour} width={44} radius={7} />
                    </View>
                ) : null}
            </View>

            <Text style={[styles.today, status.today_logged && styles.todayOn]}>
                {upcoming
                    ? t('Daily tickets start 5th September')
                    : status.today_logged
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
                <Text style={styles.metaInline} numberOfLines={1}>{giveawayScheduleLine(status, new Date(), { compact: true })}</Text>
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
    lidRow: {
        flexDirection: 'row',
        gap: 6,
        marginTop: 12,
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
