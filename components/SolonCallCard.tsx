// components/SolonCallCard.tsx
//
// High-emphasis dashboard entry point for the Solon voice call — the
// anti-impulse "call your money coach before you buy" ritual. Surfacing this on
// the dashboard attacks the ~1% voice-discovery problem (only entry points today
// are a buried Chat-tab button + a one-time feature-tour slide).
//
// Presentational only: it renders the card and reports taps via onCall. ALL
// gating (Pro vs the one free 7-day call vs paywall) lives in the parent
// (app/(tabs)/index.tsx startSolonCall), mirroring chat.tsx's startCall.

import { Phone } from 'lucide-react-native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';

const COLORS = {
  // Emerald-forward, mirroring the visual weight of the coach / top-goal cards.
  bg: '#064E3B',
  border: 'rgba(16,185,129,0.35)',
  text: '#FFFFFF',
  textMuted: '#A7F3D0',
  emerald: '#10B981',
  badgeBg: 'rgba(16,185,129,0.18)',
  ctaText: '#04261C',
};

interface Props {
  /** Start the Solon voice call. Parent owns gating + routing. */
  onCall: () => void;
  /** When true, show the celebratory "1 free call" badge (free 7-day window). */
  freeCallAvailable?: boolean;
}

// Memoized — rendered from the dashboard's widget switch, which redraws
// every widget's JSX on any unrelated re-render. Props are a stable
// useCallback (onCall) + a primitive boolean, so default shallow compare
// is enough to skip re-rendering this subtree when neither has changed.
export const SolonCallCard = memo(function SolonCallCard({ onCall, freeCallAvailable = false }: Props) {
  const title = translateUiString('Call Solon before you splurge');
  const subtitle = translateUiString('Talk it through with your money coach before you buy');
  const callLabel = translateUiString('Call');

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          <Phone size={20} color={COLORS.emerald} strokeWidth={2.5} />
        </View>
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={2}>{title}</Text>
            {freeCallAvailable ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{translateUiString('1 free call')}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>
        </View>
      </View>

      <Pressable
        onPress={onCall}
        style={styles.cta}
        accessibilityRole="button"
        accessibilityLabel={title}
      >
        <Phone size={16} color={COLORS.ctaText} strokeWidth={2.5} />
        <Text style={styles.ctaText}>{callLabel}</Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.badgeBg,
  },
  copy: {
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
    flexShrink: 1,
    color: COLORS.text,
    fontSize: 16,
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 18,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: COLORS.badgeBg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontFamily: 'Inter_700Bold',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: COLORS.emerald,
  },
  ctaText: {
    color: COLORS.ctaText,
    fontSize: 15,
    fontFamily: 'Inter_700Bold',
  },
});
