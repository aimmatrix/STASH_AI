// components/ProBadge.tsx
//
// The Stash Pro identity badge. Drop it next to any user's nickname/username/
// avatar to mark them as a Pro subscriber — friends list, goal members, chat
// authors, the user's own profile, friend search, add-friend cards, etc.
//
// Visual language mirrors the shipped "STASH PRO" paywall pill
// (components/ProWaitlistModal.tsx): a gold (#FBBF24) lucide Crown + "PRO" on a
// dark gold-tinted fill. This keeps Pro identity consistent app-wide.
//
// Behaviour:
//   • Renders NOTHING when `isPro` is falsy — safe to place unconditionally.
//   • Tap (interactive, the default): if the VIEWER is not Pro, opens the
//     paywall (social proof → upgrade). If the viewer is already Pro — including
//     when they're looking at their own badge — the tap is a no-op.
//   • Pass `interactive={false}` for a purely decorative pill (e.g. inside a
//     larger row that is itself a single tap target you don't want to override).
//
// Built with StyleSheet (the app is overwhelmingly StyleSheet, not NativeWind).
// A ProBadge is a <View>, so always place it as a SIBLING of the name <Text>
// inside a flexDirection:'row' container — never inside the <Text> itself.

import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { Crown } from 'lucide-react-native';
import { useProStatus } from '../context/ProStatusContext';

const GOLD = '#FBBF24';

export type ProBadgeSize = 'sm' | 'md';

interface ProBadgeProps {
  /** Whether the displayed user is a Pro subscriber. Badge hides when false/null. */
  isPro?: boolean | null;
  /** 'sm' (default) for inline next-to-name use; 'md' for headers / cards. */
  size?: ProBadgeSize;
  /** Extra style for the pill container (e.g. marginLeft). */
  style?: StyleProp<ViewStyle>;
  /** Set false to render a static, non-tappable pill. Defaults to true. */
  interactive?: boolean;
}

const SIZES = {
  sm: { icon: 10, pill: styleSm(), text: { fontSize: 9, letterSpacing: 0.6 } },
  md: { icon: 13, pill: styleMd(), text: { fontSize: 11, letterSpacing: 1 } },
} as const;

export function ProBadge({ isPro, size = 'sm', style, interactive = true }: ProBadgeProps) {
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();

  if (!isPro) return null;

  const cfg = SIZES[size];

  const pill = (
    <View style={[styles.base, cfg.pill, style]}>
      <Crown size={cfg.icon} color={GOLD} fill={GOLD} strokeWidth={2} />
      <Text style={[styles.text, cfg.text]} allowFontScaling={false}>
        PRO
      </Text>
    </View>
  );

  // Static pill for: non-interactive callers, a Pro viewer (no one to upsell),
  // or while the viewer's entitlement is still loading — viewerIsPro reads
  // `false` in that window, and a Pro member tapping their own badge must not
  // get the paywall.
  if (!interactive || viewerIsPro || proStatusLoading) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel="Stash Pro member">
        {pill}
      </View>
    );
  }

  // Non-Pro viewer → tapping a Pro badge opens the paywall (social proof hook).
  return (
    <Pressable
      onPress={() => openPaywall('pro_badge')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="Stash Pro member"
      accessibilityHint="Upgrade to Stash Pro"
    >
      {pill}
    </Pressable>
  );
}

function styleSm(): ViewStyle {
  return { borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1.5, gap: 3 };
}
function styleMd(): ViewStyle {
  return { borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4, gap: 5 };
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#1A1500',
    borderWidth: 1,
    borderColor: '#FBBF2440',
  },
  text: {
    color: GOLD,
    fontFamily: 'Inter_700Bold',
    fontWeight: '800',
    textTransform: 'uppercase',
  },
});
