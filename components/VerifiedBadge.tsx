// components/VerifiedBadge.tsx
//
// The Stash "verified" identity badge — marks an official account (the founder
// / Stash team). Drop it next to any user's nickname/username/avatar wherever
// ProBadge already lives: friends list, goal members, chat authors, the user's
// own profile, friend search, add-friend cards, contributor rows.
//
// Visual language deliberately mirrors ProBadge (components/ProBadge.tsx): a
// small lucide icon + short label on a dark, colour-tinted fill. PRO is gold
// (subscription); VERIFIED is Stash emerald (#10B981, the app's primary brand
// colour) so an official account reads as "Stash", not "paid".
//
// Behaviour — unlike ProBadge there is NOTHING to upsell here, so the badge is
// ALWAYS static (no Pressable, no paywall). It renders nothing when
// `isVerified` is falsy, so it is safe to place unconditionally.
//
// The flag is driven by profiles.is_verified, which is SERVER/ADMIN-ONLY —
// there is deliberately no client GRANT UPDATE on that column, so a user can
// never self-verify. See migration *_add_is_verified_to_profiles.sql.
//
// Built with StyleSheet (the app is overwhelmingly StyleSheet, not NativeWind).
// A VerifiedBadge is a <View>, so always place it as a SIBLING of the name
// <Text> inside a flexDirection:'row' container — never inside the <Text>.

import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from './Text';
import { BadgeCheck } from 'lucide-react-native';

// Stash emerald — the app's primary brand colour (matches ACCENT used across
// onboarding, FriendPicker, achievements). Signals "official Stash account".
const EMERALD = '#10B981';

export type VerifiedBadgeSize = 'sm' | 'md';

interface VerifiedBadgeProps {
  /** Whether the displayed user is a verified/official account. Hides when false/null. */
  isVerified?: boolean | null;
  /** 'sm' (default) for inline next-to-name use; 'md' for headers / cards. */
  size?: VerifiedBadgeSize;
  /** Short label inside the pill. Defaults to 'FOUNDER'. Pass 'TEAM' for staff. */
  label?: string;
  /** Extra style for the pill container (e.g. marginLeft). */
  style?: StyleProp<ViewStyle>;
}

const SIZES = {
  sm: { icon: 10, pill: styleSm(), text: { fontSize: 9, letterSpacing: 0.6 } },
  md: { icon: 13, pill: styleMd(), text: { fontSize: 11, letterSpacing: 1 } },
} as const;

export function VerifiedBadge({ isVerified, size = 'sm', label = 'FOUNDER', style }: VerifiedBadgeProps) {
  if (!isVerified) return null;

  const cfg = SIZES[size];

  return (
    <View
      style={[styles.base, cfg.pill, style]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Verified Stash account (${label.toLowerCase()})`}
    >
      <BadgeCheck size={cfg.icon} color={EMERALD} strokeWidth={2.5} />
      <Text style={[styles.text, cfg.text]} allowFontScaling={false}>
        {label}
      </Text>
    </View>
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
    backgroundColor: '#04130C',
    borderWidth: 1,
    borderColor: '#10B98140',
  },
  text: {
    color: EMERALD,
    fontFamily: 'Inter_700Bold',
    fontWeight: '800',
    textTransform: 'uppercase',
  },
});
