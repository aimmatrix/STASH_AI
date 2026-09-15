// components/SolonCallCard.tsx
//
// Dashboard entry point for the Solon voice call — the anti-impulse "call your
// money coach before you buy" ritual. Surfacing this on the dashboard attacks
// the ~1% voice-discovery problem (only entry points today are a buried
// Chat-tab button + a one-time feature-tour slide).
//
// A quiet single row matching the app's other dashboard cards, built on
// constants/designTokens.ts (surface.card + border.hairline, the emerald
// accent ramp) rather than a bespoke dark-green treatment. The whole card is
// the press target — there is no separate CTA button.
//
// Presentational only: it renders the card and reports taps via onCall. ALL
// gating (Pro vs the one free 7-day call vs paywall) lives in the parent
// (app/(tabs)/index.tsx startSolonCall), mirroring chat.tsx's startCall.

import { ChevronRight, Phone } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { accent, border, surface, text } from '../constants/designTokens';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { translateUiString } from '../lib/i18n/translationStore';

interface Props {
  /** Start the Solon voice call. Parent owns gating + routing. */
  onCall: () => void;
  /** When true, show the celebratory "1 free call" badge (free 7-day window). */
  freeCallAvailable?: boolean;
}

export function SolonCallCard({ onCall, freeCallAvailable = false }: Props) {
  const title = translateUiString('Call Solon');
  const subtitle = translateUiString('Talk it through before you spend');

  // The whole card is one button now, so its label has to carry everything a
  // sighted user reads off it — otherwise VoiceOver announces "Call Solon" and
  // drops both the pitch and the free-call badge.
  const a11yLabel = freeCallAvailable
    ? title + '. ' + subtitle + '. ' + translateUiString('1 free call')
    : title + '. ' + subtitle;

  return (
    <Pressable
      onPress={onCall}
      style={styles.card}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
    >
      <View style={styles.iconWrap}>
        <Phone size={20} color={accent.light} strokeWidth={2.5} />
      </View>
      <View style={styles.copy}>
        {/* The badge sits on the title line rather than the trailing edge:
            beside the chevron it squeezed the subtitle into an ellipsis at
            phone width (verified on a 390pt screen). */}
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {freeCallAvailable ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{translateUiString('1 free')}</Text>
            </View>
          ) : null}
        </View>
        {/* Two lines: the German and Dutch translations, and any raised text
            size, do not fit on one — and this line is the whole pitch. */}
        <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>
      </View>
      <ChevronRight size={20} color={text.weekday} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 20,
    marginBottom: 20,
    minHeight: 76,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: surface.card,
    borderWidth: 1,
    borderColor: border.hairline,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: accent.washStrong,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    // Yoga defaults flexShrink to 0, so without this a long translated title
    // shoves the badge out past the card edge instead of wrapping.
    flexShrink: 1,
    color: text.primary,
    fontSize: 16,
    lineHeight: 21,
    fontFamily: 'Inter_700Bold',
  },
  subtitle: {
    color: text.secondary,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: accent.washStrong,
  },
  badgeText: {
    color: accent.light,
    fontSize: 11,
    lineHeight: 14,
    fontFamily: 'Inter_600SemiBold',
  },
});
