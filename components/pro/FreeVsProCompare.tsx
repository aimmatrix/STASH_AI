// components/pro/FreeVsProCompare.tsx
//
// The top of the generic Stash Pro paywall: a Free / Pro switch over four
// picture tiles (Atlas chats, Solon calls, bank screenshot scans, the
// statement score). Pro is selected first, so the tiles open lit; flipping to
// Free greys them out, puts a lock on each and drops the numbers to the free
// limits. One glance shows what Pro adds, with nothing to read through.
//
// The free numbers come from the caller (FREE_LIMITS, the account's scan cap)
// so this never promises a limit the app does not enforce. Design: claude.ai
// Design canvas "Stash Free vs Pro", 2026-10-25.

import { Lock } from 'lucide-react-native';
import { isWhiteTheme } from '../../lib/theme/applyTheme';
import { WHITE_RAISED } from '../../lib/theme/themeColors';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { accent, border, radius, surface, text } from '../../constants/designTokens';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { SolonCharacter } from '../../lib/solonCharacter';
import { Pressable } from '../Pressable';
import { SolonCharacterAvatar } from '../SolonCharacterAvatar';
import { Text } from '../Text';

type Mode = 'free' | 'pro';

interface FreeVsProCompareProps {
    /** Free Atlas chats a day (FREE_LIMITS.atlasMessages). */
    atlasLimit: number;
    /** Free bank screenshot scans for this account. */
    scanCap: number;
}

const AMBER = '#fbbf24';
const DIM = 'rgba(14,22,37,0.72)';
const SIDE_CHARACTERS: SolonCharacter[] = ['african_mum', 'gen_z_bestie', 'wise_shifu'];

export function FreeVsProCompare({ atlasLimit, scanCap }: FreeVsProCompareProps) {
    const [mode, setMode] = useState<Mode>('pro');
    const pro = mode === 'pro';
    const t = translateUiString;

    const valueStyle = pro ? styles.valueOn : styles.valueOff;
    const tileStyle = pro ? styles.tileOn : styles.tileOff;

    return (
        <View testID="paywall-free-vs-pro">
            <View style={styles.switch} accessibilityRole="radiogroup" accessibilityLabel={t('Compare Free and Pro')}>
                {(['free', 'pro'] as const).map((m) => {
                    const on = mode === m;
                    return (
                        <Pressable
                            key={m}
                            ph-label={`paywall.compare.${m}`}
                            testID={`paywall-compare-${m}`}
                            onPress={() => setMode(m)}
                            accessibilityRole="radio"
                            accessibilityState={{ checked: on }}
                            style={[styles.segment, on && (m === 'pro' ? styles.segmentPro : styles.segmentFree)]}
                        >
                            <Text style={[styles.segmentText, on && (m === 'pro' ? styles.segmentTextPro : styles.segmentTextFree)]}>
                                {m === 'pro' ? t('Pro') : t('Free')}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            <Text style={styles.heading} accessibilityRole="header">
                {pro ? t('No caps. Just Stash.') : t('This is Free.')}
            </Text>
            <Text style={styles.sub}>
                {pro ? t('Flip to Free to see what you would be missing.') : t('A good start, with limits where it counts.')}
            </Text>

            <View style={styles.grid}>
                {/* Atlas: the number is the picture */}
                <View style={[styles.tile, styles.wide, tileStyle, styles.atlasTile]}>
                    <View style={styles.atlasCopy}>
                        <View style={styles.labelRow}>
                            <Text style={styles.label}>{t('Atlas chats')}</Text>
                            {!pro && <LockBadge inline />}
                        </View>
                        <Text style={[styles.bigValue, valueStyle]} translate={false}>{pro ? '∞' : String(atlasLimit)}</Text>
                        <Text style={styles.unit}>
                            {pro ? t('no daily limit') : fillTokens(t('{count} a day, then it stops'), { '{count}': String(atlasLimit) })}
                        </Text>
                    </View>
                    <View style={styles.bubbles}>
                        <View style={[styles.bubble, styles.bubbleMe]}><Text style={styles.bubbleMeText}>{t('Can I afford Friday?')}</Text></View>
                        <View style={[styles.bubble, styles.bubbleAtlas, isWhiteTheme() && { backgroundColor: WHITE_RAISED }]}><Text style={styles.bubbleAtlasText}>{t('Yes, you can')}</Text></View>
                        <View style={[styles.bubble, styles.bubbleMe]}><Text style={styles.bubbleMeText}>{t('And Saturday?')}</Text></View>
                        {!pro && <View style={styles.dim} />}
                    </View>
                </View>

                {/* Solon: the real characters, not an orb */}
                <View style={[styles.tile, styles.half, tileStyle]}>
                    <View style={styles.characters}>
                        <SolonCharacterAvatar character="solon" pose="idle" size={56} still />
                        {SIDE_CHARACTERS.map((c) => (
                            <View key={c} style={styles.sideCharacter}>
                                <SolonCharacterAvatar character={c} pose="idle" size={36} still />
                            </View>
                        ))}
                        {!pro && <View style={styles.dim} />}
                    </View>
                    <View>
                        <Text style={styles.label}>{t('Solon calls')}</Text>
                        <Text style={[styles.midValue, valueStyle]}>{pro ? t('Any time') : t('One free call')}</Text>
                    </View>
                    {!pro && <LockBadge />}
                </View>

                {/* Scans: a phone with a scan line */}
                <View style={[styles.tile, styles.half, tileStyle]}>
                    <View style={styles.phone}>
                        <View style={[styles.phoneLine, { width: '100%' }]} />
                        <View style={[styles.phoneLine, { width: '70%' }]} />
                        <View style={[styles.phoneLine, { width: '85%' }]} />
                        <View style={[styles.scanLine, !pro && styles.scanLineOff]} />
                        {!pro && <View style={styles.dim} />}
                    </View>
                    <View>
                        <Text style={styles.label}>{t('Bank screenshot scans')}</Text>
                        <Text style={[styles.midValue, valueStyle]}>
                            {pro ? t('Unlimited') : fillTokens(t('{count} free scans'), { '{count}': String(scanCap) })}
                        </Text>
                    </View>
                    {!pro && <LockBadge />}
                </View>

                {/* Score: the number is free, the why is Pro */}
                <View style={[styles.tile, styles.wide, tileStyle, styles.scoreTile]}>
                    <View style={styles.ring}>
                        <Svg width={80} height={80} viewBox="0 0 120 120">
                            <Circle cx={60} cy={60} r={50} fill="none" stroke={surface.track} strokeWidth={12} />
                            <Circle
                                cx={60} cy={60} r={50} fill="none" stroke={accent.base} strokeWidth={12}
                                strokeLinecap="round" strokeDasharray="195 314" transform="rotate(-90 60 60)"
                            />
                        </Svg>
                        <Text style={styles.ringNumber} translate={false}>62</Text>
                    </View>
                    <View style={styles.pillars}>
                        <Text style={styles.label}>{t('Statement score')}</Text>
                        {pro ? (
                            <>
                                <Pillar label={t('Rent')} verdict={t('Good')} color={accent.light} />
                                <Pillar label={t('Eating out')} verdict={t('Fix this')} color={AMBER} />
                                <Pillar label={t('Subscriptions')} verdict={t('Good')} color={accent.light} />
                            </>
                        ) : (
                            <>
                                <View style={[styles.ghostBar, { width: '90%' }]} />
                                <View style={[styles.ghostBar, { width: '70%' }]} />
                                <Text style={styles.unit}>{t('Pro shows you why')}</Text>
                            </>
                        )}
                    </View>
                    {!pro && <LockBadge />}
                </View>
            </View>
        </View>
    );
}

function Pillar({ label, verdict, color }: { label: string; verdict: string; color: string }) {
    return (
        <View style={styles.pillarRow}>
            <Text style={styles.pillarLabel}>{label}</Text>
            <Text style={[styles.pillarVerdict, { color }]}>{verdict}</Text>
        </View>
    );
}

function LockBadge({ inline = false }: { inline?: boolean }) {
    return (
        <View style={[styles.lock, inline && styles.lockInline]} accessible accessibilityLabel={translateUiString('Locked on Free')}>
            <Lock color={text.secondary} size={12} strokeWidth={2.6} />
        </View>
    );
}

const styles = StyleSheet.create({
    switch: {
        flexDirection: 'row',
        alignSelf: 'flex-start',
        backgroundColor: surface.card,
        borderWidth: 1,
        borderColor: border.hairline,
        borderRadius: 24,
        padding: 4,
        gap: 4,
    },
    segment: {
        minHeight: 36,
        minWidth: 76,
        paddingHorizontal: 18,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    segmentPro: { backgroundColor: accent.base },
    segmentFree: { backgroundColor: '#2a3650' },
    segmentText: { fontSize: 15, fontFamily: 'Inter_700Bold', fontWeight: '700', color: text.secondary },
    segmentTextPro: { color: accent.onAccent },
    segmentTextFree: { color: text.primary },

    heading: {
        marginTop: 16,
        fontSize: 28,
        lineHeight: 34,
        fontWeight: '800',
        color: text.primary,
        fontFamily: 'Inter_800ExtraBold',
        letterSpacing: -0.6,
    },
    sub: { marginTop: 4, fontSize: 15, lineHeight: 21, color: text.secondary, fontFamily: 'Inter_400Regular' },

    grid: { marginTop: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    tile: { borderRadius: radius.panel, borderWidth: 1, overflow: 'hidden', padding: 16 },
    tileOn: { backgroundColor: surface.card, borderColor: 'rgba(16,185,129,0.28)' },
    tileOff: { backgroundColor: '#0e1625', borderColor: border.hairline },
    wide: { width: '100%' },
    half: { flexGrow: 1, flexBasis: '40%', minHeight: 156, justifyContent: 'space-between', gap: 12 },

    labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    label: { fontSize: 13, fontFamily: 'Inter_600SemiBold', fontWeight: '600', color: text.secondary },
    unit: { fontSize: 13, color: text.secondary, fontFamily: 'Inter_400Regular' },
    bigValue: { fontSize: 52, lineHeight: 58, fontFamily: 'Inter_800ExtraBold', fontWeight: '800', letterSpacing: -1 },
    midValue: { fontSize: 21, lineHeight: 27, fontFamily: 'Inter_800ExtraBold', fontWeight: '800' },
    valueOn: { color: text.primary },
    valueOff: { color: text.muted },

    atlasTile: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 132 },
    atlasCopy: { flexShrink: 1 },
    bubbles: { width: 138, gap: 6 },
    bubble: { paddingHorizontal: 10, paddingVertical: 7 },
    bubbleMe: { alignSelf: 'flex-end', backgroundColor: accent.base, borderRadius: 14, borderBottomRightRadius: 4 },
    bubbleAtlas: { alignSelf: 'flex-start', backgroundColor: '#1d2a40', borderRadius: 14, borderBottomLeftRadius: 4 },
    bubbleMeText: { fontSize: 12, color: accent.onAccent, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
    bubbleAtlasText: { fontSize: 12, color: text.primary, fontFamily: 'Inter_400Regular' },

    characters: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' },
    sideCharacter: {
        marginStart: -12,
        borderRadius: 20,
        borderWidth: 2,
        borderColor: surface.card,
        overflow: 'hidden',
    },

    phone: {
        width: 46,
        height: 64,
        borderWidth: 2,
        borderColor: '#3a4a66',
        borderRadius: 10,
        paddingVertical: 9,
        paddingHorizontal: 6,
        gap: 5,
    },
    phoneLine: { height: 4, borderRadius: 2, backgroundColor: accent.light },
    scanLine: {
        position: 'absolute',
        left: -6,
        right: -6,
        top: 30,
        height: 2,
        backgroundColor: '#6ee7b7',
        shadowColor: accent.base,
        shadowOpacity: 0.9,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 0 },
    },
    scanLineOff: { backgroundColor: '#3a4a66', shadowOpacity: 0 },

    scoreTile: { flexDirection: 'row', alignItems: 'center', gap: 16 },
    ring: { width: 80, height: 80, alignItems: 'center', justifyContent: 'center' },
    ringNumber: {
        position: 'absolute',
        fontSize: 22,
        fontFamily: 'Inter_800ExtraBold',
        fontWeight: '800',
        color: text.primary,
    },
    pillars: { flex: 1, gap: 6 },
    pillarRow: { flexDirection: 'row', justifyContent: 'space-between' },
    pillarLabel: { fontSize: 13, color: text.primary, fontFamily: 'Inter_400Regular' },
    pillarVerdict: { fontSize: 13, fontFamily: 'Inter_700Bold', fontWeight: '700' },
    ghostBar: { height: 8, borderRadius: 4, backgroundColor: '#1d2a40' },

    dim: { ...StyleSheet.absoluteFillObject, backgroundColor: DIM },
    lock: {
        position: 'absolute',
        top: 12,
        end: 12,
        width: 26,
        height: 26,
        borderRadius: 13,
        backgroundColor: '#1d2a40',
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockInline: { position: 'relative', top: 0, end: 0, width: 22, height: 22, borderRadius: 11 },
});
