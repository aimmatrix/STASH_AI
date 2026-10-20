// The main tab bar: a floating dock with Stash Bot peeking out of the middle, between
// Goals and Chat. Tapping the bot opens /stash. Stash Bot is Pro-only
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
import { canUseStashBot } from '../lib/stashBot/access';
import { STASH_PET_DEMO } from '../lib/stashPet/demoServer';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { StashBotFace } from './stashBot/StashBotFace';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The tabs on the bar, in order. Stash Bot sits after BOT_AFTER. */
export const DOCK_TABS = ['index', 'goals', 'chat', 'profile'] as const;
const BOT_AFTER = 'goals';

const ACTIVE = '#10B981';
const INACTIVE = '#9CA3AF';
/** The tab screens' own background, so the dock floats over the same colour. */
const SCREEN_BG = '#111827';

export function StashDockTabBar({ state, descriptors, navigation, insets }: TabBarProps) {
    const router = useRouter();
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const showBot = canUseStashBot({ isPro: viewerIsPro, proStatusLoading, isDemo: STASH_PET_DEMO });
    const focusedKey = state.routes[state.index]?.key;
    const routes = DOCK_TABS.map((name) => state.routes.find((r) => r.name === name)).filter(
        (r): r is (typeof state.routes)[number] => !!r,
    );

    const openBot = () => {
        Haptics.selectionAsync().catch(() => {});
        router.push('/stash' as Href);
    };

    return (
        <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom - 8, 10) }]}>
            <View style={styles.dock}>
                {routes.map((route) => {
                    const { options } = descriptors[route.key];
                    const focused = route.key === focusedKey;
                    const color = focused ? ACTIVE : INACTIVE;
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
                                style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
                            >
                                <View>
                                    {options.tabBarIcon?.({ focused, color, size: 22 })}
                                    {badge != null ? (
                                        <View style={[styles.badge, options.tabBarBadgeStyle as object, styles.badgeAnchor]}>
                                            <Text translate={false} style={[styles.badgeText, badgeTextStyle(options.tabBarBadgeStyle)]}>
                                                {String(badge)}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                                <Text translate={false} numberOfLines={1} style={[styles.label, { color }]}>
                                    {label}
                                </Text>
                            </Pressable>
                            {showBot && route.name === BOT_AFTER ? (
                                <Pressable
                                    testID="tab.stashbot"
                                    accessibilityRole="button"
                                    accessibilityLabel="Stash Bot"
                                    onPress={openBot}
                                    style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
                                >
                                    <View style={styles.ring} />
                                    <View style={styles.face}>
                                        <StashBotFace size={70} body />
                                    </View>
                                </Pressable>
                            ) : null}
                        </React.Fragment>
                    );
                })}
            </View>
        </View>
    );
}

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
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
    },
    pressed: { opacity: 0.7 },
    label: { fontSize: 10, fontWeight: '500' },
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
    // The glowing floor ring the 3D bot stands on, squashed into an ellipse.
    ring: {
        position: 'absolute',
        bottom: -18,
        width: 64,
        height: 64,
        borderRadius: 32,
        borderWidth: 2,
        borderColor: 'rgba(16,185,129,0.8)',
        transform: [{ scaleY: 0.22 }],
        shadowColor: ACTIVE,
        shadowOpacity: 0.8,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 0 },
    },
    // Bottom-anchored so the bot stands on the ring and its head rises above the dock.
    face: { position: 'absolute', bottom: 4 },
});
