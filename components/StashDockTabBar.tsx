// The main tab bar: a floating dock with Stash Bot's face in the middle, between
// Goals and Chat, drawn as a line icon like the other tabs (owner, 26 Oct: the
// standing bot with its glowing ring rose over Home and was too much). Tapping the bot opens /stash. Stash Bot is Pro-only
// (lib/stashBot/access.ts), so for everyone else the same dock shows just the four tabs,
// the same way Profile and the dashboard hide their Stash Bot entries.
//
// Only the four named tabs are drawn: every other (tabs) route is hidden (href: null)
// and reached from elsewhere. Tab presses emit `tabPress` like the stock bar, so the
// layout's haptics listener and PostHog's testID autocapture keep working.

import * as Haptics from 'expo-haptics';
import { useRouter, type Href, type Tabs } from 'expo-router';
import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { useProStatus } from '../context/ProStatusContext';
import { showStashBotEntry } from '../lib/stashBot/access';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import { Pressable } from './Pressable';
import { CHROME_FONT_SCALE } from './fontScaleCap';
import { Text } from './Text';
import { useAppTheme } from '../lib/theme/appTheme';
import { WHITE_FAINT } from '../lib/theme/themeColors';
import { StashBotMark } from './stashBot/StashBotFace';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The tabs on the bar, in order. Stash Bot sits after BOT_AFTER. */
export const DOCK_TABS = ['index', 'goals', 'chat', 'profile'] as const;
const BOT_AFTER = 'goals';

const ACTIVE = '#10B981';
/** On the White theme the active tab is black, and white here is drawn as black. */
const ACTIVE_PLAIN = '#FFFFFF';
const INACTIVE = '#9CA3AF';
/** White would draw INACTIVE as a dark grey beside the black active tab: fainter, so the active one stands out. */
const INACTIVE_ON_WHITE = WHITE_FAINT;
/** The tab screens' own background, so the dock floats over the same colour. */
const SCREEN_BG = '#111827';

export function StashDockTabBar({ state, descriptors, navigation, insets }: TabBarProps) {
    const router = useRouter();
    const onWhite = useAppTheme() === 'white';
    const active = onWhite ? ACTIVE_PLAIN : ACTIVE;
    const inactive = onWhite ? INACTIVE_ON_WHITE : INACTIVE;
    const { viewerIsPro, proStatusLoading, proHint } = useProStatus();
    const showBot = showStashBotEntry({ isPro: viewerIsPro, proStatusLoading, proHint, isDemo: STASH_PET_DEMO });
    const focusedKey = state.routes[state.index]?.key;
    // Wide screens (app/(tabs)/_layout.tsx): a rail down the right edge, centred top to bottom, under the right thumb.
    const rail = focusedKey ? descriptors[focusedKey]?.options.tabBarPosition === 'right' : false;
    const routes = DOCK_TABS.map((name) => state.routes.find((r) => r.name === name)).filter(
        (r): r is (typeof state.routes)[number] => !!r,
    );

    const openBot = () => {
        Haptics.selectionAsync().catch(() => {});
        router.push('/stash' as Href);
    };

    return (
        <View style={rail
            ? [styles.wrap, styles.railWrap, { paddingRight: Math.max(insets.right, 12) }]
            : [styles.wrap, { paddingBottom: Math.max(insets.bottom - 8, 10) }]}
        >
            <View style={[styles.dock, rail && styles.rail]}>
                {routes.map((route) => {
                    const { options } = descriptors[route.key];
                    const focused = route.key === focusedKey;
                    const color = focused ? active : inactive;
                    const label = typeof options.title === 'string' ? options.title : route.name;
                    const badge = options.tabBarBadge;
                    const onPress = () => {
                        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                        if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
                    };
                    const onLongPress = () => navigation.emit({ type: 'tabLongPress', target: route.key });
                    return (
                        <React.Fragment key={route.key}>
                            <Pressable
                                testID={options.tabBarButtonTestID}
                                accessibilityRole="tab"
                                accessibilityState={{ selected: focused }}
                                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                                onPress={onPress}
                                onLongPress={onLongPress}
                                style={({ pressed }) => [styles.tab, rail && styles.railTab, pressed && styles.pressed]}
                            >
                                <View>
                                    {options.tabBarIcon?.({ focused, color, size: 22 })}
                                    {badge != null ? (
                                        <View style={[styles.badge, options.tabBarBadgeStyle as object, styles.badgeAnchor]}>
                                            <Text translate={false} maxFontSizeMultiplier={CHROME_FONT_SCALE} style={[styles.badgeText, badgeTextStyle(options.tabBarBadgeStyle)]}>
                                                {String(badge)}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                                <Text translate={false} {...LABEL_FIT} style={[styles.label, focused && onWhite && styles.labelActiveOnWhite, { color }]}>
                                    {label}
                                </Text>
                            </Pressable>
                            {showBot && route.name === BOT_AFTER ? (
                                <Pressable
                                    testID="tab.stashbot"
                                    accessibilityRole="button"
                                    accessibilityLabel="Stash Bot"
                                    onPress={openBot}
                                    style={({ pressed }) => [styles.tab, rail && styles.railTab, pressed && styles.pressed]}
                                >
                                    {/* 24, not 22: the face fills less of its box than the other icons, and this lines its label up with theirs. */}
                                    <StashBotMark size={24} color={inactive} />
                                    <Text translate={false} {...LABEL_FIT} style={[styles.label, { color: inactive }]}>
                                        Stash
                                    </Text>
                                </Pressable>
                            ) : null}
                        </React.Fragment>
                    );
                })}
            </View>
        </View>
    );
}

/**
 * Tab labels sit in a fixed 64pt dock, five to a row (about 70pt each on a phone). They grow
 * with the system text size only to CHROME_FONT_SCALE, and a label that still does not fit (a
 * long translation) shrinks to fit on one line instead of truncating to "Da…". At the default
 * size every English label fits, so nothing shrinks.
 */
const LABEL_FIT = { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.7, maxFontSizeMultiplier: CHROME_FONT_SCALE } as const;

/** The badge colours live in tabBarBadgeStyle (a text+view style); keep only the text bits for the label. */
function badgeTextStyle(style: unknown): StyleProp<TextStyle> {
    const s = (StyleSheet.flatten(style as StyleProp<TextStyle>) ?? {}) as TextStyle;
    return { color: s.color, fontWeight: s.fontWeight, fontSize: s.fontSize };
}

const styles = StyleSheet.create({
    wrap: {
        backgroundColor: SCREEN_BG,
        paddingHorizontal: 16,
        paddingTop: 8,
    },
    dock: {
        height: 64,
        borderRadius: 32,
        backgroundColor: '#1A2335',
        borderWidth: 1,
        borderColor: '#2A3650',
        flexDirection: 'row',
        paddingHorizontal: 6,
        overflow: 'visible',
        shadowColor: '#000000',
        shadowOpacity: 0.45,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 10,
    },
    railWrap: { justifyContent: 'center', paddingTop: 0, paddingHorizontal: 0, paddingLeft: 8 },
    rail: { height: undefined, width: 72, borderRadius: 36, flexDirection: 'column', paddingHorizontal: 0, paddingVertical: 6 },
    railTab: { flex: 0, height: 64 },
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    pressed: { opacity: 0.7 },
    label: { fontSize: 10, fontWeight: '500' },
    labelActiveOnWhite: { fontWeight: '700' },
    badge: {
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        paddingHorizontal: 4,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#EF4444',
    },
    // After the caller's style, so its translate/size tweaks for the stock bar don't move it.
    badgeAnchor: { position: 'absolute', top: -4, right: -10, transform: [] },
    badgeText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF', lineHeight: 14 },
});
